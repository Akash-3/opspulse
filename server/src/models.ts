import mongoose, { Schema, model } from "mongoose";
const text = { type: String, required: true } as const;
const owner = {
  type: Schema.Types.ObjectId,
  ref: "User",
  required: true,
} as const;
const service = { ...owner, ref: "Service" };
const options = { timestamps: true } as const;
export const User = model(
  "User",
  new Schema(
    { name: text, email: { ...text, unique: true }, hash: text },
    options,
  ),
);
export const Preference = model(
  "Preference",
  new Schema(
    {
      owner: { ...owner, unique: true },
      theme: { type: String, enum: ["light", "dark"], default: "light" },
    },
    options,
  ),
);
export const Session = model(
  "Session",
  new Schema(
    {
      owner,
      digest: { ...text, unique: true },
      expires: { type: Date, required: true, expires: 0 },
    },
    options,
  ),
);
const config = {
  owner,
  name: text,
  url: text,
  demo: { type: Boolean, default: false },
  method: { ...text, enum: ["GET", "HEAD"] },
  expected: { type: Number, required: true, min: 200, max: 599 },
  threshold: { type: Number, required: true, min: 50 },
  timeout: { type: Number, required: true, min: 250 },
  interval: { type: Number, required: true, min: 10 },
  environment: text,
  category: text,
  tags: [String],
  description: String,
};
const state = {
  ...text,
  enum: ["Pending", "Operational", "Degraded", "Down", "Paused"],
};
const services = new Schema(
  {
    ...config,
    enabled: { type: Boolean, default: true },
    state,
    next: { type: Date, default: Date.now },
    lease: String,
    until: { type: Date, default: () => new Date(0) },
    version: { type: Number, default: 0 },
    last: Date,
    ms: Number,
    removed: { type: Boolean, default: false },
  },
  options,
);
services.index({ owner: 1, removed: 1, name: 1 });
services.index({ enabled: 1, next: 1 });
export const Service = model("Service", services);
const checks = new Schema(
  {
    ...config,
    service,
    state,
    ms: { type: Number, required: true },
    ok: { type: Boolean, required: true },
    status: Number,
    error: String,
    message: String,
    seeded: { type: Boolean, default: false },
  },
  options,
);
checks.index({ owner: 1, service: 1, createdAt: -1 });
checks.index({ owner: 1, createdAt: -1 });
checks.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 86400 });
export const Check = model("Check", checks);
const incidents = new Schema(
  {
    owner,
    service,
    name: text,
    url: text,
    demo: Boolean,
    active: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ["Open", "Acknowledged", "Investigating", "Resolved"],
      default: "Open",
    },
    severity: text,
    reason: text,
    failures: { type: Number, default: 1 },
    resolved: Date,
    lastFailure: Date,
    timeline: [{ at: { type: Date, default: Date.now }, message: text }],
  },
  options,
);
incidents.index(
  { owner: 1, service: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);
incidents.index({ owner: 1, createdAt: -1 });
export const Incident = model("Incident", incidents);
const events = {
  owner,
  message: text,
  service: { type: Schema.Types.ObjectId, ref: "Service" },
  incident: { type: Schema.Types.ObjectId, ref: "Incident" },
};
export const Notification = model(
  "Notification",
  new Schema(
    { ...events, read: { type: Boolean, default: false } },
    options,
  ).index({ owner: 1, createdAt: -1 }),
);
export const Activity = model(
  "Activity",
  new Schema({ ...events, action: text }, options).index({
    owner: 1,
    createdAt: -1,
  }),
);
export async function connect() {
  await mongoose.connect(
    process.env.MONGODB_URI ||
      "mongodb://127.0.0.1:27028/opspulse?replicaSet=rs0",
  );
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
