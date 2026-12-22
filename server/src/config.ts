import { z } from "zod";
export const production = process.env.NODE_ENV === "production";
export const demo = !production && process.env.DEMO_ENABLED === "true";
export const key = demo ? z.string().min(32).parse(process.env.DEMO_KEY) : "";
export const demoBase =
  process.env.DEMO_CONTAINER === "true"
    ? "http://demo:4311"
    : "http://127.0.0.1:4311";
export const origin = z
  .url()
  .parse(process.env.APP_ORIGIN ?? "http://127.0.0.1:5173");
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function requireFound<T>(value: T): NonNullable<T> {
  if (!value) throw new Failure(404, "Record not found");
  return value;
}
export const objectId = z.string().regex(/^[a-f0-9]{24}$/);
export const monitor = z.strictObject({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500).default(""),
  url: z.string().max(2048),
  method: z.enum(["GET", "HEAD"]).default("GET"),
  expected: z.number().int().min(200).max(599).default(200),
  interval: z.number().int().min(10).max(86400).default(60),
  timeout: z.number().int().min(250).max(15000).default(5000),
  threshold: z.number().int().min(50).max(15000).default(1000),
  environment: z
    .enum(["Development", "Staging", "Production"])
    .default("Production"),
  category: z.string().trim().min(1).max(50).default("API"),
  tags: z.array(z.string().max(30)).max(10).default([]),
  enabled: z.boolean().default(true),
  demo: z.boolean().default(false),
});
export const modes = z.enum([
  "healthy",
  "slow",
  "outage",
  "error",
  "temporary",
  "intermittent",
  "recovery",
]);
export function range(input: unknown) {
  const { from, to } = z
    .object({
      from: z.iso.datetime().optional(),
      to: z.iso.datetime().optional(),
    })
    .parse(input);
  const end = to ? new Date(to) : new Date(),
    start = from ? new Date(from) : new Date(+end - 86400000);
  if (+end <= +start || +end - +start > 90 * 86400000)
    throw new Failure(400, "Choose a range of up to 90 days");
  return { $gte: start, $lt: end };
}
