import { expect, it } from "vitest";
import { category, classify } from "../src/probe.js";
it("treats slow expected statuses as available and incorrect ones as down", () => {
  expect(classify(204, 100, 204, 100).state).toBe("Operational");
  expect(classify(204, 101, 204, 100)).toMatchObject({
    ok: true,
    state: "Degraded",
  });
  expect(classify(503, 200, 200, 100)).toMatchObject({
    ok: false,
    state: "Down",
    error: "HTTP",
  });
});
it.each([
  ["ENOTFOUND", "DNS"],
  ["ECONNREFUSED", "Connection"],
  ["CERT_HAS_EXPIRED", "TLS"],
  ["ETIMEDOUT", "Timeout"],
])("maps %s to %s", (code, expected) =>
  expect(category({ code })).toBe(expected),
);
