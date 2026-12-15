import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";

export const PASSWORD = "carevoice-demo";
export const DR_A = "dr.a@carevoice.dev";
export const DR_B = "dr.b@carevoice.dev";

export const SAMPLE_AUDIO = fileURLToPath(
  new URL("../../apps/api/src/main/resources/demo/audio/respiratory.mp3", import.meta.url),
);

export async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

export async function apiToken(request: APIRequestContext, email: string) {
  const response = await request.post("/api/auth/login", { data: { email, password: PASSWORD } });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).token as string;
}

export function authed(token: string) {
  return { headers: { Authorization: `Bearer ${token}` } };
}
