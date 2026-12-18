import { NextRequest, NextResponse } from "next/server";
type Context = { params: Promise<{ segments: string[] }> };
const cookieName = "cloudops_session";
export const dynamic = "force-dynamic";
async function handle(req: NextRequest, context: Context) {
  const { segments } = await context.params;
  if (!segments.length || segments.some((s) => !/^[\w-]+$/.test(s)))
    return new Response(null, { status: 404 });
  const route = "/" + segments.join("/");
  const origin = req.headers.get("origin");
  if (
    req.method !== "GET" &&
    origin &&
    origin !== req.nextUrl.origin &&
    origin !== process.env.PUBLIC_ORIGIN
  )
    return new Response(null, { status: 403 });
  if (route === "/logout" && req.method === "POST") {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(cookieName);
    return res;
  }
  const publicRoute =
    (route === "/users" || route === "/auth/login") && req.method === "POST";
  const token = req.cookies.get(cookieName)?.value;
  if (!publicRoute && !token)
    return NextResponse.json(
      { message: "Sign in to continue" },
      { status: 401 },
    );
  const url = new URL(
    route,
    process.env.BACKEND_URL || "http://127.0.0.1:3001",
  );
  url.search = req.nextUrl.search;
  const headers = new Headers();
  if (token) headers.set("Authorization", "Bearer " + token);
  const contentType = req.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);
  try {
    const options: RequestInit & { duplex?: "half" } = {
      method: req.method,
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(50000),
    };
    if (req.method !== "GET" && req.body) {
      options.body = req.body;
      options.duplex = "half";
    }
    const upstream = await fetch(url, options);
    if (route === "/auth/login" && upstream.ok) {
      const json = await upstream.json();
      if (typeof json.access_token !== "string") throw Error("Invalid session");
      const res = NextResponse.json({ ok: true });
      res.cookies.set(cookieName, json.access_token, {
        httpOnly: true,
        secure:
          process.env.PUBLIC_ORIGIN?.startsWith("https:") ??
          process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 86400,
      });
      return res;
    }
    const out = new Headers({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    for (const name of ["Content-Type", "Content-Disposition"]) {
      const v = upstream.headers.get(name);
      if (v) out.set(name, v);
    }
    const response = new NextResponse(upstream.body, {
      status: upstream.status,
      headers: out,
    });
    if (upstream.status === 401 && !publicRoute)
      response.cookies.delete(cookieName);
    return response;
  } catch {
    return NextResponse.json(
      { message: "The backend is unavailable. Check the service connection." },
      { status: 503 },
    );
  }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
