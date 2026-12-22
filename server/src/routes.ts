import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { Service, Check, Incident, Activity, Notification } from "./models.js";
import {
  demo,
  demoBase,
  Failure,
  key,
  modes,
  monitor,
  objectId,
  range,
  requireFound,
} from "./config.js";
import { pinTarget } from "./security/target.js";
import type { engine, Publish } from "./worker.js";
const pageSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
function paging(req: Request) {
  const { page, limit } = pageSchema.parse(req.query);
  return { skip: (page - 1) * limit, limit };
}
function scope(req: Request, res: Response) {
  return {
    owner: res.locals.owner as string,
    _id: objectId.parse(req.params.id),
  };
}
function list(res: Response, data: unknown[], total: number) {
  res.json({ data, total });
}
export function routes(worker: ReturnType<typeof engine>, publish: Publish) {
  const r = Router();
  r.get("/services", async (req, res) => {
    const q = z
      .object({
        search: z.string().max(80).default(""),
        state: z.string().optional(),
        sort: z.enum(["name", "last", "ms"]).default("name"),
      })
      .parse(req.query);
    const filter = {
      owner: res.locals.owner,
      removed: false,
      ...(q.state ? { state: q.state } : {}),
      name: { $regex: q.search.replace(/[^a-z0-9 ]/gi, "\\$&"), $options: "i" },
    };
    list(
      res,
      await Service.find(filter, "-lease -until", paging(req)).sort({
        [q.sort]: q.sort === "name" ? 1 : -1,
      }),
      await Service.countDocuments(filter),
    );
  });
  r.get("/services/:id", async (req, res) => {
    res.json({
      data: requireFound(
        await Service.findOne(
          { ...scope(req, res), removed: false },
          "-lease -until",
        ),
      ),
    });
  });
  async function configure(req: Request, res: Response) {
    const owner = res.locals.owner;
    const prev = req.params.id
      ? requireFound(
          await Service.findOne({ ...scope(req, res), removed: false }),
        )
      : null;
    const data = prev
      ? monitor.parse({
          ...Object.fromEntries(
            Object.keys(monitor.shape).map((k) => [k, prev.get(k)]),
          ),
          ...z.record(z.string(), z.unknown()).parse(req.body),
        })
      : monitor.parse(req.body);
    if (prev && data.demo !== prev.demo)
      throw new Failure(400, "Monitor source cannot change");
    if (data.demo) {
      if (!demo) throw new Failure(403, "Demo disabled");
      data.url = "demo://controlled";
    } else data.url = (await pinTarget(data.url)).url.href;
    const action = !prev
      ? "Created"
      : data.enabled !== prev.enabled
        ? data.enabled
          ? "Resumed"
          : "Paused"
        : "Updated";
    const fields = {
      ...data,
      state: data.enabled ? "Pending" : "Paused",
      next: new Date(Date.now() + 2500),
    };
    const s = prev
      ? await Service.findOneAndUpdate(
          { ...scope(req, res), removed: false, version: prev.version },
          { $set: fields, $inc: { version: 1 } },
          { returnDocument: "after", projection: "-lease -until" },
        )
      : await Service.create({ ...fields, owner });
    if (!s) throw new Failure(409, "Monitor changed, please reload");
    await Activity.create({
      owner,
      service: s.id,
      action,
      message: action + " · " + s.name,
    });
    publish(owner, "services");
    res.status(prev ? 200 : 201).json({ data: s });
  }
  r.post("/services", configure);
  r.patch("/services/:id", configure);
  r.delete("/services/:id", async (req, res) => {
    const { owner, _id } = scope(req, res);
    const s = requireFound(
      await Service.findOneAndUpdate(
        { owner, _id, removed: false },
        {
          removed: true,
          enabled: false,
          state: "Paused",
          $inc: { version: 1 },
        },
      ),
    );
    const incident = await Incident.findOneAndUpdate(
      { owner, service: _id, active: true },
      {
        active: false,
        status: "Resolved",
        resolved: new Date(),
        $push: { timeline: { message: "Monitoring removed" } },
      },
    );
    if (incident)
      await Activity.create({
        owner,
        service: _id,
        incident: incident.id,
        action: "Resolved",
        message: "Monitoring removed · " + s.name,
      });
    await Activity.create({
      owner,
      action: "Removed",
      message: "Removed · " + s.name,
    });
    publish(owner, "services");
    res.json({ data: true });
  });
  r.post("/services/:id/demo", async (req, res) => {
    if (!demo) throw new Failure(404, "Demo disabled");
    const s = requireFound(
      await Service.findOne({ ...scope(req, res), demo: true, removed: false }),
    );
    const mode = modes.parse(req.body?.mode);
    const result = await fetch(demoBase + "/control/" + s.id + "/" + mode, {
      method: "POST",
      headers: { authorization: "Bearer " + key },
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    if (!result.ok) throw new Failure(502, "Simulator unavailable");
    res.json({ data: mode });
  });
  r.post(
    "/services/:id/checks",
    rateLimit({
      windowMs: 60000,
      limit: 30,
      message: { error: "Manual check limit reached" },
    }),
    async (req, res) => {
      const { owner, _id } = scope(req, res);
      z.strictObject({}).parse(req.body ?? {});
      res.status(201).json({ data: await worker.run(owner, _id) });
    },
  );
  r.get("/services/:id/checks", async (req, res) => {
    const { owner, _id } = scope(req, res);
    requireFound(await Service.exists({ owner, _id }));
    const q = {
      owner,
      service: _id,
      seeded: false,
      createdAt: range(req.query),
    };
    list(
      res,
      await Check.find(q, null, paging(req)).sort("-createdAt"),
      await Check.countDocuments(q),
    );
  });
  r.get("/incidents", async (req, res) => {
    const { service, active } = z
      .object({
        service: objectId.optional(),
        active: z.enum(["true", "false"]).optional(),
      })
      .parse(req.query);
    const q = {
      owner: res.locals.owner,
      ...(service ? { service } : {}),
      ...(active ? { active: active === "true" } : {}),
    };
    list(
      res,
      await Incident.find(q, "-timeline", paging(req)).sort("-createdAt"),
      await Incident.countDocuments(q),
    );
  });
  r.get("/incidents/:id", async (req, res) => {
    res.json({ data: requireFound(await Incident.findOne(scope(req, res))) });
  });
  r.patch("/incidents/:id", async (req, res) => {
    const filter = scope(req, res);
    const current = requireFound(await Incident.findOne(filter));
    const { note, status } = z
      .strictObject({
        note: z.string().trim().min(1).max(1000).optional(),
        status: z
          .enum(["Acknowledged", "Investigating", "Resolved"])
          .optional(),
      })
      .refine((x) => x.status || x.note)
      .parse(req.body);
    if (
      !current.active ||
      (status === "Acknowledged" && current.status !== "Open") ||
      (status === "Investigating" && current.status !== "Acknowledged")
    )
      throw new Failure(409, "Invalid transition");
    const message = [status, note].filter(Boolean).join(" · ");
    const done = status === "Resolved";
    const result = await Incident.findOneAndUpdate(
      { ...filter, active: true, status: current.status },
      {
        $set: {
          status: status || current.status,
          ...(done ? { resolved: new Date(), active: false } : {}),
        },
        $push: { timeline: { message } },
      },
      { returnDocument: "after" },
    );
    if (!result) throw new Failure(409, "Incident changed");
    const info = {
      owner: filter.owner,
      service: current.service,
      incident: current.id,
      message: (status || "Added note") + " · " + current.name,
    };
    await Activity.create({ ...info, action: status || "Note" });
    if (done) await Notification.create(info);
    publish(filter.owner, "incidents");
    res.json({ data: result });
  });
  r.get("/notifications", async (req, res) => {
    const owner = res.locals.owner;
    res.json({
      data: await Notification.find({ owner }, null, paging(req)).sort(
        "-createdAt",
      ),
      total: await Notification.countDocuments({ owner }),
      unread: await Notification.countDocuments({ owner, read: false }),
    });
  });
  r.patch("/notifications", async (_, res) => {
    await Notification.updateMany(
      { owner: res.locals.owner, read: false },
      { read: true },
    );
    publish(res.locals.owner, "notifications");
    res.json({ data: true });
  });
  r.patch("/notifications/:id", async (req, res) => {
    res.json({
      data: requireFound(
        await Notification.findOneAndUpdate(
          scope(req, res),
          { read: z.boolean().parse(req.body?.read) },
          { returnDocument: "after" },
        ),
      ),
    });
    publish(res.locals.owner, "notifications");
  });
  r.get("/activity", async (req, res) => {
    const q = { owner: res.locals.owner };
    list(
      res,
      await Activity.find(q, null, paging(req)).sort("-createdAt"),
      await Activity.countDocuments(q),
    );
  });
  return r;
}
