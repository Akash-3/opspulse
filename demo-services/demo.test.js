import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createDemo } from "./index.js";
test("isolates actual HTTP probes and authenticates scenario changes", async (t) => {
  const key = "a".repeat(32);
  const server = createDemo(key).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const id = "b".repeat(24);
  const probe = async (target = id) =>
    (await fetch(base + "/probe/" + target)).status;
  const change = async (mode, secret = key) =>
    (
      await fetch(base + "/control/" + id + "/" + mode, {
        method: "POST",
        headers: { authorization: "Bearer " + secret },
      })
    ).status;
  assert.equal(await probe(), 200);
  assert.equal(await change("outage", "wrong"), 403);
  assert.equal(await probe(), 200);
  for (const [mode, expected] of Object.entries({
    outage: 503,
    error: 500,
    temporary: 503,
    intermittent: 503,
    slow: 200,
    recovery: 200,
  })) {
    assert.equal(await change(mode), 204);
    const start = Date.now();
    assert.equal(await probe(), expected);
    if (mode === "slow") assert.ok(Date.now() - start >= 1450);
    if (mode === "intermittent") assert.equal(await probe(), 200);
    assert.equal(await probe("c".repeat(24)), 200);
  }
  assert.equal(await change("unknown"), 404);
});

test("rejects missing or weak demo keys", () => {
  for (const value of [undefined, "", "short"])
    assert.throws(() => createDemo(value), /DEMO_KEY/);
});
test(
  "temporary outage recovers after 30 seconds without another control request",
  { timeout: 40000 },
  async (t) => {
    const key = "d".repeat(32);
    const server = createDemo(key).listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port;
    const id = "e".repeat(24);
    const result = await fetch(base + "/control/" + id + "/temporary", {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
    });
    assert.equal(result.status, 204);
    const probe = () => fetch(base + "/probe/" + id, { method: "HEAD" });
    assert.equal((await probe()).status, 503);
    await new Promise((resolve) => setTimeout(resolve, 30100));
    assert.equal((await probe()).status, 200);
  },
);
