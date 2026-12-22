import { expect, test as base, type Page } from "@playwright/test";

const BANNER = "Preview: runs in your browser on sample data. Changes reset when you close the tab.";
const SAMPLE_NOTE = "Sample note: the preview uses pre-written output. The full app generates it from the transcript.";

// Every test also checks that the preview never wrote to localStorage, across reloads included.
const test = base.extend<{ noLocalStorage: void }>({
  noLocalStorage: [
    async ({ page }, use) => {
      const writes: string[] = [];
      await page.exposeFunction("reportLocalStorageWrite", (key: string) => writes.push(key));
      await page.addInitScript(() => {
        const setItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key: string, value: string) {
          if (this === window.localStorage) {
            (window as unknown as { reportLocalStorageWrite: (key: string) => void }).reportLocalStorageWrite(key);
          }
          return setItem.call(this, key, value);
        };
      });
      await use();
      expect(writes, "localStorage writes").toEqual([]);
      expect(await page.evaluate(() => localStorage.length)).toBe(0);
    },
    { auto: true },
  ],
});

async function signInAs(page: Page, doctor: string) {
  await page.goto("login");
  await expect(page.getByRole("complementary", { name: "Preview" })).toContainText(BANNER);
  await page.getByRole("button", { name: new RegExp(`^Use ${doctor}`) }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

// The SOAP draft on the dashboard's "Drafts awaiting sign-off" list; recent visits show the reason instead.
const soapDraft = (page: Page) => page.getByRole("link", { name: /Maria Santos\s*SOAP/ });
const stat = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator("xpath=../..").locator("p.tabular");

test("a visitor clicks through a visit, its transcript and its note on sample data", async ({ page }) => {
  await signInAs(page, "Dr. Avery Chen");
  await expect(soapDraft(page)).toBeVisible();
  const signedThisWeek = Number(await stat(page, "Signed this week").textContent());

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
  await page.getByLabel("Find in transcript").fill("");

  const firstLine = transcript.locator("button[data-utterance]").first();
  await expect(firstLine).toContainText("Doctor");
  await page.getByRole("button", { name: "Swap speakers" }).click();
  await expect(firstLine).toContainText("Patient");
  await page.getByRole("button", { name: "Swap speakers" }).click();
  await expect(firstLine).toContainText("Doctor");
  await expect(page.getByText(SAMPLE_NOTE)).toBeVisible();

  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByRole("status").filter({ hasText: "This preview runs on sample visits" })).toBeVisible();

  await page.getByRole("link", { name: /SOAP/ }).click();
  await expect(page.getByRole("heading", { name: "SOAP", level: 1 })).toBeVisible();
  await expect(page.getByRole("note")).toHaveText(SAMPLE_NOTE);
  await page.getByRole("button", { name: /^Source 1 of/ }).first().click();
  await expect(page.locator("[data-utterance].ring-accent").first()).toBeVisible();

  await page.getByRole("button", { name: "Edit Subjective" }).click();
  await page.getByRole("textbox", { name: "Subjective" }).fill("Two weeks of cough and wheeze, worse at night.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Two weeks of cough and wheeze, worse at night.")).toBeVisible();

  const exportButton = page.getByRole("button", { name: "Export" });
  await expect(exportButton).toHaveAttribute("aria-disabled", "true");
  await expect(exportButton).toHaveAttribute("title", "Available in the full app");
  await expect(exportButton).toHaveAccessibleDescription("Available in the full app");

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

  // Signing moves the note off the drafts list and into this week's count.
  await page.getByRole("link", { name: "Dashboard" }).first().click();
  await expect(page.getByText("Drafts awaiting sign-off")).toBeVisible();
  await expect(soapDraft(page)).toHaveCount(0);
  await expect(stat(page, "Signed this week")).toHaveText(String(signedThisWeek + 1));

  await page.getByRole("link", { name: "Templates" }).first().click();
  const upload = page.getByRole("button", { name: "Upload template" }).first();
  await expect(upload).toHaveAttribute("aria-disabled", "true");
  await expect(upload).toHaveAccessibleDescription("Available in the full app");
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
  await expect(page.getByText("Add a sample visit first; the report is written from the transcript.")).toBeVisible();

  await page.getByRole("button", { name: /Tiredness, sleep and blood pressure/ }).click();
  await expect(page.getByRole("list", { name: /transcript/i })).toBeVisible({ timeout: 15_000 });

  await page.getByRole("radiogroup", { name: "Template" }).getByText("Patient after-visit summary", { exact: true }).click();
  await page.getByRole("button", { name: "Generate report" }).click();
  await expect(page.getByRole("heading", { name: "Patient after-visit summary", level: 1 })).toBeVisible();
  await expect(page.getByRole("note")).toHaveText(SAMPLE_NOTE);

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("link", { name: "Patients" }).first().click();
  await page.getByRole("link", { name: /Tom Okafor/ }).click();
  await expect(page.getByRole("link", { name: /Blood pressure follow-up/ })).toBeVisible();
  await expect(page.getByText("Tiredness check")).toHaveCount(0);
});

test("each demo doctor sees only their own patients", async ({ page }) => {
  await signInAs(page, "Dr. Avery Chen");
  await page.getByRole("button", { name: "Sign out" }).click();

  await signInAs(page, "Dr. Bilal Rahman");
  await page.getByRole("link", { name: "Patients" }).first().click();
  await expect(page.getByRole("heading", { name: "Patients", level: 1 })).toBeVisible();
  for (const name of ["Daniel Park", "Harriet Lowe", "Priya Nair"]) {
    await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
  }
  await expect(page.getByText("Maria Santos")).toHaveCount(0);

  await page.goto("patients/1");
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  await expect(page.getByText("Maria Santos")).toHaveCount(0);
});

