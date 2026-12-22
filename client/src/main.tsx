import { Component, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Server,
  TriangleAlert,
  ChartNoAxesCombined,
  Bell,
  History,
  Settings,
  PanelLeft,
  Moon,
  Sun,
  LogOut,
  ArrowRight,
  CodeXml,
  RadioTower,
  CheckCircle2,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api, cache, useLive, run, useData, toast, type User } from "./api";
import { Brand, Loading } from "./shared";
import { Overview } from "./Overview";
import { Services, Details, Editor } from "./Services";
import { Feed, Incident, Account } from "./Feed";
import "./style.css";

const nav = [
  ["Dashboard", "/dashboard", LayoutDashboard],
  ["Services", "/services", Server],
  ["Incidents", "/incidents", TriangleAlert],
  ["Analytics", "/analytics", ChartNoAxesCombined],
  ["Notifications", "/notifications", Bell],
  ["Activity log", "/activity", History],
  ["Settings", "/settings", Settings],
] as const;
function Landing() {
  return (
    <div className="landing">
      <header>
        <Brand />
        <Link className="ml-auto" to="/login">
          Sign in
        </Link>
        <Link className="btn primary" to="/register">
          Create account
        </Link>
      </header>
      <main>
        <div>
          <span className="eyebrow">HTTP MONITORING & INCIDENTS</span>
          <h1>Know when a service goes down.</h1>
          <p>
            Check your endpoints on a schedule. Trace each failure from the
            first missed response to recovery.
          </p>
          <Link className="btn primary" to="/register">
            Start monitoring <ArrowRight />
          </Link>
        </div>
        <section className="flow">
          <small>HOW IT WORKS</small>
          {[
            [RadioTower, "Check", "Send a timed HTTP request"],
            [
              TriangleAlert,
              "Investigate",
              "Group repeated failures into one incident",
            ],
            [
              CheckCircle2,
              "Recover",
              "Resolve when the expected status returns",
            ],
          ].map(([Icon, title, text]) => {
            const Symbol = Icon as typeof RadioTower;
            return (
              <div className="row" key={String(title)}>
                <i>
                  <Symbol />
                </i>
                <div>
                  <h2>{String(title)}</h2>
                  <small>{String(text)}</small>
                </div>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
function Login({ signup = false }: { signup?: boolean }) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(
      z.object({
        name: signup ? z.string().trim().min(1).max(80) : z.string().optional(),
        email: z.email(),
        password: z
          .string()
          .min(12)
          .refine(
            (v) => new TextEncoder().encode(v).length <= 72,
            "Maximum 72 UTF-8 bytes",
          ),
      }),
    ),
  });
  const [error, setError] = useState("");
  return (
    <div className="center">
      <form
        className="card auth stack"
        onSubmit={handleSubmit(async (data) => {
          try {
            const user = await api<User>(
              signup ? "/auth/register" : "/auth/login",
              "POST",
              data,
            );
            cache.removeQueries({ queryKey: ["workspace"] });
            cache.setQueryData(["me"], user.data);
          } catch (e) {
            setError((e as Error).message);
          }
        })}
      >
        <Link to="/">
          <Brand />
        </Link>
        <h1>{signup ? "Create your workspace" : "Welcome back"}</h1>
        {signup && (
          <label>
            Name
            <input {...register("name")} />
          </label>
        )}
        <label>
          Email
          <input type="email" {...register("email")} />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            {...register("password")}
          />
        </label>
        {signup && <small>Use at least 12 characters.</small>}
        <span role="alert">{Object.values(errors)[0]?.message || error}</span>
        <button disabled={isSubmitting} className="primary">
          {signup ? "Create account" : "Sign in"}
        </button>
        <Link to={signup ? "/login" : "/register"}>
          {signup ? "Sign in instead" : "Create account"}
        </Link>
      </form>
    </div>
  );
}
function Missing() {
  return (
    <div className="center">
      <section>
        <h1>404 · Page not found</h1>
        <Link to="/">Return home</Link>
      </section>
    </div>
  );
}
class Boundary extends Component<{ children: React.ReactNode }> {
  state = { error: "" };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  render() {
    return this.state.error ? (
      <section>
        <h1>Couldn’t load this view</h1>
        <p>{this.state.error}</p>
        <button onClick={() => location.reload()}>Retry</button>{" "}
        <a href="/dashboard">Dashboard</a>
      </section>
    ) : (
      this.props.children
    );
  }
}
function Workspace({ user }: { user: User }) {
  const live = useLive(user._id),
    loc = useLocation(),
    navigate = useNavigate();
  const [collapsed, toggle] = useState(false);
  const unread = useData("/notifications?limit=1").data?.unread || 0;
  const path = nav.find(([, p]) => loc.pathname.startsWith(p));
  const logout = async () => {
    await api("/auth/logout", "POST");
    await cache.cancelQueries();
    cache.removeQueries({ queryKey: ["workspace"] });
    cache.setQueryData(["me"], null);
    navigate("/login");
  };
  const dark = user.theme === "dark";
  return (
    <div
      data-theme={user.theme}
      className={"shell " + (collapsed ? "compact" : "")}
    >
      <aside>
        <Brand />
        <small>WORKSPACE</small>
        {nav.map(([name, url, Icon]) => (
          <NavLink
            key={url}
            title={name}
            to={url}
            onClick={() => {
              if (innerWidth <= 800) toggle(false);
            }}
          >
            <Icon />
            <span>{name}</span>
            {url === "/notifications" && !!unread && <em>{unread}</em>}
          </NavLink>
        ))}
        <a className="mt-auto" href="/api/v1/docs/" target="_blank">
          <CodeXml />
          <span>API docs</span>
        </a>
        <button title="Sign out" onClick={() => run(logout)}>
          <LogOut />
          <span>Sign out</span>
        </button>
      </aside>
      <div className="body">
        <header>
          <button
            className="icon"
            aria-label="Toggle navigation"
            onClick={() => toggle(!collapsed)}
          >
            <PanelLeft />
          </button>
          <b>{path?.[0] || "OpsPulse"}</b>
          <span className={"connection ml-auto " + (live ? "ok" : "")}>
            {live ? "Live" : "Reconnecting"}
          </span>
          <button
            aria-label="Toggle theme"
            className="icon"
            onClick={() =>
              run(async () =>
                cache.setQueryData(
                  ["me"],
                  (
                    await api("/users/me", "PATCH", {
                      theme: dark ? "light" : "dark",
                    })
                  ).data,
                ),
              )
            }
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <Link className="icon" aria-label="Notifications" to="/notifications">
            <Bell />
            {unread > 0 && <em>{unread}</em>}
          </Link>
          <Link className="avatar" to="/settings" title={user.name}>
            {user.name[0]?.toUpperCase()}
          </Link>
        </header>
        <main>
          <Boundary key={loc.pathname}>
            <Routes>
              <Route path="/dashboard" element={<Overview />} />
              <Route path="/analytics" element={<Overview reports />} />
              <Route path="/services" element={<Services />} />
              <Route
                path="/services/new"
                element={<Editor demo={user.demo} />}
              />
              <Route path="/services/:id" element={<Details />} />
              <Route path="/incidents/:id" element={<Incident />} />
              {["incidents", "notifications", "activity"].map((kind) => (
                <Route
                  key={kind}
                  path={"/" + kind}
                  element={<Feed key={kind} kind={kind} />}
                />
              ))}
              <Route path="/settings" element={<Account user={user} />} />
              {["/", "/register", "/login"].map((p) => (
                <Route
                  key={p}
                  path={p}
                  element={<Navigate to="/dashboard" replace />}
                />
              ))}
              <Route path="*" element={<Missing />} />
            </Routes>
          </Boundary>
        </main>
      </div>
    </div>
  );
}
function App() {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => (await api<User>("/users/me")).data,
    staleTime: Infinity,
  });
  if (me.isPending) return <Loading />;
  if (me.isError && me.error.message !== "Session ended")
    return (
      <div className="center">
        <button onClick={() => me.refetch()}>Server unavailable · Retry</button>
      </div>
    );
  if (me.data) return <Workspace user={me.data} />;
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Login signup />} />
      {nav.map(([, url]) => (
        <Route
          key={url}
          path={url + "/*"}
          element={<Navigate to="/login" replace />}
        />
      ))}
      <Route path="*" element={<Missing />} />
    </Routes>
  );
}
function Notices() {
  const [message, set] = useState("");
  useEffect(() => {
    let timer: number;
    function show(e: Event) {
      set((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => set(""), 2000);
    }
    window.addEventListener("notice", show);
    return () => window.removeEventListener("notice", show);
  }, []);
  return message ? (
    <button className="notice" role="status" onClick={() => toast("")}>
      {message}
    </button>
  ) : null;
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <QueryClientProvider client={cache}>
      <Boundary>
        <App />
      </Boundary>
      <Notices />
    </QueryClientProvider>
  </BrowserRouter>,
);
