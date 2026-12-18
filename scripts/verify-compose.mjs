import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import net from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const project = "cloudops-check-" + randomUUID().slice(0, 8);
const temporary = await mkdtemp(join(tmpdir(), "cloudops-compose-"));
async function port() {
  const s = net.createServer();
  await new Promise((ok, fail) =>
    s.once("error", fail).listen(0, "127.0.0.1", ok),
  );
  const value = s.address().port;
  await new Promise((ok) => s.close(ok));
  return String(value);
}
const web = await port();
const env = {
  ...process.env,
  POSTGRES_PASSWORD: randomBytes(24).toString("hex"),
  JWT_SECRET: randomBytes(32).toString("hex"),
  AI_INTERNAL_TOKEN: randomBytes(32).toString("hex"),
  WEB_PORT: web,
  API_PORT: await port(),
  PUBLIC_ORIGIN: "http://127.0.0.1:" + web,
  AI_MODE: "demo",
  STORAGE_PROVIDER: "local",
  R2_ACCOUNT_ID: "",
  R2_BUCKET: "",
  R2_ACCESS_KEY_ID: "",
  R2_SECRET_ACCESS_KEY: "",
  EMBEDDING_MODE: "lexical",
  QDRANT_URL: "",
  QDRANT_API_KEY: "",
  OPENROUTER_API_KEY: "",
  OPENROUTER_MODEL: "",
  PLAYWRIGHT_BASE_URL: "http://127.0.0.1:" + web,
};
function run(bin, args, cwd = root) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, {
      cwd,
      env,
      stdio: "inherit",
      windowsHide: true,
    });
    p.once("error", fail);
    p.once("exit", (code) =>
      code === 0 ? ok() : fail(Error(bin + " exited " + code)),
    );
  });
}
const compose = (...args) =>
  run("docker", [
    "compose",
    "--env-file",
    join(temporary, "empty.env"),
    "-p",
    project,
    ...args,
  ]);
try {
  const { writeFile } = await import("node:fs/promises");
  await writeFile(join(temporary, "empty.env"), "");
  await compose("up", "--build", "--detach", "--wait", "--wait-timeout", "180");
  await run(
    process.execPath,
    ["node_modules/@playwright/test/cli.js", "test"],
    join(root, "frontend"),
  );
} finally {
  try {
    await compose("down", "--volumes", "--remove-orphans", "--rmi", "local");
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
