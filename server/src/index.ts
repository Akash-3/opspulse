import mongoose from "mongoose";
import { connect } from "./models.js";
import { createApp, log } from "./app.js";
await connect();
const { server, io, worker } = createApp();
server.listen(
  Number(process.env.PORT || 4000),
  process.env.HOST || "127.0.0.1",
  () => {
    worker.start();
    log.info("OpsPulse ready");
  },
);
async function close() {
  await worker.stop();
  await io.close();
  await mongoose.disconnect();
}
process.once("SIGINT", close);
process.once("SIGTERM", close);