test.describe("in a short window", () => {
  test.use({ viewport: { width: 1280, height: 420 } });
  // Jumps to a line are then instant, so no scroll is still running when a test moves the page.
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

  test("new pages open at the top, and Back and Forward return to where the reader was", async ({ page }) => {
    const scrollY = () => page.evaluate(() => Math.round(window.scrollY));
    const scrollToEnd = async () => {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const y = await scrollY();
      expect(y).toBeGreaterThan(0);
      return y;
    };
    // The sidebar is fixed, so using it does not move the page first.
    const openFromSidebar = async (name: string) => {
      await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();
      await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
    };

    await signInAs(page, "Dr. Avery Chen");
    await expect(soapDraft(page)).toBeVisible();
    const onDashboard = await scrollToEnd();

    await openFromSidebar("Templates");
    await expect.poll(scrollY).toBe(0);
    const onTemplates = await scrollToEnd();

    await page.goBack();
    await expect.poll(scrollY).toBe(onDashboard);
    await page.goForward();
    await expect.poll(scrollY).toBe(onTemplates);

    // A link to a transcript line still jumps to it.
    await openFromSidebar("Patients");
    await page.getByRole("link", { name: /Maria Santos/ }).click();
    await page.getByRole("tab", { name: "Search transcripts" }).click();
    const search = page.getByRole("tabpanel").getByLabel("Search transcripts");
    await page.evaluate(() => window.scrollTo(0, 100));
    await expect(search).toBeInViewport();
    const beforeTyping = await scrollY();
    expect(beforeTyping).toBeGreaterThan(0);
    await search.fill("wheez");
    const match = page.getByRole("list", { name: "Matches" }).getByRole("link").last();
    await expect(match).toBeVisible();
    // Typing only rewrites the query string, which must not move the page.
    expect(await scrollY()).toBe(beforeTyping);
    await match.click();
    const line = page.locator("[data-utterance].ring-accent");
    await expect(line).toBeInViewport();
    await expect(line).toBeFocused();

    // Coming back to it returns to where the reader was, not to the linked line again.
    await page.evaluate(() => window.scrollTo(0, 0));
    await openFromSidebar("Templates");
    await page.goBack();
    await expect(line).toBeAttached();
    await expect.poll(scrollY).toBe(0);
    // A jump to the line would come after the restore.
    await page.waitForTimeout(1000);
    expect(await scrollY()).toBe(0);
  });

  test("a linked transcript line is jumped to on opening and reloading, but not on Back", async ({ page }) => {
    const scrollY = () => page.evaluate(() => Math.round(window.scrollY));
    const line = page.locator("[data-utterance].ring-accent");
    const toTemplates = async () => {
      await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Templates" }).click();
      await expect(page.getByRole("heading", { name: "Templates", level: 1 })).toBeVisible();
    };
    // Back to the linked page leaves the reader at the top, where they were. A jump would come late.
    const backStaysAtTop = async () => {
      await page.goBack();
      await expect(line).toBeAttached();
      await page.waitForTimeout(1000);
      expect(await scrollY()).toBe(0);
    };

    await signInAs(page, "Dr. Avery Chen");
    await page.getByRole("link", { name: "Patients" }).first().click();
    await expect(page.getByRole("heading", { name: "Patients", level: 1 })).toBeVisible();
    await page.getByRole("link", { name: /Maria Santos/ }).click();
    await page.getByRole("tab", { name: "Search transcripts" }).click();
    await page.getByRole("tabpanel").getByLabel("Search transcripts").fill("wheez");
    await page.getByRole("list", { name: "Matches" }).getByRole("link").last().click();
    await expect(line).toBeInViewport();
    const linked = page.url();

    await page.reload();
    await expect(line).toBeInViewport();
    await expect(line).toBeFocused();

    // The same after a reload elsewhere, when going Back to the linked page.
    await page.evaluate(() => window.scrollTo(0, 0));
    await toTemplates();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Templates", level: 1 })).toBeVisible();
    await backStaysAtTop();

    // And for a link opened directly.
    await page.goto(linked);
    await expect(line).toBeInViewport();
    await expect(line).toBeFocused();
    await page.evaluate(() => window.scrollTo(0, 0));
    await toTemplates();
    await backStaysAtTop();
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a visitor reads a visit and its note without the page scrolling sideways", async ({ page }) => {
    const fitsWidth = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

    await signInAs(page, "Dr. Avery Chen");
    await expect(soapDraft(page)).toBeVisible();
    expect(await fitsWidth()).toBe(true);
    await page.getByRole("link", { name: "Patients" }).first().click();
    await expect(page.getByRole("heading", { name: "Patients", level: 1 })).toBeVisible();
    await page.getByRole("link", { name: /Maria Santos/ }).click();
    await expect(page.getByRole("heading", { name: "Maria Santos" })).toBeVisible();
    expect(await fitsWidth()).toBe(true);

    await page.getByRole("link", { name: /Cough and wheezing for two weeks/ }).click();
    await expect(page.getByRole("list", { name: /transcript/i })).toBeVisible();
    expect(await fitsWidth()).toBe(true);

    await page.getByRole("link", { name: /SOAP/ }).click();
    await expect(page.getByRole("note")).toHaveText(SAMPLE_NOTE);
    expect(await fitsWidth()).toBe(true);
    await page.getByRole("button", { name: "Transcript", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("list", { name: /transcript/i })).toBeVisible();
  });
});
