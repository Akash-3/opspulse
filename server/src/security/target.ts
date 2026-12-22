import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import ip from "ipaddr.js";
export class UnsafeTarget extends Error {
  constructor() {
    super("Use a public HTTP or HTTPS domain on its default port");
  }
}
export function publicEndpoint(input: string) {
  if (
    input.length > 2048 ||
    /[\s\\#\p{Cc}]/u.test(input) ||
    !/^https?:\/\/[^/]/i.test(input) ||
    !URL.canParse(input)
  )
    throw new UnsafeTarget();
  const url = new URL(input);
  const host = url.hostname;
  if (
    url.username ||
    url.password ||
    url.port ||
    isIP(host) ||
    host.length > 253 ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ||
    /\.(?:localhost|local|internal|lan|home|invalid|onion|test|arpa)$/.test(
      host,
    )
  )
    throw new UnsafeTarget();
  return url;
}
type Resolver = (host: string) => Promise<{ address: string }[]>;
// Call this on every probe. The caller must connect to the returned IP only,
// preserve the original hostname for TLS and Host, and never follow redirects.
export async function pinTarget(
  input: string,
  resolve: Resolver = (host) => lookup(host, { all: true }),
) {
  const url = publicEndpoint(input);
  const records = await resolve(url.hostname);
  for (const { address } of records) {
    if (
      !isIP(address) ||
      ip.parse(address).range() !== "unicast" ||
      address === "168.63.129.16"
    )
      throw new UnsafeTarget();
  }
  const ipv4 = records.find((r) => isIP(r.address) === 4);
  if (!ipv4) throw new UnsafeTarget();
  return { url, address: ipv4.address };
}

