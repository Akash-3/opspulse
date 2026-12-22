import { ChevronLeft, ChevronRight, Activity } from "lucide-react";
import { Link } from "react-router-dom";
import { type Check, type EventRow, date } from "./api";
export function Brand() {
  return (
    <span className="brand">
      <i>
        <Activity size={23} strokeWidth={2.6} />
      </i>
      OpsPulse
    </span>
  );
}
export function Badge({ state }: { state: string }) {
  return <span className={"badge " + state}>{state}</span>;
}
export function Loading() {
  return (
    <div className="skeleton" role="status">
      Loading workspace…
    </div>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}
export function Pager({
  page,
  total,
  set,
}: {
  page: number;
  total: number;
  set: (n: number) => void;
}) {
  return total > 30 ? (
    <div className="row justify-end">
      <button
        aria-label="Previous"
        disabled={page === 1}
        onClick={() => set(page - 1)}
      >
        <ChevronLeft />
      </button>
      {page} / {Math.ceil(total / 30)}
      <button
        aria-label="Next"
        disabled={page * 30 >= total}
        onClick={() => set(page + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  ) : null;
}
export function Checks({ rows }: { rows: Check[] }) {
  return (
    <section>
      <h2>Recent checks</h2>
      {rows.length ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Service",
                  "Checked",
                  "Status",
                  "HTTP",
                  "Latency",
                  "Details",
                ].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c._id}>
                  <td>
                    <Link to={"/services/" + c.service}>{c.name}</Link>
                    {c.demo && " · Demo"}
                    {c.seeded && " · Seed"}
                  </td>
                  <td>{date(c.createdAt)}</td>
                  <td>
                    <Badge state={c.state} />
                  </td>
                  <td>{c.status ?? "—"}</td>
                  <td>{c.ms} ms</td>
                  <td>{c.message || "Expected status"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No checks in this period.</Empty>
      )}
    </section>
  );
}
export function Incidents({ rows }: { rows: EventRow[] }) {
  return rows.length ? (
    rows.map((i) => (
      <Link key={i._id} className="item" to={"/incidents/" + i._id}>
        <span className="grow">
          <b>
            {i.name}
            {i.demo && " · Demo"}
          </b>
          <small>
            {i.reason} · {date(i.createdAt)}
          </small>
        </span>
        <Badge state={i.status} />
      </Link>
    ))
  ) : (
    <Empty>No incidents to show.</Empty>
  );
}
