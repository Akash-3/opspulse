import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
const dbPath = resolve(".data/mongodb");
await mkdir(dbPath, { recursive: true });
const db = await MongoMemoryReplSet.create({
  binary: { version: "8.0.16", downloadDir: resolve(".cache/mongodb") },
  instanceOpts: [{ port: 27028, dbPath }],
  replSet: {
    count: 1,
    name: "rs0",
    ip: "127.0.0.1",
    storageEngine: "wiredTiger",
  },
});
console.log("Local development MongoDB ready on loopback port 27028");
if (process.argv.includes("--verify")) {
  const { default: mongoose } = await import("mongoose");
  try {
    await mongoose.connect(db.getUri("opspulse_verify"));
    const result = await mongoose.connection.db.admin().command({ ping: 1 });
    console.log("MongoDB ping", result.ok);
  } finally {
    await mongoose.disconnect();
    await db.stop({ doCleanup: false });
  }
} else {
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => db.stop({ doCleanup: false }));
}
