"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ApiError,
  call,
  Dashboard,
  Deployment,
  Project,
  Report,
  User,
  date,
  percent,
  statuses,
} from "@/lib/api";
import { BrandMark, NavIcon, NavIconName } from "./visuals";
import { Auth } from "./auth";
import { Badge, DeployTable, Overview } from "./overview";
import { DeploymentView, Run } from "./deployment";
import { Chat } from "./chat";

import { Pagination, ProjectPicker } from "./pagination";
const nav: [NavIconName, string][] = [
  ["overview", "Overview"],
  ["projects", "Projects"],
  ["deployments", "Deployments"],
  ["logs", "Logs"],
  ["analysis", "AI analysis"],
  ["chat", "AI chat"],
  ["predictions", "Predictions"],
  ["reports", "Reports"],
  ["settings", "Settings"],
];
type Data = {
  dashboard?: Dashboard;
  total: number;
  projects: Project[];
  deployments: Deployment[];
  reports: Report[];
  user: User;
};
export function Workspace() {
  return <WorkspaceView key={usePathname()} />;
}
function WorkspaceView() {
  const pathname = usePathname(),
    router = useRouter(),
    [page = "overview", id] = pathname.split("/").filter(Boolean);
  const auth = page === "login" || page === "register";
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(false);
  const params = useSearchParams();
  const q = (params.get("q") || "").slice(0, 120);
  const current = /^[1-9]\d{0,6}$/.test(params.get("page") || "")
    ? Number(params.get("page"))
    : 1;
  const limit = [20, 50].includes(Number(params.get("limit")))
    ? Number(params.get("limit"))
    : 10;
  const filter = statuses.find((s) => s === params.get("status")) || "";
  const [search, setSearch] = useState(q);
  const [revision, refresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const change = useCallback((next: Record<string, string>, push = false) => {
    const url = new URL(window.location.href);
    for (const [k, v] of Object.entries(next)) {
      if (v) url.searchParams.set(k, v);
      else url.searchParams.delete(k);
    }
    if (push) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }, []);
  useEffect(() => {
    setSearch(q);
  }, [q]);
  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => change({ q: search, page: "" }), 300);
    return () => clearTimeout(timer);
  }, [search, q, change]);
  const [menu, setMenu] = useState(false),
    [theme, setTheme] = useState("light");
  const [modal, setModal] = useState(""),
    dialog = useRef<HTMLDialogElement>(null);
  const query = new URLSearchParams({
    view: page,
    page: String(current),
    limit: String(limit),
    q,
  });
  if (filter) query.set("status", filter);
  if (id) query.set("id", id);
  const endpoint = "/workspace?" + query;
  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) {
        setData(null);
        router.replace("/login");
      } else setError((e as Error).message);
    },
    [router],
  );
  useEffect(() => {
    if (auth) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    setLoading(true);
    setError("");
    async function load() {
      try {
        const v = await call<Data>(
          endpoint,
          "GET",
          undefined,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const last = Math.max(1, Math.ceil(v.total / limit));
        if (current > last) {
          change({ page: String(last) });
          return;
        }
        setData(v);
        if (
          v.deployments.some((d) =>
            ["PENDING", "PROCESSING"].includes(
              d.logFile?.analysis?.status || "",
            ),
          ) ||
          v.dashboard?.analyses.some((a) =>
            ["PENDING", "PROCESSING"].includes(a.status),
          )
        ) {
          timer = setTimeout(() => void load(), 3000);
        }
      } catch (e) {
        if (!controller.signal.aborted) fail(e);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [endpoint, auth, revision, fail, current, limit, change]);
  useEffect(() => {
    setTheme(localStorage.getItem("cloudops-theme") || "light");
  }, []);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  const run: Run = async (work, message) => {
    setBusy(true);
    setError("");
    try {
      await work();
      if (message) {
        setLoading(true);
        refresh((i) => i + 1);
        setToast(message);
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  if (auth) return <Auth register={page === "register"} />;
  if (!data)
    return (
      <main className="loading">
        <BrandMark size={42} />
        <h1>CloudOps</h1>
        <p role="status">{error || "Loading workspace…"}</p>
        {error && <button onClick={() => location.reload()}>Try again</button>}
      </main>
    );
  const project = data.projects.find((p) => p.id === id),
    deployment = data.deployments.find((d) => d.id === id);
  const title = id
    ? (page === "projects" ? project?.name : "Deployment review") ||
      "Resource unavailable"
    : nav.find(([s]) => s === page)?.[1] || "Page unavailable";
  const rows = data.deployments;
  const paged =
    page === "projects" ||
    (!id &&
      ["logs", "analysis", "predictions", "reports", "deployments"].includes(
        page,
      ));
  const tools = (
    <div className="tools">
      <label className="search">
        <NavIcon name="search" />
        <input
          aria-label="Search workspace list"
          maxLength={120}
          type="search"
          placeholder={
            page === "projects" && !id
              ? "Search projects"
              : page === "reports"
                ? "Search reports"
                : "Project, environment, log or ID"
          }
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      {(page !== "projects" || id) && page !== "reports" && (
        <select
          aria-label="Filter status"
          value={filter}
          onChange={(e) => change({ status: e.target.value, page: "" })}
        >
          <option value="">All deployment statuses</option>
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      )}
      {(search || filter) && (
        <button
          className="secondary"
          onClick={() => {
            setSearch("");
            change({ page: "", q: "", status: "" });
          }}
        >
          Clear filters
        </button>
      )}
      <span className="result-count" aria-live="polite">
        {loading || search !== q
          ? "Updating…"
          : data.total.toLocaleString() +
            " " +
            (data.total === 1 ? "result" : "results")}
      </span>
    </div>
  );
  const createProject = modal === "project" || modal === "edit";
  return (
    <div className="shell" data-theme={theme}>
      <aside className={"sidebar " + (menu ? "open" : "")}>
        <Link className="wordmark" href="/overview">
          <BrandMark />
          CloudOps
        </Link>
        <span className="nav-label">Workspace</span>
        <nav>
          {nav.map(([key, label]) => (
            <Link
              aria-current={page === key ? "page" : undefined}
              className={page === key ? "selected" : ""}
              key={key}
              href={"/" + key}
              onClick={() => setMenu(false)}
            >
              <NavIcon name={key} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="account">
          <span className="avatar">
            {data.user.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <strong>{data.user.name}</strong>
            <small>Personal workspace</small>
          </div>
          <button
            className="icon-button"
            aria-label="Sign out"
            title="Sign out"
            onClick={async () => {
              try {
                await call("/logout", "POST");
                setData(null);
                router.replace("/login");
              } catch (e) {
                fail(e);
              }
            }}
          >
            <NavIcon name="logout" />
          </button>
        </div>
      </aside>
      {menu && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <main className="main">
        <header className="topbar">
          <button
            aria-label="Open navigation"
            className="mobile icon-button"
            onClick={() => setMenu(true)}
          >
            <NavIcon name="menu" />
          </button>
          <span>Workspace</span>
          <i>/</i>
          <strong>{nav.find(([s]) => s === page)?.[1] || "Overview"}</strong>
          <span className="top-user">{data.user.email}</span>
        </header>
        <div className="content">
          <div className="page-head">
            <div>
              <h1>{title}</h1>
            </div>
            {!id && (page === "overview" || page === "projects") && (
              <button onClick={() => setModal("project")}>
                <NavIcon name="plus" />
                New project
              </button>
            )}
            {((page === "deployments" && !id) ||
              (page === "projects" && project)) && (
              <button onClick={() => setModal("deployment")} disabled={busy}>
                <NavIcon name="plus" />
                New deployment
              </button>
            )}
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
              <button aria-label="Dismiss error" onClick={() => setError("")}>
                ×
              </button>
            </div>
          )}
          {page === "overview" && data.dashboard && (
            <Overview data={data.dashboard} deployments={data.deployments} />
          )}
          {page === "projects" && !id && (
            <>
              {tools}
              <div className="project-grid">
                {data.projects.map((p) => (
                  <Link
                    className="panel project-card"
                    key={p.id}
                    href={"/projects/" + p.id}
                  >
                    <span className="project-icon">
                      <NavIcon name="projects" />
                    </span>
                    <h2>{p.name}</h2>
                    <p>{p.description || "No description"}</p>
                    <small>
                      {p._count?.deployments ?? 0} deployments ·{" "}
                      {date(p.createdAt)}
                    </small>
                  </Link>
                ))}
              </div>
              {!data.projects.length && (
                <div className="panel empty">
                  {search
                    ? "No matching projects."
                    : "Create your first project to start tracking deployments."}
                </div>
              )}
            </>
          )}
          {page === "projects" && project && (
            <>
              <section className="panel">
                <h2>Project details</h2>
                <p>{project.description || "No description added."}</p>
                <div className="actions">
                  <button
                    className="secondary"
                    onClick={() => setModal("edit")}
                  >
                    Edit project
                  </button>
                  <button className="danger" onClick={() => setModal("delete")}>
                    Delete project
                  </button>
                </div>
              </section>
              <section className="panel">
                <h2>Deployment history</h2>
                {tools}
                <DeployTable
                  rows={rows}
                  empty={
                    filter || q
                      ? "No matching deployments."
                      : "No deployments yet."
                  }
                />
              </section>
            </>
          )}
          {page === "deployments" && !id && (
            <>
              {tools}
              <section className="panel">
                <DeployTable
                  rows={rows}
                  empty="No deployments match this view."
                />
              </section>
            </>
          )}
          {id &&
            deployment &&
            ["deployments", "analysis", "predictions", "logs"].includes(
              page,
            ) && (
              <DeploymentView
                key={id}
                row={deployment}
                run={run}
                busy={busy || loading}
              />
            )}
          {!id && ["logs", "analysis", "predictions"].includes(page) && (
            <>
              {tools}
              <section className="panel">
                {(() => {
                  const relevant = rows.filter((d) =>
                    page === "logs"
                      ? d.logFile
                      : page === "analysis"
                        ? d.logFile?.analysis
                        : d.logFile?.analysis?.prediction,
                  );
                  return relevant.length ? (
                    relevant.map((d) => (
                      <Link
                        className="record"
                        key={d.id}
                        href={"/" + page + "/" + d.id}
                      >
                        <span>
                          <strong>{d.logFile?.originalName}</strong>
                          <small>
                            {d.project.name} · {d.environment}
                          </small>
                        </span>
                        {page === "analysis" ? (
                          <Badge value={d.logFile!.analysis!.status} />
                        ) : page === "predictions" ? (
                          <span>
                            {percent(
                              d.logFile!.analysis!.prediction!.riskScore,
                            )}{" "}
                            risk
                          </span>
                        ) : (
                          <span>
                            {d.logFile!.fileSize.toLocaleString()} bytes
                          </span>
                        )}
                      </Link>
                    ))
                  ) : (
                    <div className="empty">
                      No {page === "analysis" ? "analyses" : page} match this
                      view. <Link href="/deployments">Open deployments</Link>
                    </div>
                  );
                })()}
              </section>
            </>
          )}
          {page === "reports" && tools}
          {page === "reports" && (
            <section className="panel">
              {data.reports.length ? (
                data.reports.map((r) => (
                  <div className="record" key={r.id}>
                    <span>
                      <strong>{r.title}</strong>
                      <small>{date(r.createdAt)}</small>
                    </span>
                    <a
                      href={"/api/gateway/reports/" + r.id + "/download"}
                      download
                    >
                      Download PDF
                    </a>
                  </div>
                ))
              ) : (
                <div className="empty">
                  {q
                    ? "No matching reports."
                    : "Generate a report from a deployment with a completed prediction."}{" "}
                  <Link href="/deployments">Open deployments</Link>
                </div>
              )}
            </section>
          )}
          {paged && (
            <Pagination
              page={current}
              limit={limit}
              total={data.total}
              onPage={(n) => {
                change({ page: String(n) }, true);
                window.scrollTo(0, 0);
              }}
              onSize={(n) => change({ limit: String(n), page: "" })}
            />
          )}
          {page === "chat" && <Chat run={run} busy={busy} />}
          {page === "settings" && (
            <section className="panel narrow">
              <h2>Profile</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run(async () => {
                    await call("/users/" + data.user.id, "PATCH", {
                      name: f.get("name"),
                    });
                  }, "Profile saved");
                }}
              >
                <label>
                  Display name
                  <input
                    name="name"
                    defaultValue={data.user.name}
                    maxLength={140}
                    required
                  />
                </label>
                <label>
                  Email address
                  <input readOnly value={data.user.email} />
                </label>
                <button disabled={busy}>Save profile</button>
              </form>
              <h3>Appearance</h3>
              <label>
                Theme
                <select
                  value={theme}
                  onChange={(e) => {
                    setTheme(e.target.value);
                    localStorage.setItem("cloudops-theme", e.target.value);
                  }}
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
            </section>
          )}
          {((id && !deployment && !project) ||
            !nav.some(([s]) => s === page)) && (
            <p className="empty">
              Resource unavailable.{" "}
              <Link href="/overview">Return to overview</Link>
            </p>
          )}
        </div>
      </main>
      <dialog
        ref={dialog}
        onCancel={() => setModal("")}
        onClose={() => setModal("")}
      >
        <div className="panel-title">
          <h2>
            {modal === "delete"
              ? "Delete project?"
              : modal === "edit"
                ? "Edit project"
                : createProject
                  ? "New project"
                  : "New deployment"}
          </h2>
          <button
            aria-label="Close dialog"
            className="icon-button"
            onClick={() => setModal("")}
          >
            ×
          </button>
        </div>
        {modal && (
          <form
            key={modal}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run(
                async () => {
                  if (modal === "delete") {
                    await call("/projects/" + id, "DELETE");
                    router.push("/projects");
                  } else if (createProject) {
                    const saved = await call<Project>(
                      "/projects" + (modal === "edit" ? "/" + id : ""),
                      modal === "edit" ? "PATCH" : "POST",
                      {
                        name: f.get("name"),
                        description: f.get("description"),
                      },
                    );
                    router.push("/projects/" + saved.id);
                  } else {
                    const d = await call<Deployment>("/deployments", "POST", {
                      projectId: f.get("projectId"),
                      environment: f.get("environment"),
                    });
                    router.push("/deployments/" + d.id);
                  }
                  setModal("");
                },
                modal === "delete" ? "Project deleted" : "Changes saved",
              );
            }}
          >
            {modal === "delete" ? (
              <p>
                Delete {project?.name} and its deployments, analyses and
                reports? This action is permanent.
              </p>
            ) : createProject ? (
              <>
                <label>
                  Project name
                  <input
                    name="name"
                    maxLength={140}
                    required
                    defaultValue={modal === "edit" ? project?.name : ""}
                    autoFocus
                  />
                </label>
                <label>
                  Description
                  <textarea
                    name="description"
                    maxLength={2400}
                    defaultValue={
                      modal === "edit" ? project?.description || "" : ""
                    }
                  />
                </label>
              </>
            ) : (
              <>
                <ProjectPicker project={project} />
                <label>
                  Environment
                  <input
                    name="environment"
                    required
                    placeholder="production"
                    maxLength={140}
                  />
                </label>
              </>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <div className="actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setModal("")}
              >
                Cancel
              </button>
              <button
                disabled={busy}
                className={modal === "delete" ? "danger" : ""}
              >
                {modal === "delete"
                  ? "Delete project"
                  : createProject
                    ? "Save project"
                    : "Create deployment"}
              </button>
            </div>
          </form>
        )}
      </dialog>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
