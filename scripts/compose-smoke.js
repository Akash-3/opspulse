import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:5173";
let cookie = "";
async function post(path, payload = {}) {
  const response = await fetch(origin + "/api/v1" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      Origin: origin,
    },
    body: JSON.stringify(payload),
  });
  assert.ok(response.ok, path + " failed with " + response.status);
  if (!cookie)
    cookie = response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
  return (await response.json()).data;
}
const id = randomBytes(8).toString("hex");
await post("/auth/register", {
  name: "Compose smoke",
  email: id + "@example.org",
  password: randomBytes(24).toString("hex"),
});
const service = await post("/services", {
  name: "HTTP demo",
  demo: true,
  url: "",
  interval: 120,
});
const path = "/services/" + service._id;
for (const [mode, status, state] of [
  ["healthy", 200, "Operational"],
  ["outage", 503, "Down"],
  ["recovery", 200, "Operational"],
]) {
  await post(path + "/demo", { mode });
  const result = await post(path + "/checks");
  assert.equal(result.status, status);
  assert.equal(result.state, state);
  console.log(mode, status, state);
}
