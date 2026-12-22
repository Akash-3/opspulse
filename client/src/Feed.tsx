import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import {
  change,
  run,
  useData,
  cache,
  type User,
  type EventRow,
  date,
  duration,
} from "./api";
import { Badge, Loading, Empty, Incidents, Pager } from "./shared";
export function Feed({ kind }: { kind: string }) {
  const [page, set] = useState(1),
    [active, filter] = useState("");
  const { data } = useData<EventRow[]>(
    "/" + kind + "?page=" + page + (active ? "&active=" + active : ""),
  );
  if (!data) return <Loading />;
  return (
    <div className="stack">
      <div className="between">
        <h1>
          {kind === "incidents"
            ? "Incidents"
            : kind === "activity"
              ? "Activity log"
              : "Notifications"}
        </h1>
        {kind === "incidents" && (
          <select
            aria-label="Incident filter"
            value={active}
            onChange={(e) => {
              filter(e.target.value);
              set(1);
            }}
          >
            <option value="">All incidents</option>
            <option value="true">Active</option>
            <option value="false">Resolved</option>
          </select>
        )}
        {kind === "notifications" && (
          <button
            disabled={!data.unread}
            onClick={() =>
              run(() => change("/notifications", "PATCH", {}, "All read"))
            }
          >
            Mark all as read ({data.unread})
          </button>
        )}
      </div>
      <section>
        {kind === "incidents" ? (
          <Incidents rows={data.data} />
        ) : data.data.length ? (
          data.data.map((i) => (
            <div key={i._id} className="item">
              <div className="grow">
                {kind === "notifications" ? (
                  <Link
                    to={
                      i.incident
                        ? "/incidents/" + i.incident
                        : "/services/" + i.service
                    }
                  >
                    {i.message}
                  </Link>
                ) : (
                  <b>{i.message}</b>
                )}
                <small>
                  {date(i.createdAt)} ·{" "}
                  {kind === "notifications"
                    ? i.read
                      ? "Read"
                      : "Unread"
                    : i.action}
                </small>
              </div>
              {kind === "notifications" && (
                <button
                  onClick={() =>
                    run(() =>
                      change("/notifications/" + i._id, "PATCH", {
                        read: !i.read,
                      }),
                    )
                  }
                >
                  {i.read ? "Mark unread" : "Mark read"}
                </button>
              )}
            </div>
          ))
        ) : (
          <Empty>No entries yet.</Empty>
        )}
      </section>
      <Pager page={page} total={data.total} set={set} />
    </div>
  );
}
export function Incident() {
  const path = "/incidents/" + useParams().id;
  const i = useData<EventRow>(path).data?.data;
  const [note, set] = useState(""),
    [now, tick] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!i) return <Loading />;
  const update = (status?: string) =>
    run(async () => {
      await change(path, "PATCH", { status, note: note.trim() || undefined });
      set("");
    });
  return (
    <div className="stack">
      <Link to="/incidents">← Incidents</Link>
      <section className="stack">
        <div className="between">
          <h1>
            {i.name} · {i.severity}
          </h1>
          <Badge state={i.status} />
        </div>
        <h2>{i.reason}</h2>
        <p>
          {i.failures} failed checks ·{" "}
          {duration(
            Math.max(
              0,
              (i.resolved ? +new Date(i.resolved) : now) -
                +new Date(i.createdAt),
            ),
          )}
        </p>
        <p>
          Started {date(i.createdAt)} · Resolved {date(i.resolved)}
        </p>
        <Link to={"/services/" + i.service}>View service →</Link>
        {i.active && (
          <>
            <label>
              Investigation note
              <textarea
                value={note}
                maxLength={1000}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <div className="row wrap">
              <button disabled={!note.trim()} onClick={() => update()}>
                Add note
              </button>
              {i.status === "Open" && (
                <button
                  className="primary"
                  onClick={() => update("Acknowledged")}
                >
                  Acknowledge
                </button>
              )}
              {i.status === "Acknowledged" && (
                <button
                  className="primary"
                  onClick={() => update("Investigating")}
                >
                  Investigate
                </button>
              )}
              <button
                onClick={() => {
                  if (
                    confirm(
                      "Resolve manually? Another failed check will reopen a new incident.",
                    )
                  )
                    update("Resolved");
                }}
              >
                Resolve
              </button>
            </div>
          </>
        )}
      </section>
      <section>
        <h2>Timeline</h2>
        {i.timeline.map((t, index) => (
          <div className="item" key={index}>
            <small>{date(t.at)}</small>
            {t.message}
          </div>
        ))}
      </section>
    </div>
  );
}
export function Account({ user }: { user: User }) {
  const sessions =
    useData<{ createdAt: string; current: boolean }[]>("/users/sessions").data
      ?.data;
  return (
    <div className="stack">
      <h1>Account settings</h1>
      <div className="pair">
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.currentTarget));
            run(async () =>
              cache.setQueryData(
                ["me"],
                await change("/users/me", "PATCH", body),
              ),
            );
          }}
        >
          <h2>Profile</h2>
          <label>
            Name
            <input name="name" required defaultValue={user.name} />
          </label>
          <p>{user.email}</p>
          <button>Save profile</button>
        </form>
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              await change("/users/password", "POST", fields);
              cache.clear();
              location.assign("/login");
            });
          }}
        >
          <h2>Change password</h2>
          <label>
            Current password
            <input name="currentPassword" type="password" required />
          </label>
          <label>
            New password
            <input name="newPassword" type="password" minLength={12} required />
          </label>
          <button>Change and sign out</button>
        </form>
      </div>
      <section>
        <div className="between">
          <h2>Sessions</h2>
          <button
            disabled={!sessions?.some((s) => !s.current)}
            onClick={() =>
              run(() =>
                change(
                  "/users/sessions",
                  "DELETE",
                  undefined,
                  "Other sessions revoked",
                ),
              )
            }
          >
            Sign out other sessions
          </button>
        </div>
        {sessions?.map((s, i) => (
          <div key={i} className="item">
            {date(s.createdAt)} · {s.current ? "Current" : "Other session"}
          </div>
        ))}
      </section>
    </div>
  );
}
