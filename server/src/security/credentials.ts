import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

export const password = z
  .string()
  .min(12)
  .refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Password must fit in 72 UTF-8 bytes",
  );
export const credentials = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password,
});
export const registration = credentials.extend({
  name: z.string().trim().min(1).max(80),
});
export const changePassword = z
  .strictObject({ currentPassword: password, newPassword: password })
  .refine(
    (data) => data.currentPassword !== data.newPassword,
    "Choose a different password",
  );

export function hashPassword(value: string) {
  return bcrypt.hash(password.parse(value), 12);
}
export function matchesPassword(value: string, hash: string) {
  return bcrypt.compare(password.parse(value), hash);
}

const id = z.string().regex(/^[0-9a-f]{24}$/);
const claims = z.object({ sub: id, sid: id, exp: z.number().int() });
const audience = "opspulse-web";
const issuer = "opspulse-api";
export const accessLifetime = 900;
export const refreshLifetime = 7 * 24 * 60 * 60;

export function accessTokens(secret: string) {
  if (Buffer.byteLength(secret) < 32)
    throw new Error("JWT_SECRET must contain at least 32 bytes");
  return {
    issue(userId: string, sessionId: string) {
      return jwt.sign({ sid: id.parse(sessionId) }, secret, {
        algorithm: "HS256",
        expiresIn: accessLifetime,
        issuer,
        audience,
        subject: id.parse(userId),
      });
    },
    verify(token: string) {
      return claims.parse(
        jwt.verify(token, secret, { algorithms: ["HS256"], issuer, audience }),
      );
    },
  };
}
export function refreshDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export function newRefreshToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, digest: refreshDigest(token) };
}
