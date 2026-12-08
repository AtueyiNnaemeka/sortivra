import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { open, requireApi } from "./helpers";

/**
 * The user acceptance test pack (docs/testing/test-cases.md), automated: each test names the TC-xx cases it covers.
 * TC-33 (feedback form) is the only case that needs a human. TC-21 (translate an ad) is test (i) in i18n.spec.ts.
 */
const TEST_DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs/testing/test-data");
const VI_CHARS = /[\u00C0-\u024F\u1E00-\u1EFF]/; // any accented letter: Vietnamese text, including "bán hàng"

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await requireApi(page);
});

async function freshStart(page: Page, lang: "en" | "vi" = "en") {
  await page.goto("/?lang=" + lang);
  await page.evaluate(() => {
    sessionStorage.clear();
    localStorage.removeItem("sortivra.saved");
  });
}

async function cardTitles(page: Page) {
  return page.locator("article h3").allInnerTexts();
}

test("TC-01 TC-05 TC-07 TC-09 TC-10 TC-11 TC-12 TC-20 TC-22: graduate (EN) from CV upload to an explained match", async ({ page }) => {
  await freshStart(page, "en");
  await page.goto("/?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your first job, matched to what you can already do");
  // Insights is not in the header any more; it is in the footer
  await expect(page.getByRole("banner").getByRole("link", { name: /Speed & algorithms|Insights/ })).toHaveCount(0);
  await page.getByRole("banner").getByRole("link", { name: "Start" }).click();
  await page.waitForURL("**/start");

  // TC-05: CV upload
  await page.locator('input[type="file"]').setInputFiles(path.join(TEST_DATA, "cv-en-graduate-data-analyst.txt"));
  await expect(page.getByText(/Found \d+ skills in cv-en-graduate-data-analyst\.txt/)).toBeVisible({ timeout: 20_000 });

  // TC-07: suggestions while typing, then a pasted list becomes separate chips
  const skills = page.getByRole("combobox", { name: /type your skills/i });
  await skills.click();
  await skills.pressSequentially("dock"); // python is already a chip from the CV, and chosen skills are not suggested again
  await expect(page.getByRole("option", { name: /^docker/ }).first()).toBeVisible();
  await skills.fill("jira, excel, git");
  await skills.press("Enter");
  for (const chip of ["jira", "excel", "git"]) await expect(page.getByText(chip, { exact: true }).first()).toBeVisible();

  // TC-09: role from suggestions
  await page.getByRole("button", { name: /^next/i }).click();
  const roles = page.getByRole("combobox", { name: /target roles/i });
  await roles.click();
  await roles.pressSequentially("Data Analyst");
  await roles.press("Enter");
  await page.getByRole("button", { name: /^next/i }).click();

  // TC-10: privacy default is off
  await expect(page.getByRole("checkbox", { name: /Store my profile on the server/ })).not.toBeChecked();
  await page.getByRole("button", { name: /show my matches/i }).click();

  // TC-11: results in under a second of engine time
  await page.waitForURL("**/results", { timeout: 30_000 });
  const hero = page.getByRole("heading", { level: 1 });
  await expect(hero).toContainText(/Top 10 of [\d,]+ jobs checked/);
  const ms = Number((await hero.innerText()).match(/([\d.,]+)\s*ms/)?.[1].replace(/,/g, ""));
  expect(ms).toBeLessThan(1000);

  // TC-12: ten ranked cards, best first
  const cards = page.locator("article");
  await expect(cards).toHaveCount(10);
  const rings = page.locator("article").getByRole("img", { name: /score/i });
  await expect(rings).toHaveCount(10);
  const scores: number[] = [];
  for (const label of await rings.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? "")))
    scores.push(Number(label.match(/\d+/)?.[0]));
  expect(scores.every((n) => n > 0)).toBeTruthy();
  expect([...scores].sort((a, b) => b - a)).toEqual(scores); // best first
  for (let i = 0; i < 10; i++) await expect(cards.nth(i)).toContainText(`#${i + 1}`);

  // English UI: titles and skill chips read in English (the original Vietnamese is in the tooltip)
  for (const title of await cardTitles(page)) expect(title, `title "${title}" should be shown in English`).not.toMatch(VI_CHARS);
  for (const chip of await page.locator("article li.chip").allInnerTexts())
    expect(chip, `skill "${chip}" should be shown in English`).not.toMatch(VI_CHARS);
  await expect(page.getByRole("heading", { name: "What to learn next" })).toBeVisible();

  // TC-20: open #1, the explanation is there
  await cards.first().locator("h3 a").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Why it ranks here")).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Description" })).toBeVisible();
  for (const chip of await dialog.locator("li.chip").allInnerTexts()) expect(chip).not.toMatch(VI_CHARS);

  // TC-22: Escape closes; Close closes
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/results$/);
  await cards.nth(1).locator("h3 a").click();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("TC-23: saved jobs survive a refresh and can be removed", async ({ page }) => {
  await freshStart(page);
  await open(page, "/results", "en");
  await page.waitForSelector("article");
  const cards = page.locator("article");
  await cards.nth(0).getByRole("button", { name: /^Save / }).click();
  await cards.nth(1).getByRole("button", { name: /^Save / }).click();
  await page.getByRole("banner").getByRole("link", { name: /Saved/ }).click();
  await expect(page.getByRole("heading", { name: "2 saved jobs" })).toBeVisible();
  for (const title of await page.locator("li h2").allInnerTexts()) expect(title).not.toMatch(VI_CHARS);
  await page.reload();
  await expect(page.getByRole("heading", { name: "2 saved jobs" })).toBeVisible();
  await page.getByRole("button", { name: /^Remove .* from saved jobs$/ }).first().click();
  await expect(page.getByRole("heading", { name: "1 saved job" })).toBeVisible();
});

