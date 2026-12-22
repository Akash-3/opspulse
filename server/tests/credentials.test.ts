import { expect, it, vi } from "vitest";
import {
  accessLifetime,
  accessTokens,
  credentials,
  hashPassword,
  matchesPassword,
  newRefreshToken,
  password,
  refreshDigest,
} from "../src/security/credentials.js";

it("normalizes email and rejects unexpected user fields", () => {
  const login = { email: "Case@Example.org", password: "pass phrase 1234" };
  expect(credentials.parse(login).email).toBe("case@example.org");
  expect(credentials.safeParse({ ...login, owner: "other" }).success).toBe(
    false,
  );
});
it("enforces the bcrypt byte limit before hashing", () => {
  expect(password.safeParse("short").success).toBe(false);
  expect(password.safeParse("é".repeat(36)).success).toBe(true);
  expect(password.safeParse("é".repeat(37)).success).toBe(false);
});
it("checks a salted bcrypt digest", async () => {
  const original = "a unique test password";
  const hash = await hashPassword(original);
  expect(hash).not.toContain(original);
  expect(await matchesPassword(original, hash)).toBe(true);
  expect(await matchesPassword(original + "!", hash)).toBe(false);
});
it("binds access tokens to session, user and expiry", () => {
  vi.useFakeTimers();
  try {
    const tokens = accessTokens("a".repeat(32));
    const sub = "1".repeat(24),
      sid = "2".repeat(24);
    const token = tokens.issue(sub, sid);
    expect(tokens.verify(token)).toMatchObject({ sub, sid });
    expect(() => accessTokens("b".repeat(32)).verify(token)).toThrow();
    vi.advanceTimersByTime(accessLifetime * 1000);
    expect(() => tokens.verify(token)).toThrow(/expired/);
  } finally {
    vi.useRealTimers();
  }
});
it("rejects missing signing configuration and generates distinct refresh digests", () => {
  expect(() => accessTokens("")).toThrow();
  const first = newRefreshToken();
  expect(refreshDigest(first.token)).toBe(first.digest);
  expect(newRefreshToken().digest).not.toBe(first.digest);
});
