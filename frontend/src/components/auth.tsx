"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandMark } from "./visuals";
import { call } from "@/lib/api";
export function Auth({ register }: { register: boolean }) {
  const router = useRouter();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="auth-layout">
      <section className="auth-panel">
        <div className="wordmark">
          <BrandMark /> CloudOps
        </div>
        <div className="auth-copy">
          <div className="eyebrow">Deployment workspace</div>
          <h1>{register ? "Create your account" : "Welcome back"}</h1>
          <p>
            {register
              ? "Set up your workspace to track projects and review deployments."
              : "Sign in to review deployments, logs and incident reports."}
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              setBusy(true);
              setError("");
              try {
                const email = String(data.get("email")),
                  password = String(data.get("password"));
                if (register)
                  await call("/users", "POST", {
                    email,
                    password,
                    name: data.get("name"),
                  });
                await call("/auth/login", "POST", { email, password });
                router.replace("/overview");
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {register && (
              <label>
                Name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={140}
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                minLength={6}
                maxLength={72}
                required
                autoComplete={register ? "new-password" : "current-password"}
              />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button disabled={busy}>
              {busy ? "Working…" : register ? "Create account" : "Sign in"}
            </button>
          </form>
          <p className="footnote">
            {register ? "Already have an account?" : "New to CloudOps?"}{" "}
            <Link href={register ? "/login" : "/register"}>
              {register ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
      </section>
      <aside className="auth-art" aria-hidden="true">
        <div className="grid-art">
          <div className="orbit outer" />
          <div className="orbit inner" />
          <div className="core">
            <BrandMark size={84} />
          </div>
          <span className="sat one" />
          <span className="sat two" />
          <span className="sat three" />
        </div>
        <div className="art-caption">
          CloudOps <span>/ Deployment intelligence</span>
        </div>
      </aside>
    </main>
  );
}