test("TC-06 TC-08: wrong file type and an empty profile are refused politely", async ({ page }) => {
  await freshStart(page);
  await page.goto("/start?lang=en");
  await page.locator('input[type="file"]').setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("not a cv") });
  await expect(page.getByText("Use a PDF, DOCX or TXT file.")).toBeVisible();
  await page.getByRole("button", { name: /^next/i }).click();
  // no skill and no role: the app stops at step 2 and says why, so a search can never start empty
  await page.getByRole("button", { name: /^next/i }).click();
  await expect(page.getByRole("button", { name: /show my matches/i })).toHaveCount(0);
  await expect(page.getByText(/Add at least one skill \(step 1\) or one target role/).first()).toBeVisible();
  await expect(page).toHaveURL(/\/start/);
});

test("TC-13 TC-14 TC-16 TC-17 TC-18 TC-19: result size, filters, salary, graduate mode, empty state", async ({ page }) => {
  await freshStart(page);
  await open(page, "/results", "en");
  await page.waitForSelector("article");
  const cards = page.locator("article");
  const k = page.getByRole("combobox", { name: /Show/ });
  await k.selectOption("5");
  await expect(cards).toHaveCount(5);
  await k.selectOption("20");
  await expect(cards).toHaveCount(20);

  // TC-14: category + city, remove one chip, clear all
  const active = page.getByRole("list", { name: "Active filters" });
  await page.getByRole("button", { name: "Show all 16" }).click();
  await page.getByRole("checkbox", { name: /Information technology and digital/ }).check();
  await page.getByRole("checkbox", { name: "Hanoi" }).check();
  const removable = active.getByRole("button", { name: /^Remove filter / });
  await expect(removable).toHaveCount(2);
  await page.getByRole("button", { name: "Remove filter Hanoi" }).click();
  await expect(removable).toHaveCount(1);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByRole("list", { name: "Active filters" })).toHaveCount(0);

  // TC-16: salary 10–20M
  await page.getByPlaceholder("Min").fill("10");
  await page.getByPlaceholder("Max").fill("20");
  await page.getByRole("heading", { name: "Filters" }).click(); // click outside the box
  await expect(active).toContainText("10–20M VND");
  // the chip appears at once; the filtered results arrive a moment later, so poll until the cards reflect it
  await expect
    .poll(async () => {
      const salaries = await page.locator("article li", { hasText: "VND" }).allInnerTexts();
      return salaries.every((s) => Math.min(...(s.match(/\d+(?:\.\d+)?/g) ?? []).map(Number)) <= 20);
    })
    .toBe(true);

  // TC-17/18: graduate mode; every card is badged; learn-next has no personality traits
  await page.getByRole("checkbox", { name: /Open to graduates only/ }).check();
  await expect(active).toContainText("Open to graduates");
  // the list is replaced a moment after the chip appears, so poll until every card shown carries the badge
  const badged = page.locator("article", { hasText: "Open to graduates" });
  await expect.poll(async () => (await cards.count()) - (await badged.count())).toBe(0);
  const learn = page.getByRole("list", { name: "Skills to learn, ranked" });
  if (await learn.count()) for (const trait of ["honesty", "trung thực", "careful", "cẩn thận"]) await expect(learn).not.toContainText(trait);

  // TC-19: impossible combination -> friendly empty state, Clear filters brings results back
  await page.getByPlaceholder("Min").fill("900");
  await page.getByPlaceholder("Max").fill("1000");
  await page.getByRole("heading", { name: "Filters" }).click();
  await expect(page.getByText("No jobs matched your skills yet")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(cards.first()).toBeVisible();
});

test("TC-24 TC-25 TC-26: How it works, Speed & algorithms in the footer, unknown address", async ({ page }) => {
  await page.goto("/how-it-works?lang=en");
  const text = await page.locator("main").innerText();
  const weights = ["45%", "20%", "15%", "10%"].map((w) => text.includes(w));
  expect(weights.every(Boolean)).toBeTruthy(); // 45 + 20 + 15 + 10 + 10 = 100
  await page.getByRole("contentinfo").getByRole("link", { name: "Speed & algorithms" }).click();
  await expect(page.getByRole("heading", { name: "How fast the engine is, measured." })).toBeVisible();
  await expect(page.getByText("Query latency vs dataset size")).toBeVisible();
  await page.goto("/this-page-does-not-exist?lang=en");
  await expect(page.getByRole("heading", { name: "This page is not in the index" })).toBeVisible();
  await page.getByRole("link", { name: "Back to the start" }).click();
  await expect(page).not.toHaveURL(/does-not-exist/);
});

