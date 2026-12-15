import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { DR_A, SAMPLE_AUDIO, signIn } from "./support";

test("a doctor takes a visit from recording to a signed, exported report", async ({ page }) => {
  const run = Date.now();
  const patientName = `Flow Patient ${run}`;

  await signIn(page, DR_A);

  await page.getByRole("link", { name: "Patients" }).first().click();
  await page.getByRole("button", { name: "Add patient" }).first().click();
  const patientDialog = page.getByRole("dialog", { name: "Add patient" });
  await patientDialog.getByLabel("Full name").fill(patientName);
  await patientDialog.getByLabel("Date of birth").fill("1980-04-12");
  await patientDialog.getByLabel("Sex").selectOption("FEMALE");
  await patientDialog.getByLabel("Health number").fill(`E2E-${run}`);
  await patientDialog.getByRole("button", { name: "Add patient" }).click();
  await expect(patientDialog).toBeHidden();

  await page.getByRole("link", { name: patientName }).click();
  await expect(page.getByRole("heading", { name: patientName })).toBeVisible();

  await page.locator("header").getByRole("button", { name: "New visit" }).click();
  const visitDialog = page.getByRole("dialog", { name: "New visit" });
  await visitDialog.getByLabel("Reason for visit").fill("Routine check-up");
  await visitDialog.getByRole("button", { name: "Start visit" }).click();
  await expect(page.getByRole("heading", { name: "Routine check-up" })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles(SAMPLE_AUDIO);
  await expect(page.getByText("Transcribed")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Swap speakers" })).toBeVisible();

  await page.getByRole("radiogroup", { name: "Template" }).getByText("General note", { exact: true }).click();
  await page.getByRole("button", { name: "Generate report" }).click();
  await expect(page.getByRole("heading", { name: "General note", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Edit Chief complaint" }).click();
  await page.getByRole("textbox", { name: "Chief complaint" }).fill("Annual check-up, no new concerns.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Annual check-up, no new concerns.")).toBeVisible();
  await expect(page.getByText("Edited", { exact: true })).toBeVisible();

  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/fields/history/regenerate") && r.ok()),
    page.getByRole("button", { name: "Regenerate History" }).click(),
  ]);

  await page.getByRole("button", { name: "Sign report" }).click();
  const signDialog = page.getByRole("dialog", { name: "Sign this report?" });
  await signDialog.getByLabel("I have reviewed this report").check();
  await signDialog.getByRole("button", { name: "Sign report" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Signed by/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Edit / })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Regenerate/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "PDF document" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const path = await download.path();
  const bytes = readFileSync(path);
  expect(bytes.length).toBeGreaterThan(0);
  expect(bytes.subarray(0, 4).toString()).toBe("%PDF");

  await page.getByRole("link", { name: `Visit with ${patientName}` }).click();
  await expect(page.getByRole("heading", { name: "Routine check-up" })).toBeVisible();
  await expect(page.getByRole("list", { name: /transcript/i })).toBeVisible();
  await expect(page.getByRole("button", { name: "Swap speakers" })).toHaveCount(0);
});
