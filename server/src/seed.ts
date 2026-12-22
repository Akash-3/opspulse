import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import { demo, monitor } from "./config.js";
import { connect, User, Service, Check } from "./models.js";
export async function seed(email: string) {
  if (!demo) throw new Error("Enable the development simulator first");
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) throw new Error("Register your demo account first");
  const service = await Service.findOne({
    owner: user.id,
    demo: true,
    removed: false,
  });
  if (!service) throw new Error("Create a controlled demo service first");
  if (await Check.exists({ service: service.id, seeded: true })) return 0;
  const snapshot = monitor.parse(
    Object.fromEntries(
      Object.keys(monitor.shape).map((k) => [k, service.get(k)]),
    ),
  );
  const rows = Array.from({ length: 168 }, (_, i) => {
    const ok = i % 37 !== 0;
    const createdAt = new Date(Date.now() - (i + 1) * 3600000);
    return {
      ...snapshot,
      owner: user.id,
      service: service.id,
      createdAt,
      updatedAt: createdAt,
      seeded: true,
      ms: Math.round(150 + Math.sin(i / 5) * 70 + (i % 11) * 10),
      status: ok ? service.expected : 503,
      ok,
      state: ok ? "Operational" : "Down",
      error: ok ? "" : "HTTP",
      message: "Synthetic demonstration sample",
    };
  });
  await Check.insertMany(rows);
  return rows.length;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await connect();
  try {
    console.log("Synthetic checks added", await seed(process.argv[2] || ""));
  } finally {
    await mongoose.disconnect();
  }
}
