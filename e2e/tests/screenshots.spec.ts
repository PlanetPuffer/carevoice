import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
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

async function settle(page: Page) {
  await page.getByRole("status", { name: /^Loading/ }).waitFor({ state: "detached" }).catch(() => {});
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
}

async function shoot(page: Page, name: string) {
  await settle(page);
  await page.screenshot({ path: `${OUT}${name}.png` });
}

test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

test("login", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Use Dr\. Avery Chen/ }).click();
  await shoot(page, "login");
});

test("dashboard", async ({ page }) => {
  await signIn(page, DR_A);
  await shoot(page, "dashboard");
});

test("patient profile", async ({ page, request }) => {
  const { patientId } = await findVisit(request, "Maria Santos", "Cough");
  await signIn(page, DR_A);
  await page.goto(`/patients/${patientId}`);
  await expect(page.getByRole("heading", { name: "Maria Santos" })).toBeVisible();
  await shoot(page, "patient-profile");
});

test("recording and transcript", async ({ page, request }) => {
  const { encounterId } = await findVisit(request, "Maria Santos", "Cough");
  await signIn(page, DR_A);
  await page.goto(`/encounters/${encounterId}`);
  await expect(page.getByRole("heading", { name: /Cough and wheezing/ })).toBeVisible();
  await expect(page.getByRole("list", { name: /transcript/i })).toBeVisible();
  await shoot(page, "recording");
});

test("report editor with a citation selected", async ({ page, request }) => {
  const { reportId } = await findVisit(request, "Maria Santos", "Cough");
  await signIn(page, DR_A);
  await page.goto(`/reports/${reportId}`);
  await expect(page.getByRole("heading", { name: "SOAP", level: 1 })).toBeVisible();
  await page.getByRole("article", { name: "Objective" }).getByRole("button", { name: /^Source 1 of/ }).click();
  await expect(page.getByRole("button", { name: /^Doctor 1:54/ })).toBeInViewport();
  await shoot(page, "report-editor");
});

test("template upload", async ({ page }) => {
  await signIn(page, DR_A);
  await page.getByRole("link", { name: "Templates" }).click();
  await page.getByRole("button", { name: "Upload template" }).first().click();
  await page.getByTestId("template-file").setInputFiles(TEMPLATE_FIXTURE);
  await expect(page.getByText(/fields? found in/)).toBeVisible();
  await shoot(page, "templates-upload");
});

test("exported pdf", async ({ page, request }, testInfo) => {
  const { reportId } = await findVisit(request, "Lena Fischer", "Physiotherapy");
  await signIn(page, DR_A);
  await page.goto(`/reports/${reportId}`);
  await page.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "PDF document" }).click(),
  ]);
  const pdf = testInfo.outputPath("report.pdf");
  await download.saveAs(pdf);

  const png = `${OUT}export-pdf.png`;
  try {
    const base = testInfo.outputPath("page");
    execFileSync("pdftoppm", ["-png", "-r", "110", "-f", "1", "-l", "1", "-singlefile", pdf, base]);
    execFileSync("mv", [`${base}.png`, png]);
  } catch {
    // macOS fallback when poppler is not installed
    execFileSync("sips", ["-s", "format", "png", "--resampleHeightWidthMax", "1200", pdf, "--out", png]);
  }
  rmSync(pdf);
});
