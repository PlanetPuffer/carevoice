import { expect, test } from "@playwright/test";
import { apiToken, authed, DR_A, DR_B, signIn } from "./support";

test("another doctor cannot open a doctor's patient, visit or report", async ({ page, request }) => {
  const tokenA = await apiToken(request, DR_A);
  const patients = await (await request.get("/api/patients", authed(tokenA))).json();
  const patient = patients.find((p: { name: string }) => p.name === "Lena Fischer");
  const detail = await (await request.get(`/api/patients/${patient.id}`, authed(tokenA))).json();
  const encounterId = detail.encounters[0].id;
  const encounter = await (await request.get(`/api/encounters/${encounterId}`, authed(tokenA))).json();
  const reportId = encounter.reports[0].id;
  expect(encounter.recordings.length).toBeGreaterThan(0);

  const urls = [`/patients/${patient.id}`, `/encounters/${encounterId}`, `/reports/${reportId}`];
  const apiPaths = [
    `/api/patients/${patient.id}`,
    `/api/encounters/${encounterId}`,
    `/api/reports/${reportId}`,
    `/api/recordings/${encounter.recordings[0].id}`,
    `/api/transcripts/${encounter.transcripts[0].id}`,
  ];

  const tokenB = await apiToken(request, DR_B);
  for (const path of apiPaths) {
    expect((await request.get(path, authed(tokenB))).status(), path).toBe(404);
  }

  await signIn(page, DR_B);
  for (const url of urls) {
    await page.goto(url);
    await expect(page.getByRole("heading", { name: "Nothing here" }), url).toBeVisible();
    await expect(page.getByText("Lena Fischer")).toHaveCount(0);
  }
});
