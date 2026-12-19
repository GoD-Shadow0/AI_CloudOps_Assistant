import { useEffect, useState } from "react";
import Link from "next/link";
import { call, Project } from "@/lib/api";

export function Pagination({
  page,
  limit,
  total,
  onPage,
  onSize,
}: {
  page: number;
  limit: number;
  total: number;
  onPage: (value: number) => void;
  onSize: (value: number) => void;
}) {
  const last = Math.max(1, Math.ceil(total / limit));
  if (total <= 10 && page === 1) return null;
  const start = Math.max(1, Math.min(page - 1, last - 2));
  const pages = Array.from({ length: Math.min(3, last) }, (_, i) => start + i);
  return (
    <nav className="pager" aria-label="Results pages">
      <span role="status">
        {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of{" "}
        {total.toLocaleString()}
      </span>
      <label>
        Rows per page
        <select value={limit} onChange={(e) => onSize(Number(e.target.value))}>
          {[10, 20, 50].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <div className="page-buttons">
        <button
          aria-label="First page"
          disabled={page === 1}
          onClick={() => onPage(1)}
        >
          «
        </button>
        <button
          aria-label="Previous page"
          disabled={page === 1}
          onClick={() => onPage(page - 1)}
        >
          ‹
        </button>
        {pages.map((n) => (
          <button
            key={n}
            aria-current={n === page ? "page" : undefined}
            aria-label={"Page " + n}
            onClick={() => onPage(n)}
          >
            {n}
          </button>
        ))}
        <button
          aria-label="Next page"
          disabled={page >= last}
          onClick={() => onPage(page + 1)}
        >
          ›
        </button>
        <button
          aria-label="Last page"
          disabled={page >= last}
          onClick={() => onPage(last)}
        >
          »
        </button>
      </div>
    </nav>
  );
}

export function ProjectPicker({ project }: { project?: Project }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{
    projects: Project[];
    total: number;
  }>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (project) return;
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        const params = new URLSearchParams({
          view: "projects",
          q: query,
          page: String(page),
        });
        call<{ projects: Project[]; total: number }>(
          "/workspace?" + params,
          "GET",
          undefined,
          controller.signal,
        )
          .then((value) => {
            if (!controller.signal.aborted) setResult(value);
          })
          .catch(() => {
            if (!controller.signal.aborted) setError(true);
          });
      },
      query ? 280 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [project, query, page]);
  const options = project ? [project] : result?.projects;
  return (
    <>
      {!project && !query && result?.total === 0 && (
        <p>
          <Link href="/projects">Create a project</Link> before adding a
          deployment.
        </p>
      )}
      {!project && (query || page > 1 || (result?.total ?? 0) > 10) && (
        <label>
          Find a project
          <input
            maxLength={120}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
              setError(false);
              setResult(undefined);
            }}
          />
        </label>
      )}
      <label>
        Project
        <select name="projectId" required key={page + query}>
          {!options?.length && (
            <option value="">
              {error
                ? "Unable to load projects"
                : !options
                  ? "Loading…"
                  : "No matching projects"}
            </option>
          )}
          {options?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {result && result.total > 10 && (
        <div className="actions">
          <button
            type="button"
            className="secondary"
            disabled={page === 1}
            onClick={() => {
              setResult(undefined);
              setPage(page - 1);
            }}
          >
            Previous projects
          </button>
          <button
            type="button"
            className="secondary"
            disabled={page * 10 >= result.total}
            onClick={() => {
              setResult(undefined);
              setPage(page + 1);
            }}
          >
            More projects
          </button>
        </div>
      )}
    </>
  );
}
