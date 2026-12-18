import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

test("registration to deployment report, documentation and sign out", async ({
  page,
}) => {
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Release operator");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Release workspace");
  await page.getByLabel("Description").fill("Portfolio smoke test");
  await page.getByRole("button", { name: "Save project" }).click();
  await expect(
    page.getByRole("heading", { name: "Release workspace" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New deployment" }).click();
  await page.getByLabel("Environment", { exact: true }).fill("staging");
  await page.getByRole("button", { name: "Create deployment" }).click();
  await expect(
    page.getByRole("heading", { name: "Deployment review" }),
  ).toBeVisible();
  await page.getByLabel("Update deployment status").selectOption("FAILED");
  await page.getByLabel("Choose a log").setInputFiles({
    name: "release.log",
    mimeType: "text/plain",
    buffer: Buffer.from("ERROR database connection refused\nWARN retry"),
  });
  await page.getByRole("button", { name: "Upload log" }).click();
  await page.getByRole("button", { name: "View log" }).click();
  await expect(page.locator("pre")).toContainText("database connection refused");
  const original = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download log" }).click();
  const originalPath = await (await original).path();
  expect(await readFile(originalPath!, "utf8")).toBe(
    "ERROR database connection refused\nWARN retry",
  );
  await page.getByRole("button", { name: "Analyze log" }).click();
  await expect(
    page.getByText("Detected 1 error line and 1 warning line."),
  ).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: "Generate prediction" }).click();
  await expect(
    page.getByText("synthetic-logistic-v1 · Synthetic training data"),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Generate report" }).click();
  const download = await downloadPromise;
  await download.saveAs("../.runtime/verified-report.pdf");
  const bytes = await readFile((await download.path())!);
  expect(bytes.toString("ascii", 0, 5)).toBe("%PDF-");
  await page.getByRole("link", { name: "AI chat", exact: true }).click();
  await page.getByLabel("Document title").fill("Release escalation");
  await page
    .getByLabel("Document text")
    .fill("Orchid release escalation requires the amethyst checklist.");
  await page.getByRole("button", { name: "Index document" }).click();
  await expect(page.getByRole("status")).toHaveText("Document indexed");
  await page
    .getByLabel("Question", { exact: true })
    .fill("Orchid amethyst checklist");
  await page.getByRole("button", { name: "Search documents" }).click();
  await expect(page.getByText("Release escalation · chunk 1")).toBeVisible();
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Release workspace", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "../.runtime/dashboard-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "../.runtime/dashboard-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Latest failures" })).toBeVisible();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  await expect(page.getByRole("link", { name: "Download PDF" })).toBeVisible();
});
