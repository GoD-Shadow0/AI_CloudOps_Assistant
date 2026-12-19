import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("history pagination, search and mobile navigation", async ({
  page,
  baseURL,
}) => {
  test.skip(
    !baseURL || !["127.0.0.1", "localhost"].includes(new URL(baseURL).hostname),
    "Use only the disposable local stack",
  );
  const api = page.request;
  const credentials = {
    email: randomUUID() + "@example.test",
    password: randomUUID(),
  };
  const post = async (path: string, data: object) => {
    const res = await api.post("/api/gateway/" + path, { data });
    expect(res.ok()).toBeTruthy();
    return res.json();
  };
  await post("users", { ...credentials, name: "Release operator" });
  await post("auth/login", credentials);
  const project = await post("projects", { name: "Release history" });
  for (let i = 1; i <= 12; i++)
    await post("deployments", {
      projectId: project.id,
      environment: "stage-" + i,
    });
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/gateway/")) requests.push(r.url());
  });
  await page.goto("/deployments");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(10);
  expect(requests).toHaveLength(1);
  await expect(page.getByText("1–10 of 12")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByText("stage-1", { exact: true })).toBeVisible();
  await page.reload();
  await expect(rows).toHaveCount(2);
  await page.getByLabel("Search workspace list").fill("stage-12");
  await expect(rows).toHaveCount(1);
  await expect(page.getByText("stage-12")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(rows).toHaveCount(10);
  await page.getByLabel("Rows per page").selectOption("20");
  await expect(rows).toHaveCount(12);
  await page.getByLabel("Filter status").selectOption("FAILED");
  await expect(page.getByText("No deployments match this view.")).toBeVisible();
  await page.goto("/projects/" + project.id);
  await expect(rows).toHaveCount(10);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Last page" }).click();
  await expect(rows).toHaveCount(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "../.runtime/history-mobile.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.screenshot({
    path: "../.runtime/history-desktop.png",
    fullPage: true,
  });
});
