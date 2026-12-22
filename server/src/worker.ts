import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { Service, Check, Incident, Notification, Activity } from "./models.js";
import { Failure, requireFound, monitor } from "./config.js";
import { probe, type Monitor } from "./probe.js";
export type Publish = (owner: string, event: string) => void;

async function persist(s: Monitor, result: Awaited<ReturnType<typeof probe>>) {
  const at = new Date(),
    owner = s.owner,
    service = s._id;
  return mongoose.connection.transaction(async (session) => {
    const update = await Service.updateOne(
      {
        _id: service,
        owner,
        version: s.version,
        lease: s.lease,
        enabled: true,
        until: { $gt: at },
      },
      {
        $set: {
          last: at,
          ms: result.ms,
          state: result.state,
          until: new Date(0),
          next: new Date(+at + s.interval * 1000),
        },
        $unset: { lease: 1 },
      },
      { session },
    );
    if (!update.matchedCount)
      throw new Failure(409, "Configuration changed during check");
    const snapshot = monitor.parse(
      Object.fromEntries(
        Object.keys(monitor.shape).map((key) => [key, s.get(key)]),
      ),
    );
    const check = await new Check({
      ...snapshot,
      owner,
      service,
      ...result,
    }).save({ session });
    let incident = await Incident.findOne({
      owner,
      service,
      active: true,
    }).session(session);
    async function notify(message: string, action?: string) {
      const event = {
        owner,
        service,
        incident: incident?._id,
        message: s.name + " · " + message,
      };
      await new Notification(event).save({ session });
      if (action) await new Activity({ ...event, action }).save({ session });
    }
    if (!result.ok) {
      if (!incident) {
        incident = await new Incident({
          owner,
          service,
          name: s.name,
          url: s.url,
          demo: s.demo,
          severity: s.environment === "Production" ? "Critical" : "High",
          reason: result.message,
          lastFailure: at,
          timeline: [{ message: "Opened · " + result.message }],
        }).save({ session });
        await notify("Service down · incident opened", "Opened");
      } else {
        incident.failures++;
        incident.lastFailure = at;
        incident.reason = result.message;
        await incident.save({ session });
      }
    } else {
      if (incident) {
        incident.status = "Resolved";
        incident.active = false;
        incident.resolved = at;
        incident.timeline.push({
          message: "Resolved automatically · expected response received",
        });
        await incident.save({ session });
        await notify("Service recovered · incident resolved", "Resolved");
      } else if (s.state === "Down") await notify("Service recovered");
      if (result.state === "Degraded" && s.state !== "Degraded")
        await notify("Slow response · " + result.ms + " ms");
    }
    return check;
  });
}
export function engine(publish: Publish, onError: (err: unknown) => void) {
  let running = 0,
    stopped = false;
  async function run(owner?: string, id?: string) {
    if (stopped || running >= 6)
      throw new Failure(429, "Workers busy, retry shortly");
    running++;
    try {
      const now = new Date(),
        lease = randomUUID();
      const s = await Service.findOneAndUpdate(
        {
          ...(id ? { owner, _id: id } : { next: { $lte: now } }),
          enabled: true,
          removed: false,
          until: { $lte: now },
        },
        { $set: { lease, until: new Date(+now + 45000) } },
        { sort: { next: 1 }, returnDocument: "after" },
      );
      if (!s) {
        if (!id) return;
        const existing = requireFound(
          await Service.findOne({ _id: id, owner, removed: false }),
        );
        throw new Failure(
          409,
          existing.enabled ? "check_already_running" : "monitor_paused",
        );
      }
      try {
        const check = await persist(s, await probe(s));
        publish(String(s.owner), "check");
        return check;
      } finally {
        await Service.updateOne(
          { _id: s._id, lease },
          { $set: { until: new Date(0) }, $unset: { lease: 1 } },
        );
      }
    } finally {
      running--;
    }
  }
  const tick = () => {
    const slots = 6 - running;
    for (let i = 0; i < slots; i++) void run().catch(onError);
  };
  let timer: NodeJS.Timeout | undefined;
  return {
    run,
    start() {
      timer = setInterval(tick, 2000);
      tick();
    },
    async stop() {
      stopped = true;
      clearInterval(timer);
      while (running) await new Promise((resolve) => setTimeout(resolve, 50));
    },
  };
}