test("TC-27: keyboard only from the landing page to the profile", async ({ page }) => {
  await page.goto("/?lang=en");
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
    if (/^Start/.test(focused)) break;
  }
  await page.keyboard.press("Enter");
  await page.waitForURL("**/start");
  const skills = page.getByRole("combobox", { name: /type your skills/i });
  await skills.focus();
  await page.keyboard.type("sql");
  await page.keyboard.press("Enter");
  await expect(page.getByText("sql", { exact: true }).first()).toBeVisible();
});

test("TC-04 TC-15 TC-28: phone layout (Vietnamese persona, VI CV)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await freshStart(page, "en");
  await page.goto("/?lang=en");
  // TC-04: language switch inside the phone menu
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator('button[aria-haspopup="listbox"]:visible').click();
  await page.getByRole("option", { name: "Tiếng Việt" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await page.goto("/start");
  await page.locator('input[type="file"]').setInputFiles(path.join(TEST_DATA, "cv-vi-sinh-vien-ke-toan.txt"));
  await expect(page.getByText(/Tìm thấy \d+ kỹ năng/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: /^tiếp theo/i }).click();
  await page.getByRole("button", { name: /^tiếp theo/i }).click();
  await page.getByRole("button", { name: /xem việc làm phù hợp/i }).click();
  await page.waitForURL("**/results", { timeout: 30_000 });
  await page.waitForSelector("article");
  // the Vietnamese UI shows the ads as written
  expect((await cardTitles(page)).some((t) => VI_CHARS.test(t))).toBeTruthy();
  // TC-28: filters as a bottom sheet, no sideways scroll; TC-15 accent-insensitive city search
  await page.getByRole("button", { name: /^Bộ lọc/ }).click();
  await page.getByRole("searchbox", { name: "Tìm địa điểm" }).fill("da nang");
  await expect(page.getByRole("checkbox", { name: "Đà Nẵng" }).first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("TC-29: the API going away gives a friendly error, and Try again recovers", async ({ page }) => {
  await freshStart(page);
  await open(page, "/results", "en");
  await page.waitForSelector("article");
  await page.route("**/api/v1/recommendations", (route) => route.abort("connectionrefused"));
  await page.getByRole("checkbox", { name: "Full-time" }).check();
  const retry = page.getByRole("button", { name: /Try again/ });
  await expect(retry).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Check that the API is running, then try again.")).toBeVisible();
  await page.unroute("**/api/v1/recommendations");
  await retry.click();
  await expect(page.locator("article").first()).toBeVisible({ timeout: 20_000 });
});

test("TC-30 TC-31 TC-32: course links, copy list, print layout and match feedback", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await freshStart(page);
  await page.evaluate(() =>
    sessionStorage.setItem(
      "sortivra-draft",
      JSON.stringify({
        skills: ["sql", "excel", "power bi"],
        experience_years: 0,
        target_roles: ["Data Analyst"],
        preferred_locations: ["hà nội"],
        preferred_work_modes: [],
        summary: "",
        k: 10,
        consent: false,
      }),
    ),
  );
  await open(page, "/results", "en");
  await page.waitForSelector("article");

  // course links on "What to learn next"
  const course = page.getByRole("link", { name: /Find a course/ }).first();
  await expect(course).toHaveAttribute("href", /^https:\/\/www\.coursera\.org\/search\?query=/);
  await expect(course).toHaveAttribute("target", "_blank");

  // copy list
  await page.getByRole("button", { name: "Copy list" }).click();
  await expect(page.getByText("Copied. Paste it anywhere.")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.split("\n")[0]).toBe("My Sortivra matches");
  expect(copied).toMatch(/^1\. .+ · \d+% match/m);
  expect(copied).toContain("/jobs/");

  // print layout (Save as PDF): only the shortlist, no header, filters or controls
  await page.emulateMedia({ media: "print", reducedMotion: "reduce" });
  await expect(page.getByRole("banner")).toBeHidden();
  await expect(page.getByRole("complementary", { name: "Filters" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Copy list" })).toBeHidden();
  await expect(page.locator("article").first()).toBeVisible();
  await page.emulateMedia({ media: "screen", reducedMotion: "reduce" });

  // match feedback: the vote is sent for this run and job and stays pressed. The request is intercepted so test
  // runs never add votes to the real feedback numbers (the API side is covered by the backend integration test).
  const votes: unknown[] = [];
  await page.route("**/api/v1/feedback", async (route) => {
    votes.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true } });
  });
  const first = page.locator("article").first();
  await first.getByRole("button", { name: "Yes" }).click();
  await expect(first.getByText("Thanks for the feedback.")).toBeVisible();
  await expect(first.getByRole("button", { name: "Yes" })).toHaveAttribute("aria-pressed", "true");
  expect(votes).toEqual([expect.objectContaining({ useful: true, job_id: expect.any(String), run_id: expect.any(String) })]);
});
