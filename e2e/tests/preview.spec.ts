import { expect, test, type Page } from "@playwright/test";

const BANNER = "Preview: runs in your browser on sample data. Changes reset when you close the tab.";

async function signInAs(page: Page, doctor: string) {
  await page.goto("login");
  await expect(page.getByRole("complementary", { name: "Preview" })).toContainText(BANNER);
  await page.getByRole("button", { name: new RegExp(`^Use ${doctor}`) }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

test("a visitor clicks through a visit, its transcript and its note on sample data", async ({ page }) => {
  await signInAs(page, "Dr. Avery Chen");
  await expect(page.getByRole("link", { name: /Maria Santos/ }).first()).toBeVisible();

  await page.getByRole("link", { name: "Patients" }).first().click();
  await expect(page.getByRole("heading", { name: "Patients", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: /Maria Santos/ }).click();
  await expect(page.getByRole("heading", { name: "Maria Santos" })).toBeVisible();

  await page.getByRole("tab", { name: "Search transcripts" }).click();
  await page.getByRole("tabpanel").getByLabel("Search transcripts").fill("wheez");
  await expect(page.getByRole("list", { name: "Matches" }).getByRole("listitem").first()).toBeVisible();

  await page.getByRole("tab", { name: /Timeline/ }).click();
  await page.getByRole("link", { name: /Cough and wheezing for two weeks/ }).click();
  await expect(page.getByRole("heading", { name: "Cough and wheezing for two weeks" })).toBeVisible();
  const transcript = page.getByRole("list", { name: /transcript/i });
  await expect(transcript.getByText("Doctor", { exact: true }).first()).toBeVisible();
  await expect(transcript.getByText("Patient", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Find in transcript").fill("inhaler");
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();

  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByRole("status").filter({ hasText: "This preview runs on sample visits" })).toBeVisible();

  await page.getByRole("link", { name: /SOAP/ }).click();
  await expect(page.getByRole("heading", { name: "SOAP", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /^Source 1 of/ }).first().click();
  await expect(page.locator("[data-utterance].ring-accent").first()).toBeVisible();

  await page.getByRole("button", { name: "Edit Subjective" }).click();
  await page.getByRole("textbox", { name: "Subjective" }).fill("Two weeks of cough and wheeze, worse at night.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Two weeks of cough and wheeze, worse at night.")).toBeVisible();

  const exportButton = page.getByRole("button", { name: "Export" });
  await expect(exportButton).toHaveAttribute("aria-disabled", "true");
  await expect(exportButton).toHaveAttribute("title", "Available in the full app");

  await page.getByRole("button", { name: "Sign report" }).click();
  const signDialog = page.getByRole("dialog", { name: "Sign this report?" });
  await signDialog.getByLabel("I have reviewed this report").check();
  await signDialog.getByRole("button", { name: "Sign report" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Signed by Dr. Avery Chen/ })).toBeVisible();

  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByText("Edited Subjective")).toBeVisible();
  await expect(page.getByText("Signed the report")).toBeVisible();
  await page.keyboard.press("Escape");

  // A deep link reloads from 404.html and keeps the tab's changes.
  await page.reload();
  await expect(page.getByRole("heading", { name: "SOAP", level: 1 })).toBeVisible();
  await expect(page.getByText("Two weeks of cough and wheeze, worse at night.")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /Signed by/ })).toBeVisible();

  await page.getByRole("link", { name: "Templates" }).first().click();
  const upload = page.getByRole("button", { name: "Upload template" }).first();
  await expect(upload).toHaveAttribute("aria-disabled", "true");
  await upload.click({ force: true });
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a sample visit becomes a transcript and an after-visit summary, and Reset puts the sample data back", async ({
  page,
}) => {
  await signInAs(page, "Dr. Avery Chen");
  await page.getByRole("link", { name: "Patients" }).first().click();
  await page.getByRole("link", { name: /Tom Okafor/ }).click();

  await page.locator("header").getByRole("button", { name: "New visit" }).click();
  const visitDialog = page.getByRole("dialog", { name: "New visit" });
  await visitDialog.getByLabel("Reason for visit").fill("Tiredness check");
  await visitDialog.getByRole("button", { name: "Start visit" }).click();
  await expect(page.getByRole("heading", { name: "Tiredness check" })).toBeVisible();

  await page.getByRole("button", { name: /Tiredness, sleep and blood pressure/ }).click();
  await expect(page.getByRole("list", { name: /transcript/i })).toBeVisible({ timeout: 15_000 });

  await page.getByRole("radiogroup", { name: "Template" }).getByText("Patient after-visit summary", { exact: true }).click();
  await page.getByRole("button", { name: "Generate report" }).click();
  await expect(page.getByRole("heading", { name: "Patient after-visit summary", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("link", { name: "Patients" }).first().click();
  await page.getByRole("link", { name: /Tom Okafor/ }).click();
  await expect(page.getByRole("link", { name: /Blood pressure follow-up/ })).toBeVisible();
  await expect(page.getByText("Tiredness check")).toHaveCount(0);
});

test("one doctor cannot open another doctor's patient", async ({ page }) => {
  await signInAs(page, "Dr. Bilal Rahman");
  await page.goto("patients/1");
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  await expect(page.getByText("Maria Santos")).toHaveCount(0);
});
