import type { ReactNode } from "react";
import styles from "./visuals.module.css";

/** Decorative beside the product name. Label its parent when used on its own. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
    >
      <rect width="36" height="36" rx="10" fill="#123C3C" />
      <path d="m6.5 17 11.5-6.4L29.5 17 18 23.4Z" fill="#B4F3C8" />
      <path
        d="m6.5 21.5 11.5 6.4 11.5-6.4"
        stroke="#66D5AD"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="m18 10.6 11.5 6.4L18 23.4Z" fill="#79E6B6" />
    </svg>
  );
}

const glyphs = {
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.4" />
      <rect x="14" y="3" width="7" height="7" rx="1.4" />
      <rect x="3" y="14" width="7" height="7" rx="1.4" />
      <rect x="14" y="14" width="7" height="7" rx="1.4" />
    </>
  ),
  projects: (
    <path d="M3 7V5.5A1.5 1.5 0 0 1 4.5 4H9l2.4 3h7.9a1.7 1.7 0 0 1 1.7 1.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5V7Z" />
  ),
  deployments: (
    <>
      <path d="m3 8 9-5 9 5-9 5Z" />
      <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
    </>
  ),
  logs: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="m7 9 3 3-3 3m6 0h4" />
    </>
  ),
  analysis: (
    <>
      <rect x="5" y="5" width="14" height="14" rx="3" />
      <path d="M8.5 12h2l1.5-3 1.5 6 1.5-3h1.5M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3" />
    </>
  ),
  chat: (
    <>
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H10l-6 4Z" />
      <path d="M8 9h8m-8 4h5" />
    </>
  ),
  predictions: (
    <>
      <path d="M3 20h18M4 15l4-5 4 3 7-9m-4 0h4v4" />
    </>
  ),
  reports: (
    <>
      <path d="M6 3h8l4 4v14H6Zm8 0v5h4M9.5 12h5m-5 4h5" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h7m4 0h5M4 17h2m5 0h9" />
      <circle cx="13" cy="7" r="2.5" />
      <circle cx="8.5" cy="17" r="2.5" />
    </>
  ),
  logout: (
    <>
      <path d="M10 3H5v18h5m-1-9h12m-5-5 5 5-5 5" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  plus: <path d="M12 4v16M4 12h16" />,
  activity: <path d="M2 12h5l3-7 4 14 3-7h5" />,
} satisfies Record<string, ReactNode>;

export type NavIconName = keyof typeof glyphs;
export function NavIcon({
  name,
  size = 18,
}: {
  name: NavIconName;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyphs[name]}
    </svg>
  );
}

export type DeploymentDay = { date: string; success: number; failed: number };
const shortDate = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function countTicks(peak: number) {
  const target = Math.max(1, peak / 4);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step =
    magnitude * ([1, 2, 5, 10].find((n) => magnitude * n >= target) ?? 10);
  return Array.from({ length: Math.ceil(peak / step) + 1 }, (_, i) => i * step);
}

export function DeploymentTrend({
  daily,
}: {
  daily: readonly DeploymentDay[];
}) {
  const days = daily
    .map((day) => ({ ...day, timestamp: Date.parse(day.date) }))
    .filter((day) => Number.isFinite(day.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp);
  const peak = days.reduce(
    (value, day) => Math.max(value, day.success, day.failed),
    0,
  );
  if (!peak) {
    return (
      <div className={styles.empty}>
        <NavIcon name="activity" size={30} />
        <p>No successful or failed deployments in this period.</p>
      </div>
    );
  }

  const ticks = countTicks(peak);
  const max = ticks[ticks.length - 1];
  const start = days[0].timestamp;
  const end = days[days.length - 1].timestamp;
  const x = (time: number) =>
    start === end ? 50 : ((time - start) / (end - start)) * 100;
  const y = (count: number) => 100 * (1 - count / max);
  const series = (field: "success" | "failed") =>
    days.map((day) => `${x(day.timestamp)},${y(day[field])}`).join(" ");
  const middle = days.findIndex(
    (day) => x(day.timestamp) >= 38 && x(day.timestamp) <= 62,
  );
  const labelIndices = new Set([0, middle, days.length - 1]);

  return (
    <figure
      className={styles.chart}
      aria-label="Daily successful and failed deployments"
    >
      <figcaption className={styles.legend}>
        <span>
          <i className={styles.successKey} />
          Successful
        </span>
        <span>
          <i className={styles.failedKey} />
          Failed
        </span>
      </figcaption>
      <div className={styles.axes} aria-hidden="true">
        <div className={styles.yAxis}>
          {ticks.map((tick) => (
            <span key={tick} style={{ top: `${y(tick)}%` }}>
              {tick}
            </span>
          ))}
        </div>
        <div className={styles.plot}>
          {ticks.map((tick) => (
            <i
              key={tick}
              className={styles.gridline}
              style={{ top: `${y(tick)}%` }}
            />
          ))}
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className={styles.lines}
          >
            {days.length > 1 && (
              <polygon
                points={`0,100 ${series("success")} 100,100`}
                className={styles.fill}
              />
            )}
            <polyline
              points={series("success")}
              className={styles.successLine}
            />
            <polyline points={series("failed")} className={styles.failedLine} />
          </svg>
          {days.length <= 16 &&
            days.map((day) => (
              <div key={day.timestamp} className={styles.marks}>
                <i
                  className={styles.successPoint}
                  style={{
                    left: `${x(day.timestamp)}%`,
                    top: `${y(day.success)}%`,
                  }}
                />
                <i
                  className={styles.failedPoint}
                  style={{
                    left: `${x(day.timestamp)}%`,
                    top: `${y(day.failed)}%`,
                  }}
                />
              </div>
            ))}
          {days.map(
            (day, i) =>
              labelIndices.has(i) && (
                <span
                  className={styles.dayLabel}
                  key={day.timestamp}
                  style={{
                    left: `${x(day.timestamp)}%`,
                    transform:
                      start === end || (i > 0 && i < days.length - 1)
                        ? "translateX(-50%)"
                        : i === 0
                          ? "none"
                          : "translateX(-100%)",
                  }}
                >
                  {shortDate.format(day.timestamp)}
                </span>
              ),
          )}
        </div>
      </div>
      <details className={styles.values}>
        <summary>Daily counts</summary>
        <div className={styles.tableScroll}>
          <table>
            <thead>
              <tr>
                <th scope="col">Date (UTC)</th>
                <th scope="col">Successful</th>
                <th scope="col">Failed</th>
              </tr>
            </thead>
            <tbody>
              {days.map((day) => (
                <tr key={day.timestamp}>
                  <th scope="row">
                    {new Date(day.timestamp).toISOString().slice(0, 10)}
                  </th>
                  <td>{day.success}</td>
                  <td>{day.failed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
