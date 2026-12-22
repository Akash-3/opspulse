import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import {
  Plus,
  Pause,
  Play,
  Pencil,
  Trash2,
  ArrowRight,
  RefreshCw,
  Server,
} from "lucide-react";
import {
  change,
  date,
  run,
  tone,
  useData,
  type Monitor,
  type Check,
  type Metrics,
  type EventRow,
} from "./api";
import { Badge, Checks, Empty, Loading, Pager, Incidents } from "./shared";
import { Trend } from "./Overview";
export function Services() {
  const [search, find] = useState(""),
    [state, filter] = useState(""),
    [sort, order] = useState("name"),
    [page, set] = useState(1);
  const { data } = useData<Monitor[]>(
    "/services?" +
      new URLSearchParams({ search, state, sort, page: String(page) }),
  );
  return (
    <div className="stack">
      <div className="between">
        <div>
          <h1>Services</h1>
          <p>Manage endpoints and check schedules.</p>
        </div>
        <Link className="btn primary" to="/services/new">
          <Plus />
          Add service
        </Link>
      </div>
      <section>
        <div className="row wrap mb-4">
          <input
            aria-label="Search services"
            className="grow"
            value={search}
            placeholder="Search by name"
            maxLength={80}
            onChange={(e) => {
              find(e.target.value);
              set(1);
            }}
          />
          <select
            aria-label="Status"
            onChange={(e) => {
              filter(e.target.value);
              set(1);
            }}
          >
            <option value="">All statuses</option>
            {Object.keys(tone).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select aria-label="Sort" onChange={(e) => order(e.target.value)}>
            <option value="name">Name A–Z</option>
            <option value="last">Last checked</option>
            <option value="ms">Slowest first</option>
          </select>
        </div>
        {!data ? (
          <Loading />
        ) : data.data.length ? (
          data.data.map((s) => (
            <Link key={s._id} className="item" to={"/services/" + s._id}>
              <i>
                <Server />
              </i>
              <div className="grow">
                <b>{s.name}</b>
                <small>
                  {s.demo ? "Controlled demo" : s.url} · {s.environment}
                </small>
              </div>
              <div className="desktop">
                {s.ms != null ? s.ms + " ms" : "—"}
                <small>{date(s.last)}</small>
              </div>
              <Badge state={s.state} />
              <ArrowRight />
            </Link>
          ))
        ) : (
          <Empty>No matching services.</Empty>
        )}
        <Pager page={page} total={data?.total || 0} set={set} />
      </section>
    </div>
  );
}
type Fields = Omit<Monitor, "tags"> & { tags: string };
export function Editor({
  demo,
  s,
  close,
}: {
  demo: boolean;
  s?: Monitor;
  close?: () => void;
}) {
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({
    defaultValues: s
      ? {
          name: s.name,
          url: s.url,
          description: s.description,
          method: s.method,
          expected: s.expected,
          threshold: s.threshold,
          timeout: s.timeout,
          interval: s.interval,
          demo: s.demo,
          enabled: s.enabled,
          category: s.category,
          environment: s.environment,
          tags: s.tags.join(", "),
        }
      : {
          interval: 60,
          timeout: 5000,
          threshold: 1000,
          expected: 200,
          enabled: true,
          category: "API",
          demo: false,
        },
  });
  const [error, fail] = useState("");
  return (
    <form
      className="stack"
      onSubmit={handleSubmit(async (values) => {
        try {
          const payload = {
            ...values,
            url: values.demo ? "" : values.url,
            demo: s?.demo ?? !!values.demo,
            tags: values.tags
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
          };
          const saved = await change<Monitor>(
            s ? "/services/" + s._id : "/services",
            s ? "PATCH" : "POST",
            payload,
            "Monitor saved",
          );
          if (close) close();
          else navigate("/services/" + saved._id);
        } catch (e) {
          fail((e as Error).message);
        }
      })}
    >
      <h1>{s ? "Edit service" : "Add service"}</h1>
      <section className="stack">
        <h2>Endpoint</h2>
        {demo && !s && (
          <label className="row">
            <input type="checkbox" {...register("demo")} />
            Use controlled demo endpoint
          </label>
        )}
        <label>
          Service name
          <input maxLength={80} {...register("name", { required: true })} />
        </label>
        {!watch("demo") && (
          <label>
            Endpoint URL
            <input
              type="url"
              placeholder="https://example.org/health"
              {...register("url", { validate: (v) => !!watch("demo") || !!v })}
            />
          </label>
        )}
        <label>
          Description
          <textarea maxLength={500} {...register("description")} />
        </label>
        <div className="pair">
          <label>
            HTTP method
            <select {...register("method")}>
              <option>GET</option>
              <option>HEAD</option>
            </select>
          </label>
          <label>
            Environment
            <select {...register("environment")}>
              {["Production", "Staging", "Development"].map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
          </label>
          <label>
            Category
            <input {...register("category", { required: true })} />
          </label>
          <label>
            Tags, comma separated
            <input {...register("tags")} />
          </label>
        </div>
      </section>
      <section className="stack">
        <h2>Check policy</h2>
        <div className="pair">
          {(
            [
              ["expected", "Expected status", 200, 599],
              ["interval", "Frequency (seconds)", 10, 86400],
              ["timeout", "Timeout (ms)", 250, 15000],
              ["threshold", "Slow threshold (ms)", 50, 15000],
            ] as const
          ).map(([key, label, min, max]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                min={min}
                max={max}
                {...register(key, { valueAsNumber: true, required: true })}
              />
            </label>
          ))}
        </div>
        <label className="row">
          <input type="checkbox" {...register("enabled")} />
          Monitoring enabled
        </label>
      </section>
      <span role="alert">
        {Object.keys(errors).length
          ? "Check the required fields: " + Object.keys(errors).join(", ")
          : error}
      </span>
      <div className="row">
        <button className="primary" disabled={isSubmitting}>
          Save service
        </button>
        <button
          type="button"
          onClick={() => (close ? close() : navigate("/services"))}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
export function Details() {
  const { id } = useParams(),
    navigate = useNavigate(),
    path = "/services/" + id;
  const s = useData<Monitor>(path).data?.data;
  const [page, set] = useState(1),
    [edit, editing] = useState(false),
    [mode, select] = useState("healthy"),
    [busy, working] = useState(false);
  const checks = useData<Check[]>(path + "/checks?page=" + page).data;
  const metrics = useData<Metrics>("/analytics?service=" + id).data?.data;
  const incidents = useData<EventRow[]>("/incidents?service=" + id).data?.data;
  async function check() {
    working(true);
    try {
      await change(path + "/checks", "POST", {}, "Check completed");
    } finally {
      working(false);
    }
  }
  if (!s || !metrics || !checks) return <Loading />;
  if (edit) return <Editor demo={s.demo} s={s} close={() => editing(false)} />;
  return (
    <div className="stack">
      <Link to="/services">← All services</Link>
      <div className="between">
        <div>
          <div className="row wrap">
            <h1>{s.name}</h1>
            <Badge state={s.state} />
          </div>
          <p>
            {s.method} · {s.demo ? "Controlled demo endpoint" : s.url}
          </p>
        </div>
        <div className="row wrap">
          <button
            className="primary"
            disabled={!s.enabled || busy}
            onClick={() => run(check)}
          >
            <RefreshCw />
            Check now
          </button>
          <button
            onClick={() =>
              run(() =>
                change(
                  path,
                  "PATCH",
                  { enabled: !s.enabled },
                  s.enabled ? "Paused" : "Resumed",
                ),
              )
            }
          >
            {s.enabled ? <Pause /> : <Play />}
            {s.enabled ? "Pause" : "Resume"}
          </button>
          <button onClick={() => editing(true)}>
            <Pencil />
            Edit
          </button>
          <button
            aria-label="Delete service"
            className="danger"
            onClick={() => {
              if (
                confirm(
                  "Remove this monitor and close active incidents? History will be kept.",
                )
              )
                run(async () => {
                  await change(path, "DELETE", undefined, "Removed");
                  navigate("/services");
                });
            }}
          >
            <Trash2 />
          </button>
        </div>
      </div>
      {s.demo && (
        <section className="between">
          <div>
            <h2>Demo controls</h2>
            <small>
              Apply a scenario, then run a check or wait for the next scheduled
              probe.
            </small>
          </div>
          <div className="row">
            <select
              aria-label="Scenario"
              value={mode}
              onChange={(e) => select(e.target.value)}
            >
              {[
                "healthy",
                "slow",
                "outage",
                "error",
                "temporary",
                "intermittent",
                "recovery",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <button
              onClick={() =>
                run(() =>
                  change(
                    path + "/demo",
                    "POST",
                    { mode },
                    "Scenario applied · " + mode,
                  ),
                )
              }
            >
              Apply scenario
            </button>
          </div>
        </section>
      )}
      <section>
        <div className="between">
          <h2>Availability · last 24 hours</h2>
          <b>
            {metrics.uptime === null
              ? "No samples"
              : metrics.uptime + "% uptime"}
          </b>
        </div>
        <div className="bars">
          {metrics.trend.map((t) => (
            <span
              key={t.time}
              title={
                date(t.time) +
                " · " +
                (t.uptime ?? "No data") +
                (t.uptime === null ? "" : "%")
              }
              style={{
                background:
                  t.uptime == null
                    ? "var(--line)"
                    : t.uptime === 100
                      ? tone.Operational
                      : tone.Down,
              }}
            />
          ))}
        </div>
        <small>
          Hourly buckets · green means all passed, red includes failures, grey
          has no samples
        </small>
      </section>
      <div className="pair">
        <Trend
          title="Response time"
          field="averageMs"
          recent={metrics.recent}
          data={metrics.trend}
        />
        <Trend
          title="Uptime history"
          field="uptime"
          recent={metrics.recent}
          data={metrics.trend}
        />
      </div>
      <section>
        <h2>Configuration</h2>
        <p>{s.description}</p>
        <p>
          {s.environment} · {s.category} · {s.tags.join(", ")}
        </p>
        <p>
          Every {s.interval}s · Expect HTTP {s.expected} · Timeout {s.timeout}{" "}
          ms · Slow over {s.threshold} ms
        </p>
      </section>
      <Checks rows={checks.data} />
      <Pager page={page} total={checks.total} set={set} />
      <section>
        <h2>Associated incidents</h2>
        <Incidents rows={incidents || []} />
      </section>
    </div>
  );
}
