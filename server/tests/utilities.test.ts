import { expect, it } from "vitest";
import { csvRow, summarize, overlapMs } from "../src/reports/format.js";
import {
  UnsafeTarget,
  publicEndpoint,
  pinTarget,
} from "../src/security/target.js";
it("distinguishes no samples from zero successes", () => {
  expect(summarize(0, 0, 0)).toEqual({
    samples: 0,
    uptime: null,
    averageMs: null,
  });
  expect(summarize(3, 0, 121)).toEqual({
    samples: 3,
    uptime: 0,
    averageMs: 40,
  });
  expect(summarize(3, 2, 122)).toEqual({
    samples: 3,
    uptime: 66.667,
    averageMs: 41,
  });
  expect(() => summarize(2, 3, 200)).toThrow(RangeError);
});
it("clips outage time at both bounds and the observation time", () => {
  const date = (n: number) => new Date(n);
  expect(overlapMs(date(0), null, date(5), date(20), date(15))).toBe(10);
  expect(overlapMs(date(0), date(100), date(5), date(20))).toBe(15);
  expect(overlapMs(date(0), date(4), date(5), date(20))).toBe(0);
});
it("escapes line breaks, quotes and commas without changing numeric negatives", () => {
  expect(csvRow(['a,"\nb', -4, null])).toBe('"a,""\nb","-4",""\r\n');
});
it.each([
  "=1",
  "  +1",
  "-1",
  "@value",
  "\tdata",
  "\rdata",
  "\nfoo",
  "\u200b=123",
  "＝1",
])("guards formula-like text %j", (value) => {
  expect(csvRow([value])).toBe('"' + "'" + value + '"\r\n');
});
it.each([
  "http://localhost",
  "http://a.local",
  "http://2130706433",
  "http://[::1]",
  "https://example.org:444",
  "https://a:b@example.org",
  "ftp://example.org",
  "http://example.org#x",
  "http://x.internal",
  "http://example.org\\foo",
])("rejects %s", (url) => {
  expect(() => publicEndpoint(url)).toThrow(UnsafeTarget);
});
it.each([
  "127.0.0.1",
  "169.254.169.254",
  "10.0.0.1",
  "172.16.0.4",
  "192.168.1.1",
  "100.64.0.1",
  "::1",
  "::ffff:127.0.0.1",
  "fd00::1",
  "168.63.129.16",
])("rejects mixed answers including %s", async (address) => {
  await expect(
    pinTarget("https://example.org", async () => [
      { address: "8.8.8.8" },
      { address },
    ]),
  ).rejects.toThrow(UnsafeTarget);
});
it("rechecks DNS on every invocation", async () => {
  let address = "8.8.8.8";
  const resolve = async () => [{ address }];
  expect((await pinTarget("https://example.org", resolve)).address).toBe(
    address,
  );
  address = "127.0.0.1";
  await expect(pinTarget("https://example.org", resolve)).rejects.toThrow(
    UnsafeTarget,
  );
});
