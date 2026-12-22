import http from "node:http";
import https from "node:https";
import { pinTarget, UnsafeTarget } from "./security/target.js";
import { demo, demoBase } from "./config.js";
import { Service } from "./models.js";
export type Monitor = InstanceType<typeof Service>;
export function classify(
  status: number,
  ms: number,
  expected: number,
  threshold: number,
) {
  const ok = status === expected,
    slow = ok && ms > threshold;
  return {
    ms,
    status,
    ok,
    state: !ok ? "Down" : slow ? "Degraded" : "Operational",
    error: !ok ? "HTTP" : slow ? "Slow" : "",
    message: !ok
      ? "Expected " + expected + ", received " + status
      : slow
        ? "Exceeded " + threshold + " ms"
        : "",
  };
}
export function category(err: unknown) {
  const code = (err as NodeJS.ErrnoException)?.code || "";
  if (err instanceof UnsafeTarget) return "Policy";
  if (/ENOTFOUND|EAI_|ENODATA/.test(code)) return "DNS";
  if (/CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)) return "TLS";
  if (/TIME|ABORT/.test(code)) return "Timeout";
  return "Connection";
}
export async function probe(s: Monitor) {
  const start = performance.now(),
    elapsed = () => Math.round(performance.now() - start);
  const signal = AbortSignal.timeout(s.timeout);
  async function request() {
    if (s.demo && !demo) throw new UnsafeTarget();
    const { url, address } = s.demo
      ? { url: new URL(demoBase + "/probe/" + s.id), address: "" }
      : await pinTarget(s.url);
    signal.throwIfAborted();
    return new Promise<number>((resolve, reject) => {
      const client = url.protocol === "https:" ? https : http;
      const req = client.request(
        url,
        {
          signal,
          method: s.method,
          agent: false,
          ...(address
            ? {
                hostname: address,
                servername: url.hostname,
                headers: { Host: url.hostname },
              }
            : {}),
        },
        (res) => {
          resolve(res.statusCode || 0);
          res.destroy();
        },
      );
      req.on("error", reject);
      req.end();
    });
  }
  try {
    const status = await Promise.race([
      request(),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        }),
      ),
    ]);
    return classify(status, elapsed(), s.expected, s.threshold);
  } catch (e) {
    const error = signal.aborted ? "Timeout" : category(e);
    return {
      ms: elapsed(),
      ok: false,
      state: "Down",
      error,
      message: error + " failure",
    };
  }
}
