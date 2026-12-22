import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { range, objectId } from "./config.js";
import { Check, Incident, Service } from "./models.js";
import { csvRow, summarize, overlapMs } from "./reports/format.js";
export const analytics = Router();
analytics.get(["/analytics", "/reports/:kind"], async (req, res) => {
  const owner = new Types.ObjectId(res.locals.owner);
  const createdAt = range(req.query);
  const service = objectId.optional().parse(req.query.service);
  const base = {
    owner,
    ...(service ? { service: new Types.ObjectId(service) } : {}),
  };
  const source = z
    .enum(["live", "seed"])
    .default("live")
    .parse(req.query.source);
  const filter = { ...base, createdAt, seeded: source === "seed" };
  const kind = z
    .enum(["availability", "response", "checks", "incidents"])
    .optional()
    .parse(req.params.kind);
  const header = (columns: string[]) => {
    res.attachment("opspulse-" + kind + ".csv").type("text/csv");
    res.write(csvRow(columns));
  };
  if (kind === "checks") {
    header([
      "Time",
      "Monitor",
      "URL",
      "Demo",
      "Seeded",
      "Status",
      "Duration ms",
      "State",
      "Category",
      "Error",
    ]);
    for await (const c of Check.find(filter).sort("-createdAt").cursor())
      res.write(
        csvRow([
          c.createdAt,
          c.name,
          c.url,
          c.demo,
          c.seeded,
          c.status,
          c.ms,
          c.state,
          c.error,
          c.message,
        ]),
      );
    res.end();
    return;
  }
  const incidents =
    source === "seed"
      ? []
      : await Incident.find(
          {
            ...base,
            createdAt: { $lt: createdAt.$lt },
            $or: [{ active: true }, { resolved: { $gt: createdAt.$gte } }],
          },
          "-timeline",
        )
          .sort("-createdAt")
          .lean();
  const duration = (i: (typeof incidents)[number]) =>
    overlapMs(i.createdAt, i.resolved ?? null, createdAt.$gte, createdAt.$lt);
  if (kind === "incidents") {
    header([
      "Service",
      "Demo",
      "Start",
      "Resolved",
      "Status",
      "Severity",
      "Reason",
      "Downtime in range (ms)",
    ]);
    for (const i of incidents)
      res.write(
        csvRow([
          i.name,
          i.demo,
          i.createdAt,
          i.resolved,
          i.status,
          i.severity,
          i.reason,
          duration(i),
        ]),
      );
    res.end();
    return;
  }
  const hourly = +createdAt.$lt - +createdAt.$gte <= 2 * 86400000;
  const bucket = hourly ? 3600000 : 86400000;
  const group = {
    samples: { $sum: 1 },
    successes: { $sum: { $cond: ["$ok", 1, 0] } },
    totalMs: { $sum: "$ms" },
  };
  const [result] = await Check.aggregate([
    { $match: filter },
    {
      $facet: {
        totals: [{ $group: { _id: null, ...group } }],
        byService: [
          { $sort: { createdAt: 1 } },
          {
            $group: {
              _id: "$service",
              name: { $last: "$name" },
              demo: { $last: "$demo" },
              ...group,
            },
          },
        ],
        trend: [
          {
            $group: {
              _id: {
                $dateTrunc: {
                  date: "$createdAt",
                  unit: hourly ? "hour" : "day",
                },
              },
              ...group,
            },
          },
          { $sort: { _id: 1 } },
        ],
        errors: [
          { $match: { error: { $ne: "" } } },
          { $group: { _id: "$error", value: { $sum: 1 } } },
        ],
        recent: [{ $sort: { createdAt: -1 } }, { $limit: 15 }],
      },
    },
  ]);
  type Row = {
    samples: number;
    successes: number;
    totalMs: number;
    name: string;
    demo: boolean;
    _id: Date;
  };
  function metrics(r: Row) {
    return summarize(r?.samples ?? 0, r?.successes ?? 0, r?.totalMs ?? 0);
  }
  const rows: Row[] = result.byService;
  if (kind) {
    header([
      "Service",
      "Demo",
      "Seeded",
      "Samples",
      kind === "availability" ? "Uptime %" : "Mean ms",
    ]);
    for (const r of rows)
      res.write(
        csvRow([
          r.name,
          r.demo,
          source === "seed",
          r.samples,
          kind === "availability" ? metrics(r).uptime : metrics(r).averageMs,
        ]),
      );
    res.end();
    return;
  }
  const timeline = new Map<number, number>();
  for (const i of incidents)
    if (i.createdAt >= createdAt.$gte) {
      const t = Math.floor(+i.createdAt / bucket) * bucket;
      timeline.set(t, (timeline.get(t) || 0) + 1);
    }
  const trend: Row[] = result.trend;
  const points = new Map(trend.map((r) => [+r._id, r]));
  const series = [];
  for (
    let t = Math.floor(+createdAt.$gte / bucket) * bucket;
    t < +createdAt.$lt;
    t += bucket
  ) {
    const row = points.get(t);
    series.push({
      time: new Date(t),
      incidents: timeline.get(t) || 0,
      ...(row ? metrics(row) : summarize(0, 0, 0)),
    });
  }
  const states = await Service.aggregate([
    {
      $match: {
        owner,
        removed: false,
        ...(service ? { _id: base.service } : {}),
      },
    },
    { $group: { _id: "$state", value: { $sum: 1 } } },
  ]);
  res.json({
    data: {
      ...metrics(result.totals[0]),
      states,
      active: await Incident.countDocuments({ ...base, active: true }),
      downtime: incidents.reduce((sum, i) => sum + duration(i), 0),
      trend: series,
      errors: result.errors,
      byService: rows.map((r) => ({
        name: r.name,
        demo: r.demo,
        ...metrics(r),
      })),
      recent: result.recent,
      incidents: incidents.slice(0, 8),
    },
  });
});
