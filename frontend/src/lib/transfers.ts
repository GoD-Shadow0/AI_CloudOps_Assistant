import { call } from "./api";
export async function transfer(id: string, body?: FormData) {
  const origin = process.env.NEXT_PUBLIC_TRANSFER_ORIGIN;
  const path = "/logs/deployment/" + id;
  const method = body ? "POST" : "GET";
  const url = path + (body ? "" : "/download");
  const headers = new Headers();
  if (origin) {
    const { token } = await call<{ token: string }>(
      path + "/transfer",
      "POST",
      { action: body ? "upload" : "download" },
    );
    headers.set("Authorization", "Bearer " + token);
  }
  const response = await fetch(
    origin ? new URL(url, origin) : "/api/gateway" + url,
    { method, headers, body, cache: "no-store" },
  );
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw Error(error.message || "Log transfer failed");
  }
  return response;
}
export async function saveLog(id: string, name: string) {
  const blob = await (await transfer(id)).blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
