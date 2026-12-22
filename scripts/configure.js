import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
const template = await readFile(".env.example", "utf8");
const values = template
  .replace("JWT_SECRET=", "JWT_SECRET=" + randomBytes(48).toString("hex"))
  .replace("DEMO_KEY=", "DEMO_KEY=" + randomBytes(48).toString("hex"))
  .replace("DEMO_ENABLED=false", "DEMO_ENABLED=true");
await writeFile(".env", values, { flag: "wx", mode: 0o600 });
console.log("Created local demo configuration in .env");
