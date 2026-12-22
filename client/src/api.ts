import { QueryClient, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
export type User = {
  _id: string;
  name: string;
  email: string;
  theme: string;
  demo: boolean;
};
export type Monitor = {
  _id: string;
  name: string;
  description: string;
  url: string;
  method: string;
  expected: number;
  threshold: number;
  timeout: number;
  interval: number;
  demo: boolean;
  state: string;
  enabled: boolean;
  category: string;
  environment: string;
  tags: string[];
  ms?: number;
  last?: string;
};
export type EventRow = {
  _id: string;
  createdAt: string;
  name: string;
  message: string;
  service: string;
  incident?: string;
  read: boolean;
  status: string;
  reason: string;
  severity: string;
  resolved?: string;
  failures: number;
  timeline: { at: string; message: string }[];
  active: boolean;
  demo: boolean;
  action: string;
};
export type Check = Omit<Monitor, "last"> & {
  createdAt: string;
  service: string;
  status: number;
  message: string;
  seeded: boolean;
};
export type Point = {
  name?: string;
  time?: string;
  _id?: string;
  value?: number;
  averageMs: number | null;
  uptime: number | null;
  samples: number;
  incidents?: number;
  demo?: boolean;
};
export type Metrics = {
  states: { _id: string; value: number }[];
  active: number;
  downtime: number;
  averageMs: number | null;
  uptime: number | null;
  samples: number;
  trend: Point[];
  byService: Point[];
  recent: Check[];
  incidents: EventRow[];
  errors: { _id: string; value: number }[];
};
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 10000 } },
});
let refreshing: Promise<boolean> | undefined;
export async function raw(path: string, method = "GET", body?: unknown) {
  const send = () =>
    fetch("/api/v1" + path, {
      method,
      ...(body
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
  let r = await send();
  if (r.status === 401 && !path.startsWith("/auth")) {
    refreshing ??= fetch("/api/v1/auth/refresh", { method: "POST" })
      .then((r) => r.ok)
      .finally(() => (refreshing = undefined));
    if (await refreshing) r = await send();
    else {
      cache.removeQueries({ queryKey: ["workspace"] });
      cache.setQueryData(["me"], null);
      throw new Error("Session ended");
    }
  }
  if (!r.ok)
    throw new Error(
      (await r.json().catch(() => ({}))).error || "Request failed",
    );
  return r;
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<{ data: T; total: number; unread: number }> {
  return (await raw(path, method, body)).json();
}
export function useData<T>(path: string) {
  return useQuery({
    queryKey: ["workspace", path],
    queryFn: () => api<T>(path),
    throwOnError: true,
  });
}
export function toast(message: string) {
  window.dispatchEvent(new CustomEvent("notice", { detail: message }));
}
export function refresh() {
  return cache.invalidateQueries({ queryKey: ["workspace"] });
}
export async function change<T>(
  path: string,
  method = "POST",
  body?: unknown,
  message = "Saved",
) {
  const result = await api<T>(path, method, body);
  void refresh();
  toast(message);
  return result.data;
}
export function run(action: () => Promise<unknown>) {
  void action().catch((e) => toast(e.message));
}
export function useLive(owner: string) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    const socket = io({ transports: ["websocket"] });
    let disposed = false;
    const reconnect = () => {
      if (!disposed && !socket.connected) socket.connect();
    };
    socket.on("connect", () => {
      setLive(true);
      void refresh();
    });
    socket.on("changed", () => void refresh());
    socket.on("disconnect", () => setLive(false));
    socket.on("connect_error", () => setLive(false));
    const timer = setInterval(() => {
      if (!socket.connected)
        void api("/users/me")
          .then(reconnect)
          .catch(() => setLive(false));
    }, 5000);
    return () => {
      disposed = true;
      clearInterval(timer);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [owner]);
  return live;
}
export const date = (d?: string) =>
  d
    ? new Date(d).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "—";
export function duration(ms: number) {
  const s = Math.floor(ms / 1000);
  return s >= 3600
    ? Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m"
    : s >= 60
      ? Math.floor(s / 60) + "m " + (s % 60) + "s"
      : s + "s";
}
export const tone: Record<string, string> = {
  Operational: "#119970",
  Down: "#e25057",
  Paused: "#8994a6",
  Degraded: "#d78c19",
  Pending: "#a7b1c2",
};
