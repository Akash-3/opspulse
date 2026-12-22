import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

export function createDemo(key) {
  if (!key || key.length < 32)
    throw new Error("Set a random DEMO_KEY of at least 32 characters");
  const scenarios = new Map();
  return createServer((req, res) => {
    const match =
      /^\/(probe|control)\/([a-f0-9]{24})(?:\/(healthy|slow|outage|error|intermittent|temporary|recovery))?$/.exec(
        req.url,
      );
    const send = (code, body = "") => {
      res.writeHead(code, {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain",
      });
      res.end(body);
    };
    if (!match) return send(404);
    const [, route, id, mode] = match;
    if (route === "control") {
      if (req.headers.authorization !== "Bearer " + key) return send(403);
      if (req.method !== "POST" || !mode) return send(400);
      if (mode === "healthy" || mode === "recovery") scenarios.delete(id);
      else scenarios.set(id, { mode, until: Date.now() + 30000, count: 0 });
      return send(204);
    }
    if (mode || !["GET", "HEAD"].includes(req.method)) return send(405);
    const scenario = scenarios.get(id);
    switch (scenario?.mode) {
      case "slow":
        return setTimeout(() => send(200, "slow"), 1500);
      case "outage":
        return send(503, "outage");
      case "error":
        return send(500, "error");
      case "intermittent":
        return send(scenario.count++ % 2 === 0 ? 503 : 200, "intermittent");
      case "temporary":
        if (Date.now() < scenario.until) return send(503, "temporary");
        scenarios.delete(id);
    }
    send(200, "healthy");
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.DEMO_ENABLED !== "true"
  )
    throw new Error("Demo disabled");
  createDemo(process.env.DEMO_KEY).listen(
    4311,
    process.env.DEMO_BIND || "127.0.0.1",
  );
}
