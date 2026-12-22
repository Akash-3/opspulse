import { Router, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { User, Preference, Session, Activity } from "./models.js";
import {
  accessTokens,
  accessLifetime,
  refreshLifetime,
  credentials,
  registration,
  changePassword,
  matchesPassword,
  hashPassword,
  newRefreshToken,
  refreshDigest,
} from "./security/credentials.js";
import { Failure, production, demo, requireFound } from "./config.js";
const tokens = accessTokens(process.env.JWT_SECRET || "");
const options = {
  httpOnly: true,
  secure: production,
  sameSite: "strict" as const,
  path: "/",
};
const unauthorized = () => new Failure(401, "Sign in again");
export async function identify(token: string) {
  try {
    const info = tokens.verify(token);
    if (
      await Session.exists({
        _id: info.sid,
        owner: info.sub,
        expires: { $gt: new Date() },
      })
    )
      return info;
  } catch {
    return;
  }
}
async function profile(owner: string) {
  const user = requireFound(await User.findById(owner, "name email").lean());
  const preferences = await Preference.findOne({ owner });
  return { ...user, theme: preferences?.theme || "light", demo };
}
async function issue(res: Response, owner: string, id: string, token: string) {
  res.cookie("access", tokens.issue(owner, id), {
    ...options,
    maxAge: accessLifetime * 1000,
  });
  res.cookie("refresh", token, {
    ...options,
    path: "/api/v1/auth",
    maxAge: refreshLifetime * 1000,
  });
  res.json({ data: await profile(owner) });
}
export const auth = Router();
auth.use(
  "/auth",
  rateLimit({
    windowMs: 60000,
    limit: 35,
    message: { error: "Try again in a minute" },
  }),
);
for (const action of ["login", "register"]) {
  auth.post("/auth/" + action, async (req, res) => {
    const data =
      action === "register"
        ? registration.parse(req.body)
        : credentials.parse(req.body);
    let user;
    if (action === "register") {
      user = await User.create({
        name: registration.parse(req.body).name,
        email: data.email,
        hash: await hashPassword(data.password),
      });
      res.status(201);
    } else {
      user = await User.findOne({ email: data.email });
      if (!user || !(await matchesPassword(data.password, user.hash)))
        throw new Failure(401, "Invalid email or password");
    }
    const { token, digest } = newRefreshToken();
    const session = await Session.create({
      owner: user.id,
      digest,
      expires: new Date(Date.now() + refreshLifetime * 1000),
    });
    await issue(res, user.id, session.id, token);
  });
}
auth.post("/auth/refresh", async (req, res) => {
  const { token, digest } = newRefreshToken();
  const session = await Session.findOneAndUpdate(
    {
      digest: refreshDigest(req.cookies.refresh || ""),
      expires: { $gt: new Date() },
    },
    { $set: { digest } },
  );
  if (!session) throw unauthorized();
  await issue(res, String(session.owner), session.id, token);
});
export function clear(res: Response) {
  res.clearCookie("access", options);
  res.clearCookie("refresh", { ...options, path: "/api/v1/auth" });
}
auth.post("/auth/logout", async (req, res) => {
  const identity = await identify(req.cookies.access);
  await Session.deleteMany({
    $or: [
      { digest: refreshDigest(req.cookies.refresh || "") },
      ...(identity ? [{ _id: identity.sid }] : []),
    ],
  });
  clear(res);
  res.json({ data: true });
});
auth.use(async (req, res, next) => {
  const info = await identify(req.cookies.access);
  if (!info) throw unauthorized();
  res.locals.owner = info.sub;
  res.locals.sid = info.sid;
  next();
});
auth.get("/users/me", async (_, res) => {
  res.json({ data: await profile(res.locals.owner) });
});
auth.patch("/users/me", async (req, res) => {
  const { owner } = res.locals;
  const { name, theme } = z
    .strictObject({
      name: registration.shape.name.optional(),
      theme: z.enum(["light", "dark"]).optional(),
    })
    .parse(req.body);
  if (name) await User.updateOne({ _id: owner }, { name });
  if (theme) await Preference.updateOne({ owner }, { theme }, { upsert: true });
  await Activity.create({
    owner,
    action: "Profile",
    message: theme ? "Theme updated" : "Profile updated",
  });
  res.json({ data: await profile(owner) });
});
auth.post("/users/password", async (req, res) => {
  const { owner } = res.locals;
  const data = changePassword.parse(req.body);
  const user = requireFound(await User.findById(owner));
  if (!(await matchesPassword(data.currentPassword, user.hash)))
    throw new Failure(400, "Current password incorrect");
  user.hash = await hashPassword(data.newPassword);
  await user.save();
  await Session.deleteMany({ owner });
  await Activity.create({
    owner,
    action: "Password",
    message: "Password changed, sessions revoked",
  });
  clear(res);
  res.json({ data: true });
});
auth.get("/users/sessions", async (_, res) => {
  const { owner, sid } = res.locals;
  const sessions = await Session.find(
    { owner, expires: { $gt: new Date() } },
    "createdAt expires",
  );
  res.json({
    data: sessions.map((s) => ({ ...s.toObject(), current: s.id === sid })),
  });
});
auth.delete("/users/sessions", async (_, res) => {
  await Session.deleteMany({
    owner: res.locals.owner,
    _id: { $ne: res.locals.sid },
  });
  res.json({ data: true });
});
