import express, { type ErrorRequestHandler } from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import pino from "pino";
import swagger from "swagger-ui-express";
import { auth, identify } from "./auth.js";
import { Failure, origin } from "./config.js";
import { UnsafeTarget } from "./security/target.js";
import { routes } from "./routes.js";
import { engine } from "./worker.js";
import { analytics } from "./analytics.js";
import { spec } from "./openapi.js";
export const log = pino({
  level: process.env.NODE_ENV === "test" ? "silent" : "info",
});
export function createApp() {
  const app = express(),
    server = createServer(app);
  const io = new Server(server, {
    cors: { origin, credentials: true },
    allowRequest: (req, accept) =>
      accept(null, !req.headers.origin || req.headers.origin === origin),
  });
  io.use(async (socket, next) => {
    const token =
      socket.request.headers.cookie?.match(/(?:^|; *)access=([^;]+)/)?.[1] ||
      "";
    const info = await identify(token);
    if (!info) return next(new Error("Unauthorized"));
    socket.data.owner = info.sub;
    socket.data.token = token;
    next();
  });
  io.on("connection", (socket) => {
    socket.join(socket.data.owner);
  });
  async function publish(owner: string, event: string) {
    for (const id of io.sockets.adapter.rooms.get(owner) ?? []) {
      const socket = io.sockets.sockets.get(id);
      if (socket && (await identify(socket.data.token)))
        socket.emit("changed", event);
      else socket?.disconnect();
    }
  }
  const worker = engine(publish, (e) =>
    log.error({ name: (e as Error).name }, "Check failed"),
  );
  app.use(
    helmet({
      strictTransportSecurity: origin.startsWith("https:"),
      contentSecurityPolicy: {
        directives: { "upgrade-insecure-requests": null },
      },
    }),
    cors({ origin, credentials: true }),
    cookieParser(),
  );
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.on("finish", () =>
      log.info({
        method: req.method,
        path: req.route?.path,
        status: res.statusCode,
      }),
    );
    if (req.headers.origin && req.headers.origin !== origin)
      throw new Failure(403, "Origin denied");
    next();
  });
  app.use(
    express.json({ limit: "32kb" }),
    rateLimit({
      limit: 600,
      windowMs: 60000,
      message: { error: "Request limit reached" },
    }),
  );
  const api = express.Router();
  api.get("/health", (_, res) => {
    const ok = mongoose.connection.readyState === 1;
    res.status(ok ? 200 : 503).json({ data: { ok } });
  });
  api.get("/openapi.json", (_, res) => res.json(spec));
  api.use("/docs", swagger.serve, swagger.setup(spec));
  api.use(auth, routes(worker, publish), analytics);
  app.use("/api/v1", api);
  app.use((_, res) => {
    res.status(404).json({ error: "Not found" });
  });
  const handle: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) return next(err);
    let status = 500,
      message = "Unexpected server error";
    if (err instanceof Failure) {
      status = err.status;
      message = err.message;
    } else if (err instanceof z.ZodError) {
      status = 400;
      message = err.issues[0]?.message || "Invalid input";
    } else if (
      err instanceof UnsafeTarget ||
      ["ENOTFOUND", "EAI_AGAIN", "ENODATA"].includes(err.code)
    ) {
      status = 400;
      message = "A public, resolvable HTTP or HTTPS domain is required";
    } else if (err.code === 11000) {
      status = 409;
      message = "Record already exists";
    } else if (err.status === 400 || err.status === 413) {
      status = err.status;
      message = "Invalid request body";
    } else log.error({ name: err.name, code: err.code }, "Request failed");
    res.status(status).json({ error: message });
  };
  app.use(handle);
  return { app, server, io, worker };
}
