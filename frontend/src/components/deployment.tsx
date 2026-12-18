"use client";
import { useState } from "react";
import { call, Deployment, percent, date, statuses } from "@/lib/api";
import { transfer, saveLog } from "@/lib/transfers";
import { Badge } from "./overview";
export type Run = (
  work: () => Promise<void>,
  message?: string,
) => Promise<void>;
export function DeploymentView({
  row,
  run,
  busy,
}: {
  row: Deployment;
  run: Run;
  busy: boolean;
}) {
  const log = row.logFile,
    a = log?.analysis,
    p = a?.prediction,
    found = a?.result;
  const [preview, setPreview] = useState<string | null>(null);
  const path = "/deployments/" + row.id;

  return (
    <>
      <section className="panel">
        <div className="panel-title">
          <h2>{row.project.name}</h2>
          <Badge value={row.status} />
        </div>
        <dl className="summary-list">
          <div>
            <dt>Environment</dt>
            <dd>{row.environment}</dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>{date(row.createdAt)}</dd>
          </div>
          <div>
            <dt>Deployment ID</dt>
            <dd className="mono">{row.id}</dd>
          </div>
        </dl>
        <label className="inline-label">
          Update status
          <select
            aria-label="Update deployment status"
            disabled={busy}
            value={row.status}
            onChange={(e) => {
              const status = e.target.value;
              void run(async () => {
                await call(path + "/status", "PATCH", { status });
              }, "Deployment status updated");
            }}
          >
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </section>
      <div className="detail-grid">
        <section className="panel">
          <h2>Deployment log</h2>
          {log ? (
            <>
              <p>
                <strong>{log.originalName}</strong>
                <br />
                <span className="meta">
                  {log.fileSize.toLocaleString()} bytes · {date(log.createdAt)}
                </span>
              </p>
              <div className="actions">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(() => saveLog(row.id, log.originalName))
                  }
                >
                  Download log
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    if (preview !== null) {
                      setPreview(null);
                      return;
                    }
                    void run(async () => {
                      const r = await transfer(row.id);
                      const blob = await r.blob();
                      setPreview(
                        (await blob.slice(0, 32768).text()) +
                          (blob.size > 32768
                            ? "\n… Preview limited to 32 KiB."
                            : ""),
                      );
                    });
                  }}
                >
                  {preview === null ? "View log" : "Close preview"}
                </button>
              </div>
              {preview !== null && <pre>{preview}</pre>}
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void run(async () => {
                  await transfer(row.id, data);
                }, "Log uploaded");
              }}
            >
              <label>
                Choose a log
                <input
                  type="file"
                  required
                  accept=".log,.txt,.json"
                  name="file"
                />
              </label>
              <small>UTF-8 text or JSON, up to 10 MiB.</small>
              <button disabled={busy}>Upload log</button>
            </form>
          )}
        </section>
        <section className="panel">
          <h2>Failure prediction</h2>
          {p ? (
            <>
              <div className="health">
                <strong>{percent(p.riskScore)}</strong>
                <Badge value={p.category} />
              </div>
              <p>Success probability {percent(p.successProbability)}</p>
              <small>{p.modelVersion} · Synthetic training data</small>
            </>
          ) : (
            <>
              <p className="muted">
                Estimate risk from log signals and earlier deployments in this
                project.
              </p>
              <button
                disabled={busy || a?.status !== "COMPLETED"}
                onClick={() =>
                  void run(async () => {
                    await call(path + "/prediction", "POST");
                  }, "Risk estimate saved")
                }
              >
                Generate prediction
              </button>
            </>
          )}
        </section>
      </div>
      <section className="panel">
        <div className="panel-title">
          <h2>Log analysis</h2>
          {a && <Badge value={a.status} />}
        </div>
        {found ? (
          <>
            <p className="meta">
              {found.mode === "demo"
                ? "Development demo · rule-based"
                : "OpenRouter"}{" "}
              · {found.model}
            </p>
            <Badge value={found.severity} />
            <p>{found.summary}</p>
            <h3>Likely root cause</h3>
            <p>{found.rootCause}</p>
            {(
              [
                ["Possible causes", found.possibleCauses],
                ["Suggested fixes", found.fixes],
                ["Evidence", found.evidence],
              ] as const
            ).map(
              ([title, items]) =>
                items.length > 0 && (
                  <div key={title}>
                    <h3>{title}</h3>
                    <ul>
                      {items.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                ),
            )}
          </>
        ) : (
          <>
            <p className="muted">
              {a?.error ||
                (a && a.status !== "FAILED"
                  ? "Analysis is running. This view updates automatically."
                  : "Upload a log to analyze errors and review evidence.")}
            </p>
            <button
              disabled={
                busy ||
                !log ||
                a?.status === "PENDING" ||
                a?.status === "PROCESSING"
              }
              onClick={() =>
                void run(async () => {
                  await call(path + "/analysis", "POST");
                }, "Analysis queued")
              }
            >
              {a?.status === "FAILED" ? "Retry analysis" : "Analyze log"}
            </button>
          </>
        )}
      </section>
      <section className="panel">
        <h2>Deployment report</h2>
        <p className="muted">
          Include this deployment, its log, the analysis and the risk estimate
          in a PDF.
        </p>
        <button
          disabled={busy || !p}
          onClick={() =>
            void run(async () => {
              const report = await call<{ id: string }>(
                path + "/reports",
                "POST",
              );
              const link = document.createElement("a");
              link.href = "/api/gateway/reports/" + report.id + "/download";
              link.download = "deployment-review.pdf";
              link.click();
            }, "Report saved to Reports")
          }
        >
          Generate report
        </button>
      </section>
    </>
  );
}
