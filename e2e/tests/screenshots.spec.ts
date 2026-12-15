import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { apiToken, authed, DR_A, signIn } from "./support";

const OUT = fileURLToPath(new URL("../../docs/screenshots/", import.meta.url));
const TEMPLATE_FIXTURE = fileURLToPath(new URL("../fixtures/physio-intake.txt", import.meta.url));

type Visit = { patientId: number; encounterId: number; reportId: number };

async function findVisit(request: APIRequestContext, patientName: string, reason: string): Promise<Visit> {
  const token = await apiToken(request, DR_A);
  const patients = await (await request.get("/api/patients", authed(token))).json();
  const patient = patients.find((p: { name: string }) => p.name === patientName);
  const detail = await (await request.get(`/api/patients/${patient.id}`, authed(token))).json();
  const summary = detail.encounters.find((e: { reason: string }) => e.reason.startsWith(reason));
  const encounter = await (await request.get(`/api/encounters/${summary.id}`, authed(token))).json();
  return { patientId: patient.id, encounterId: encounter.id, reportId: encounter.reports[0]?.id };
}

async function shoot(page: Page, name: string, ready: Locator) {
  await expect(ready).toBeVisible();
  await expect(page.getByRole("status", { name: /^Loading/ })).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${OUT}${name}.png`, animations: "disabled" });
}

test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

test("login", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Use Dr\. Avery Chen/ }).click();
  await shoot(page, "login", page.getByRole("button", { name: /Use Dr\. Avery Chen/ }));
});

test("dashboard", async ({ page }) => {
  await signIn(page, DR_A);
  await shoot(page, "dashboard", page.getByRole("heading", { name: "Drafts awaiting sign-off" }));
});

test("patient profile", async ({ page, request }) => {
  const { patientId } = await findVisit(request, "Maria Santos", "Cough");
  await signIn(page, DR_A);
  await page.goto(`/patients/${patientId}`);
  await expect(page.getByRole("heading", { name: "Maria Santos" })).toBeVisible();
  await shoot(page, "patient-profile", page.getByRole("heading", { name: "Details" }));
});

test("recording and transcript", async ({ page, request }) => {
  const { encounterId } = await findVisit(request, "Maria Santos", "Cough");
  await signIn(page, DR_A);
  await page.goto(`/encounters/${encounterId}`);
  await expect(page.getByRole("heading", { name: /Cough and wheezing/ })).toBeVisible();
  await expect(page.getByRole("list", { name: /transcript/i })).toBeVisible();
  await shoot(page, "recording", page.getByRole("button", { name: /^Doctor 0:00/ }));
});

test("report editor with a citation selected", async ({ page, request }) => {
  const { reportId } = await findVisit(request, "Maria Santos", "Cough");
  await signIn(page, DR_A);
  await page.goto(`/reports/${reportId}`);
  await expect(page.getByRole("heading", { name: "SOAP", level: 1 })).toBeVisible();
  await page.getByRole("article", { name: "Objective" }).getByRole("button", { name: /^Source 1 of/ }).click();
  await expect(page.getByRole("button", { name: /^Doctor 1:54/ })).toBeInViewport();
  await shoot(page, "report-editor", page.getByRole("button", { name: /^Doctor 1:54/ }));
});

test("template upload", async ({ page }) => {
  await signIn(page, DR_A);
  await page.getByRole("link", { name: "Templates" }).click();
  await page.getByRole("button", { name: "Upload template" }).first().click();
  await page.getByTestId("template-file").setInputFiles(TEMPLATE_FIXTURE);
  await expect(page.getByText(/fields? found in/)).toBeVisible();
  await shoot(page, "templates-upload", page.getByRole("heading", { name: "Upload a template" }));
});

test("exported pdf", async ({ page, request }, testInfo) => {
  const { reportId } = await findVisit(request, "Lena Fischer", "Tiredness, sleep");
  await signIn(page, DR_A);
  await page.goto(`/reports/${reportId}`);
  await page.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "PDF document" }).click(),
  ]);
  const pdf = testInfo.outputPath("report.pdf");
  await download.saveAs(pdf);

  // Both renderers produce a 900px-wide page so the image does not depend on which tool is installed.
  const png = `${OUT}export-pdf.png`;
  try {
    const base = testInfo.outputPath("page");
    execFileSync("pdftoppm", ["-png", "-f", "1", "-l", "1", "-scale-to-x", "900", "-scale-to-y", "-1", "-singlefile", pdf, base]);
    execFileSync("mv", [`${base}.png`, png]);
  } catch {
    execFileSync("sips", ["-s", "format", "png", "--resampleWidth", "900", pdf, "--out", png]);
  }
  rmSync(pdf);
});
