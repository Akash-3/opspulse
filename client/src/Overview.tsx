import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Server,
  Timer,
  Activity,
  TriangleAlert,
  Plus,
  Download,
  Clock,
  CalendarDays,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  PieChart,
  Pie,
  BarChart,
  Bar,
} from "recharts";
import {
  duration,
  type Metrics,
  type Point,
  raw,
  run,
  useData,
  tone,
} from "./api";
import { Checks, Empty, Incidents, Loading } from "./shared";
const tip = {
  background: "var(--card)",
  border: "1px solid var(--line)",
  borderRadius: 10,
  color: "var(--ink)",
};
export function Trend({
  recent,
  data,
  field,
  title,
}: {
  data: Point[];
  recent?: Metrics["recent"];
  field: "averageMs" | "uptime" | "incidents";
  title: string;
}) {
  const unit = field === "uptime" ? "%" : field === "averageMs" ? " ms" : "";
  const color =
    field === "incidents"
      ? "#ef6262"
      : field === "uptime"
        ? "#0eaa80"
        : "#526bdf";
  const individual =
    recent && recent.length > 1 && data.filter((p) => p.samples).length === 1;
  if (individual)
    data = [...recent]
      .reverse()
      .map((c) => ({
        time: c.createdAt,
        samples: 1,
        averageMs: c.ms ?? null,
        uptime: c.state === "Down" ? 0 : 100,
      }));
  const rows = data.filter((r) => r[field] != null);
  return (
    <section>
      <div className="between">
        <h2>{title}</h2>
        <small>
          {individual
            ? "Latest " + data.length + " checks"
            : data.length <= 49 &&
                data[1]?.time &&
                +new Date(data[1].time) - +new Date(data[0]!.time!) === 3600000
              ? "Hourly"
              : "Daily"}
        </small>
      </div>
      {!rows.length ? (
        <Empty>No samples in this range.</Empty>
      ) : (
        <div className="chart">
          <ResponsiveContainer>
            <AreaChart
              data={data}
              margin={{ top: 18, right: 18, bottom: 0, left: 0 }}
            >
              <defs>
                <linearGradient id={field} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity=".26" />
                  <stop offset="100%" stopColor={color} stopOpacity=".015" />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="var(--line)"
                strokeDasharray="4 4"
              />
              <XAxis
                dataKey="time"
                axisLine={false}
                tickLine={false}
                minTickGap={32}
                tickFormatter={(v) =>
                  individual
                    ? new Date(String(v)).toLocaleTimeString()
                    : new Date(String(v)).toLocaleString(
                        undefined,
                        data[1]?.time &&
                          +new Date(data[1].time) -
                            +new Date(data[0]!.time!) ===
                            3600000
                          ? { hour: "2-digit", minute: "2-digit" }
                          : { month: "short", day: "numeric" },
                      )
                }
              />
              <YAxis
                width={60}
                unit={unit}
                axisLine={false}
                tickLine={false}
                domain={field === "uptime" ? [0, 100] : [0, "auto"]}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={tip}
                labelFormatter={(v) =>
                  individual
                    ? new Date(String(v)).toLocaleTimeString()
                    : new Date(String(v)).toLocaleString()
                }
              />
              <Area
                type="linear"
                name={title}
                dataKey={field}
                unit={unit}
                stroke={color}
                strokeWidth={2.3}
                fill={"url(#" + field + ")"}
                dot={{ r: 3, fill: color }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
function Distribution({ states }: { states: Metrics["states"] }) {
  const total = states.reduce((n, s) => n + s.value, 0);
  return (
    <section>
      <h2>Service health</h2>
      <div className="donut">
        <div>
          <PieChart width={152} height={152}>
            <Pie
              data={states.map((s) => ({ ...s, fill: tone[s._id] }))}
              dataKey="value"
              innerRadius={53}
              outerRadius={71}
              stroke="none"
              paddingAngle={3}
              isAnimationActive={false}
            />
          </PieChart>
          <strong>
            {total}
            <small>Services</small>
          </strong>
        </div>
        <div className="grow">
          {Object.entries(tone).map(([s, color]) => (
            <div className="row" key={s}>
              <i style={{ background: color }} />
              {s}
              <b className="ml-auto">
                {states.find((v) => v._id === s)?.value || 0}
              </b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
export function Overview({ reports = false }: { reports?: boolean }) {
  const [days, set] = useState("1"),
    [source, sourceSet] = useState("live");
  const [custom, dates] = useState({ from: "", to: "" });
  const range =
    days === "custom"
      ? custom
      : {
          from: new Date(
            Math.floor(Date.now() / 60000) * 60000 - Number(days) * 86400000,
          ).toISOString(),
          to: "",
        };
  const filter =
    "?source=" +
    source +
    (range.from ? "&from=" + range.from : "") +
    (range.to ? "&to=" + range.to : "");
  const { data } = useData<Metrics>("/analytics" + filter);
  const d = data?.data;
  async function download(kind: string) {
    const file = await (await raw("/reports/" + kind + filter)).blob(),
      link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "opspulse-" + kind + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  return (
    <div className="stack">
      <div className="between">
        <div>
          <h1>{reports ? "Analytics & reports" : "Monitoring overview"}</h1>
          <p>
            {reports
              ? "Compare performance and export your records."
              : "Service health and incident activity across your workspace."}
          </p>
        </div>
        <div className="row wrap">
          <label className="selector">
            <CalendarDays />
            <select
              aria-label="Date range"
              value={days}
              onChange={(e) => set(e.target.value)}
            >
              <option value="1">Last 24 hours</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="custom">Custom dates</option>
            </select>
          </label>
          {!reports ? (
            <Link className="btn primary" to="/services/new">
              <Plus />
              Add service
            </Link>
          ) : (
            <select
              aria-label="Data source"
              value={source}
              onChange={(e) => sourceSet(e.target.value)}
            >
              <option value="live">Recorded checks</option>
              <option value="seed">Seeded history</option>
            </select>
          )}
        </div>
      </div>
      {days === "custom" && (
        <form
          className="row wrap"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const from = new Date(String(f.get("start"))),
              to = new Date(+new Date(String(f.get("end"))) + 86400000);
            if (+to <= +from || +to - +from > 90 * 86400000)
              return alert("Choose 1–90 days");
            dates({ from: from.toISOString(), to: to.toISOString() });
          }}
        >
          <label>
            From (UTC)
            <input type="date" name="start" required />
          </label>
          <label>
            Through
            <input type="date" name="end" required />
          </label>
          <button>Apply</button>
          <small>
            {custom.from
              ? custom.from.slice(0, 10) +
                " to " +
                new Date(+new Date(custom.to) - 86400000)
                  .toISOString()
                  .slice(0, 10)
              : "Showing the last 24 hours until applied"}
          </small>
        </form>
      )}
      {!d ? (
        <Loading />
      ) : (
        <>
          {source === "seed" ? (
            <p className="hint">
              Synthetic demo history only. Current service states and open
              incidents are live.
            </p>
          ) : (
            d.byService.some((v) => v.demo) && (
              <small>
                Includes real checks of controlled demo endpoints. Seeded
                samples excluded.
              </small>
            )
          )}
          <div className="metrics">
            {(
              [
                [
                  Server,
                  "Services",
                  d.states.reduce((n, s) => n + s.value, 0),
                  "Registered now",
                ],
                [
                  Activity,
                  "Uptime",
                  d.uptime === null ? "—" : d.uptime + "%",
                  d.samples
                    ? d.samples.toLocaleString() + " checks"
                    : "No samples",
                ],
                [
                  Timer,
                  "Avg. response",
                  d.averageMs === null ? "—" : d.averageMs + " ms",
                  "All attempts",
                ],
                [TriangleAlert, "Active incidents", d.active, "Currently open"],
                [
                  Clock,
                  "Downtime",
                  source === "seed" ? "—" : duration(d.downtime),
                  "Service time in range",
                ],
              ] as const
            ).map(([Icon, name, value, caption]) => (
              <section key={name}>
                <div className="row">
                  <i>
                    <Icon />
                  </i>
                  {name}
                </div>
                <strong>{value}</strong>
                <small>{caption}</small>
              </section>
            ))}
          </div>
          <div className="split">
            <Trend
              recent={d.recent}
              data={d.trend}
              title="Response time"
              field="averageMs"
            />
            <Distribution states={d.states} />
          </div>
          {!d.samples && !d.states.length && (
            <section>
              <h2>Start your first check</h2>
              <p>
                Add a public HTTP endpoint or a controlled demo service to see
                results here.
              </p>
              <Link to="/services/new">Add a service →</Link>
            </section>
          )}
          {reports && (
            <>
              <div className="pair">
                <Trend
                  recent={d.recent}
                  data={d.trend}
                  field="uptime"
                  title="Uptime history"
                />
                <Trend
                  data={d.trend}
                  field="incidents"
                  title="Incidents opened"
                />
              </div>
              <div className="pair">
                {[false, true].map((errors) => (
                  <section key={String(errors)}>
                    <h2>
                      {errors ? "Error categories" : "Response by service (ms)"}
                    </h2>
                    {(errors ? d.errors : d.byService).length ? (
                      <div className="chart">
                        <ResponsiveContainer>
                          <BarChart
                            data={
                              errors
                                ? d.errors.map((e) => ({
                                    value: e.value,
                                    name: e._id,
                                  }))
                                : d.byService.map((v) => ({
                                    name: v.name || "",
                                    value: v.averageMs ?? 0,
                                  }))
                            }
                          >
                            <XAxis dataKey="name" />
                            <YAxis />
                            <Tooltip contentStyle={tip} />
                            <Bar
                              dataKey="value"
                              fill={errors ? "#e97951" : "#526bdf"}
                              radius={[5, 5, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <Empty>No matching results.</Empty>
                    )}
                  </section>
                ))}
              </div>
              <section>
                <h2>Export CSV</h2>
                <div className="row wrap mt-4">
                  {["availability", "response", "checks", "incidents"]
                    .filter((k) => source === "live" || k !== "incidents")
                    .map((kind) => (
                      <button
                        key={kind}
                        onClick={() => run(() => download(kind))}
                      >
                        <Download />
                        {kind}
                      </button>
                    ))}
                </div>
              </section>
            </>
          )}
          <Checks rows={d.recent} />
          {source === "live" && (
            <section>
              <div className="between">
                <h2>Recent incidents</h2>
                <Link to="/incidents">View all →</Link>
              </div>
              <Incidents rows={d.incidents} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
