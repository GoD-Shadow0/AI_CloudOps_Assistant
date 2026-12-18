import Link from "next/link";
import { Dashboard, Deployment, date } from "@/lib/api";
import { DeploymentTrend, NavIcon } from "./visuals";
export function Badge({ value }: { value: string }) {
  return (
    <span className={"badge " + value.toLowerCase()}>
      {value.replaceAll("_", " ").toLowerCase()}
    </span>
  );
}
export function DeployTable({
  rows,
  empty = "No deployments yet.",
}: {
  rows: Deployment[];
  empty?: string;
}) {
  if (!rows.length) return <div className="empty">{empty}</div>;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Project / deployment</th>
            <th>Environment</th>
            <th>Status</th>
            <th>Created</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <Link href={"/deployments/" + row.id}>{row.project.name}</Link>
                <small className="mono">{row.id.slice(-9)}</small>
              </td>
              <td>{row.environment}</td>
              <td>
                <Badge value={row.status} />
              </td>
              <td>{date(row.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Overview({
  data,
  deployments,
}: {
  data: Dashboard;
  deployments: Deployment[];
}) {
  const failures = deployments.filter((row) => row.status === "FAILED").slice(0, 3);
  const finished = data.successful + data.failed;
  return (
    <>
      <div className="metric-grid">
        {[
          ["Projects", data.projects, "projects"],
          ["Deployments", data.deployments, "deployments"],
          ["Successful", data.successful, "activity"],
          ["Failed", data.failed, "logs"],
        ].map(([label, val, icon]) => (
          <section className="metric" key={label}>
            <div>
              {label}
              <NavIcon name={icon as "projects"} />
            </div>
            <strong>{val}</strong>
          </section>
        ))}
      </div>
      <div className="overview-grid">
        <section className="panel chart">
          <div className="panel-title">
            <h2>Deployment trend</h2>
            <span className="meta">Last 7 days · UTC</span>
          </div>
          <DeploymentTrend daily={data.daily} />
        </section>
        <section className="panel">
          <h2>Deployment health</h2>
          <div className="health">
            <strong>
              {finished
                ? Math.round((100 * data.successful) / finished) + "%"
                : "—"}
            </strong>
            <span>Success rate</span>
          </div>
          <div className="meter">
            <i
              style={{
                width:
                  (finished ? (100 * data.successful) / finished : 0) + "%",
              }}
            />
          </div>
          <dl className="summary-list">
            <div>
              <dt>Pending</dt>
              <dd>{data.pending}</dd>
            </div>
            <div>
              <dt>In progress</dt>
              <dd>{data.inProgress}</dd>
            </div>
          </dl>
          {failures.length > 0 && (
            <>
              <h3>Latest failures</h3>
              {failures.map((row) => (
                <Link className="activity" href={"/deployments/" + row.id} key={row.id}>
                  <strong>{row.project.name}</strong>
                  <small>{row.environment} · {date(row.createdAt)}</small>
                </Link>
              ))}
            </>
          )}
        </section>
      </div>
      <section className="panel table-panel">
        <div className="panel-title">
          <h2>Recent deployments</h2>
          <Link href="/deployments">View deployments</Link>
        </div>
        <DeployTable rows={data.recent} />
      </section>
      <div className="activity-grid">
        <section className="panel">
          <h2>Recent log uploads</h2>
          {data.logs.length ? (
            data.logs.map((l) => (
              <Link
                className="activity"
                key={l.id}
                href={"/deployments/" + l.deploymentId}
              >
                {l.originalName}
              </Link>
            ))
          ) : (
            <p className="muted">No logs uploaded yet.</p>
          )}
        </section>
        <section className="panel">
          <h2>Recent analyses</h2>
          {data.analyses.length ? (
            data.analyses.map((a) => (
              <Link
                className="activity"
                key={a.id}
                href={"/analysis/" + a.logFile.deploymentId}
              >
                {a.logFile.originalName} <Badge value={a.status} />
              </Link>
            ))
          ) : (
            <p className="muted">No analyses requested yet.</p>
          )}
        </section>
        <section className="panel">
          <h2>Risk estimates</h2>
          {data.predictions.length ? (
            data.predictions.map((p) => (
              <p className="activity" key={p.category}>
                {p.category.toLowerCase()} risk <strong>{p.count}</strong>
              </p>
            ))
          ) : (
            <p className="muted">No predictions generated yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
