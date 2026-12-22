import { it, expect, beforeAll, afterAll } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { resolve } from "node:path";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import request from "supertest";
import mongoose from "mongoose";
import { createDemo } from "../../demo-services/index.js";
import { connect, Incident, Service, Check } from "../src/models.js";
let db: MongoMemoryReplSet,
  ctx: ReturnType<typeof import("../src/app.js").createApp>;
const secret = randomBytes(32).toString("hex");
const simulator = createDemo(secret);
beforeAll(async () => {
  process.env.JWT_SECRET = secret;
  process.env.DEMO_KEY = secret;
  process.env.DEMO_ENABLED = "true";
  simulator.listen(4311, "127.0.0.1");
  await once(simulator, "listening");
  db = await MongoMemoryReplSet.create({
    binary: { version: "8.0.16", downloadDir: resolve("../.cache/mongodb") },
    replSet: { count: 1 },
  });
  process.env.MONGODB_URI = db.getUri("verify");
  await connect();
  ctx = (await import("../src/app.js")).createApp();
}, 300000);
afterAll(async () => {
  simulator.close();
  await ctx?.worker.stop();
  await ctx?.io.close();
  await mongoose.disconnect();
  await db?.stop();
}, 30000);
const api = "/api/v1";
it("guards sessions, rotates refresh cookies and revokes on change", async () => {
  const a = request.agent(ctx.app);
  const login = { email: "user@example.org", password: "test password 123" };
  await a.get(api + "/users/me").expect(401);
  await a
    .post(api + "/auth/register")
    .send({ ...login, name: "User" })
    .expect(201);
  await a.post(api + "/auth/logout").expect(200);
  await a
    .post(api + "/auth/login")
    .send({ ...login, password: "wrong password here" })
    .expect(401);
  const response = await a
    .post(api + "/auth/login")
    .send(login)
    .expect(200);
  await a.post(api + "/auth/refresh").expect(200);
  await request(ctx.app)
    .post(api + "/auth/refresh")
    .set(
      "Cookie",
      response.headers["set-cookie"].map((v: string) => v.split(";")[0]),
    )
    .expect(401);
  await a
    .patch(api + "/users/me")
    .send({ theme: "dark" })
    .expect(200);
  await a
    .post(api + "/users/password")
    .send({ currentPassword: login.password, newPassword: "changed password" })
    .expect(200);
  await a.get(api + "/services").expect(401);
}, 15000);
it("isolates ownership and persists real outage, repeated failures and recovery", async () => {
  const a = request.agent(ctx.app),
    b = request.agent(ctx.app);
  for (const [index, agent] of [a, b].entries())
    await agent
      .post(api + "/auth/register")
      .send({
        email: index + "@example.org",
        password: "a different password",
        name: "Tester",
      })
      .expect(201);
  const path = api + "/services";
  await a
    .post(path)
    .send({ name: "unsafe", url: "http://127.0.0.1" })
    .expect(400);
  await a.post(path).send({}).expect(400);
  await a.get(path + "/bad").expect(400);
  const {
    body: { data: s },
  } = await a
    .post(path)
    .send({ name: "=Monitor", demo: true, url: "", interval: 300 })
    .expect(201);
  const url = path + "/" + s._id,
    checks = url + "/checks";
  await b.get(url).expect(404);
  await b.patch(url).send({ enabled: false }).expect(404);
  await b.delete(url).expect(404);
  await b.post(checks).expect(404);
  await a.patch(url).send({ enabled: false }).expect(200);
  await a.post(checks).expect(409);
  await a.patch(url).send({ enabled: true }).expect(200);
  const check = async (state: string) =>
    expect((await a.post(checks).expect(201)).body.data.state).toBe(state);
  const mode = async (mode: string) =>
    a
      .post(url + "/demo")
      .send({ mode })
      .expect(200);
  await check("Operational");
  await mode("outage");
  await check("Down");
  await check("Down");
  const items = (await a.get(api + "/incidents").expect(200)).body.data;
  expect(items).toHaveLength(1);
  expect(items[0].failures).toBe(2);
  const incident = api + "/incidents/" + items[0]._id;
  await b.get(incident).expect(404);
  await b.patch(incident).send({ status: "Resolved" }).expect(404);
  await expect(
    Incident.create({ ...items[0], _id: undefined, status: "Acknowledged" }),
  ).rejects.toMatchObject({ code: 11000 });
  await a.patch(incident).send({ status: "Investigating" }).expect(409);
  await a.patch(incident).send({ status: "Acknowledged" }).expect(200);
  await a
    .patch(incident)
    .send({ status: "Investigating", note: "Test note" })
    .expect(200);
  await mode("recovery");
  await check("Operational");
  expect((await a.get(incident)).body.data.status).toBe("Resolved");
  expect((await a.get(api + "/analytics")).body.data.uptime).toBe(50);
  expect((await b.get(api + "/analytics")).body.data.samples).toBe(0);
  expect((await a.get(checks + "?limit=2&page=2")).body.data).toHaveLength(2);
  expect((await a.get(api + "/notifications")).body.unread).toBe(2);
  await a.patch(api + "/notifications").expect(200);
  expect((await a.get(api + "/notifications")).body.unread).toBe(0);
  for (const kind of ["incidents", "availability", "checks", "response"]) {
    expect((await a.get(api + "/reports/" + kind).expect(200)).text).toContain(
      "'=Monitor",
    );
    expect((await b.get(api + "/reports/" + kind)).text).not.toContain(
      "=Monitor",
    );
  }
  await mode("slow");
  const first = a.post(checks).then((r) => r.status);
  await new Promise((resolve) => setTimeout(resolve, 200));
  await a.post(checks).expect(409);
  await a.patch(url).send({ name: "Changed" }).expect(200);
  expect(await first).toBe(409);
  expect(await Check.countDocuments()).toBe(4);
  await Service.updateOne(
    { _id: s._id },
    { next: new Date(0), lease: "crash", until: new Date(0) },
  );
  ctx.worker.start();
  await new Promise((resolve) => setTimeout(resolve, 2000));
  expect((await Service.findById(s._id))?.state).toBe("Degraded");
  const { seed } = await import("../src/seed.js");
  expect(await seed("0@example.org")).toBe(168);
  expect(await seed("0@example.org")).toBe(0);
  expect(
    (await a.get(api + "/analytics?source=seed")).body.data.samples,
  ).toBeGreaterThan(20);
  expect((await a.get(api + "/analytics")).body.data.samples).toBe(5);
  expect((await a.get(checks)).body.total).toBe(5);
  await a.delete(url).expect(200);
  await a.get(url).expect(404);
}, 20000);
