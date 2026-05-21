import { expect, test } from "@playwright/test";

async function clearSavedSearches(request: import("@playwright/test").APIRequestContext) {
  const response = await request.get("/api/saved-searches");
  const searches = (await response.json()) as Array<{ id: string }>;
  for (const search of searches) {
    await request.delete(`/api/saved-searches/${search.id}`);
  }
}

async function createAlert(request: import("@playwright/test").APIRequestContext, title: string, keyword: string) {
  const response = await request.post("/api/saved-searches", {
    data: {
      title,
      keywords: [keyword],
      locations: ["Remote"],
      workplaceTypes: ["remote", "hybrid"],
      salaryRange: { min: 40000, max: 180000 },
      industries: [],
      excludedCompanies: [],
      sources: ["greenhouse", "ashby", "smartrecruiters", "workable"],
      enabled: true,
      resumeId: null,
    },
  });
  expect(response.ok()).toBeTruthy();
  return await response.json() as { id: string };
}

async function runAlert(request: import("@playwright/test").APIRequestContext, id: string) {
  const response = await request.post(`/api/saved-searches/${id}/run?trigger=manual`);
  expect(response.ok()).toBeTruthy();
}

async function waitForAlertRun(request: import("@playwright/test").APIRequestContext, id: string) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const response = await request.get("/api/saved-searches");
    const searches = (await response.json()) as Array<{
      id: string;
      latestRunStatus: string | null;
      relatedJobsCount: number;
    }>;
    const search = searches.find((item) => item.id === id);
    if (search && search.latestRunStatus !== "pending" && search.latestRunStatus !== "running" && search.relatedJobsCount > 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(`Alert ${id} did not finish in time.`);
}

test("deleted alerts do not reappear on saved searches or in the job feed after navigation", async ({ page, request }) => {
  const productAlert = `QA Product ${Date.now()}`;
  const internAlert = `QA Intern ${Date.now()}`;

  await clearSavedSearches(request);

  const product = await createAlert(request, productAlert, "Product");
  await runAlert(request, product.id);
  await waitForAlertRun(request, product.id);

  const intern = await createAlert(request, internAlert, "Intern");
  await runAlert(request, intern.id);
  await waitForAlertRun(request, intern.id);

  await page.goto("/saved-searches");
  await expect(page.getByText(productAlert, { exact: true })).toBeVisible();
  await expect(page.getByText(internAlert, { exact: true })).toBeVisible();

  const productCard = page
    .getByText(productAlert, { exact: true })
    .locator("xpath=ancestor::*[contains(@class,'shadow-sm')][1]");

  await productCard.getByRole("button", { name: "Delete" }).click();

  await expect(page.getByText(productAlert, { exact: true })).toHaveCount(0);
  await expect(page.getByText(internAlert, { exact: true })).toBeVisible();

  await page.goto("/jobs");
  await expect(page.getByRole("heading", { name: "Job Feed" })).toBeVisible();
  await expect(page.locator("body")).toContainText(internAlert);
  await expect(page.locator("body")).not.toContainText(productAlert);
  await expect(page.locator("body")).not.toContainText("Product Manager");

  await page.goto("/saved-searches");
  await expect(page.getByText(productAlert, { exact: true })).toHaveCount(0);
  await expect(page.getByText(internAlert, { exact: true })).toBeVisible();

  const internCard = page.locator("div").filter({
    has: page.getByText(internAlert, { exact: true }),
  }).filter({
    has: page.getByRole("button", { name: /Run Now|Syncing.../ }),
  }).first();

  await internCard.getByRole("button", { name: /Run Now|Syncing.../ }).click();
  await expect(internCard.getByRole("button", { name: /Run Now|Syncing.../ })).toBeVisible({ timeout: 30000 });

  await page.goto("/jobs");
  await expect(page.locator("body")).toContainText(internAlert);
  await expect(page.locator("body")).not.toContainText(productAlert);
});
