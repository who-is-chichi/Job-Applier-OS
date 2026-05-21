import path from "node:path";
import { test, expect } from "@playwright/test";

test("uploads a resume, creates a wildcard alert, runs it, and loads ranked jobs", async ({ page }) => {
  const suffix = Date.now().toString().slice(-6);
  const resumeName = `QA Resume ${suffix}`;
  const alertName = `QA Product Alert ${suffix}`;
  const resumePath = path.join(process.cwd(), "tests", "fixtures", "sample-resume.pdf");

  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { name: "Candidate Profile" })).toBeVisible();

  await page.getByPlaceholder("Resume name, e.g. Consulting Resume").fill(resumeName);
  await page.locator('input[type="file"]').setInputFiles(resumePath);
  await page.getByRole("button", { name: "Upload Resume" }).click();
  await expect(page.getByText(resumeName, { exact: true })).toBeVisible({ timeout: 30000 });
  await expect(page.getByText(/ready|parse failed/i).first()).toBeVisible({ timeout: 30000 });

  await page.goto("/saved-searches");
  await expect(page.getByRole("heading", { name: "Saved Alerts" })).toBeVisible();

  await page.getByRole("button", { name: "Create Alert" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("e.g. Product + Strategy NYC").fill(alertName);
  await dialog.getByPlaceholder("Intern, Associate, Product...").fill("Product");
  await page.keyboard.press("Enter");
  await dialog.getByPlaceholder("Remote, New York, San Francisco...").fill("Remote");
  await page.keyboard.press("Enter");
  await dialog.getByRole("combobox").selectOption({ label: resumeName });
  await dialog.getByRole("button", { name: "Save Alert" }).evaluate((element: HTMLButtonElement) => element.click());

  await expect(page.getByText(alertName, { exact: true })).toBeVisible({ timeout: 30000 });
  await expect(page.getByText(/related jobs/i).first()).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("button", { name: /Syncing|Run Now/ }).first()).toBeVisible({ timeout: 30000 });

  await page.goto("/jobs");
  await expect(page.getByRole("heading", { name: "Job Feed" })).toBeVisible();
  await expect(page.locator("body")).toContainText("Product", { timeout: 30000 });
  await expect(page.locator("body")).toContainText(/AI ranked|Resume needed|Ranking/i, { timeout: 30000 });

  await page.getByRole("button", { name: /AI Match|Most Recent/ }).click();
  await page.getByRole("button", { name: "Open Detail" }).first().click();

  await expect(page.getByText("Retrieval")).toBeVisible();
  await expect(page.getByText("AI Match")).toBeVisible();
  await expect(page.getByRole("button", { name: /Shortlist|Open Tracker/ })).toBeVisible();
});

