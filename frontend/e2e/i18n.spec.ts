import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { DRAFT, ENGLISH_UI, open, requireApi, uiText, VIETNAMESE_UI, type Lang } from "./helpers";

// static (no WebGL) tier: deterministic and fast in headless software rendering
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // (the config-level option is not honoured by headless Chrome here)
  await requireApi(page);
});

test("(a) landing: switch to Vietnamese changes the headline and <html lang>", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your first job, matched to what you can already do");
  await page.getByRole("button", { name: /^Language/ }).click();
  await page.getByRole("option", { name: "Tiếng Việt" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tìm công việc phù hợp với bạn");
  await expect(page).toHaveTitle(/Sortivra/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /xếp hạng tin tuyển dụng/);
});

test("(b) the choice persists across reload and route changes, with no flash of English", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("sortivra.lang", "vi"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tìm công việc phù hợp");
  await page.getByRole("link", { name: "Cách hoạt động" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Một điểm số, năm thành phần");
  expect(await page.evaluate(() => localStorage.getItem("sortivra.lang"))).toBe("vi");
  // first paint: nothing is rendered in English before the Vietnamese strings are ready
  await page.addInitScript(() => {
    (window as unknown as { __seen: string[] }).__seen = [];
    new MutationObserver(() => {
      const h1 = document.querySelector("h1");
      if (h1?.textContent) (window as unknown as { __seen: string[] }).__seen.push(h1.textContent);
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tìm công việc");
  const seen = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen);
  expect(seen.filter((text) => /Find the jobs/.test(text))).toEqual([]);
});

for (const lang of ["en", "vi"] as Lang[]) {
  test(`(c) wizard to results in ${lang}: no foreign-language UI strings`, async ({ page }) => {
    const L = lang === "en"
      ? { skills: /type your skills/i, roles: /target roles/i, next: /^next/i, submit: /show my matches/i }
      : { skills: /nhập kỹ năng/i, roles: /vị trí mong muốn/i, next: /^tiếp theo/i, submit: /xem việc làm phù hợp/i };
    await page.goto("/start?lang=" + lang);
    await page.evaluate(() => sessionStorage.clear());
    await page.goto("/start?lang=" + lang);
    const skills = page.getByRole("combobox", { name: L.skills });
    await skills.click();
    for (const skill of ["python", "sql", "spark"]) {
      await skills.fill(skill);
      await skills.press("Enter");
    }
    await page.screenshot({ path: `e2e/screenshots/${lang}-start-step1.png` });
    await page.getByRole("button", { name: L.next }).click();
    const roles = page.getByRole("combobox", { name: L.roles });
    await roles.click();
    await roles.pressSequentially("Data Engineer");
    await roles.press("Enter");
    await page.getByRole("button", { name: L.next }).click();
    await page.getByRole("button", { name: L.submit }).click();
    await page.waitForURL("**/results", { timeout: 20_000 });
    await page.waitForSelector("article");
    const foreign = lang === "en" ? VIETNAMESE_UI : ENGLISH_UI;
    const text = await uiText(page, { dropLang: lang === "en" ? "vi" : "en" });
    for (const phrase of foreign) expect(text, `${lang} UI must not contain "${phrase}"`).not.toContain(phrase);
    const own = lang === "en" ? ["Filters", "Your ranked shortlist", "Edit profile"] : ["Bộ lọc", "Danh sách việc làm đã xếp hạng", "Chỉnh sửa hồ sơ"];
    for (const phrase of own) expect(text).toContain(phrase);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
  });
}

test("(d) the filter panel shows translated labels but the API still receives the original dataset values", async ({ page }) => {
  await open(page, "/results", "en");
  await page.waitForSelector("article");
  const requests: Record<string, unknown>[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/recommendations") && r.method() === "POST") requests.push(r.postDataJSON());
  });
  await page.getByRole("checkbox", { name: "Full-time" }).check();
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  expect(requests.at(-1)).toMatchObject({ filters: { employment_type: ["toàn thời gian"] } });
  await page.getByRole("checkbox", { name: "Hanoi" }).check();
  await expect.poll(() => requests.at(-1)).toMatchObject({ filters: { location: ["hà nội"], employment_type: ["toàn thời gian"] } });
  // category: the full English name is visible (wrapped, not cut off)
  await page.getByRole("button", { name: "Show all 16" }).click();
  await expect(page.getByText("Design, arts, entertainment, television and press")).toBeVisible();
  // switch to Vietnamese without reload: labels change, the checked filters stay checked, no new request needed for labels
  await page.locator('button[aria-haspopup="listbox"]:visible').click();
  await page.getByRole("option", { name: "Tiếng Việt" }).click();
  await expect(page.getByRole("checkbox", { name: "Toàn thời gian" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Hà Nội" })).toBeChecked();
  await expect(page.getByText("Thiết kế, nghệ thuật, giải trí, truyền hình, báo chí")).toBeVisible();
  // accent-insensitive city search
  await page.getByRole("searchbox", { name: "Tìm địa điểm" }).fill("da nang");
  // the dataset has several noisy spellings that share this label, so more than one match is expected
  await expect(page.getByRole("checkbox", { name: "Đà Nẵng" }).first()).toBeVisible();
});

test("(e) the switcher works with the keyboard alone", async ({ page }) => {
  await page.goto("/start?lang=en");
  await page.evaluate(() => localStorage.setItem("sortivra.lang", "en"));
  await page.goto("/");
  const button = page.locator('button[aria-haspopup="listbox"]:visible');
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    if (await button.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(button).toBeFocused();
});

const ROUTES = ["/", "/start", "/matching", "/results", "/insights", "/how-it-works", "/saved", "/jobs/VN-26613", "/does-not-exist"];
for (const lang of ["en", "vi"] as Lang[]) {
  test(`(f) axe: no serious or critical violations on any route in ${lang}`, async ({ page }) => {
    test.setTimeout(240_000);
    for (const route of ROUTES) {
      await open(page, route, lang);
      await page.waitForLoadState("networkidle").catch(() => undefined);
      if (route === "/matching") await page.waitForSelector("ol[aria-label]", { timeout: 15_000 }).catch(() => undefined);
      if (route === "/results") await page.waitForSelector("article", { timeout: 15_000 });
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${route} [${lang}] ${v.id}: ${v.help} (${v.nodes.length})`), `axe ${route} ${lang}`).toEqual([]);
    }
  });
}

for (const lang of ["en", "vi"] as Lang[]) {
  for (const width of [360, 1280]) {
    test(`(g) ${lang} at ${width}px: no horizontal scroll; screenshots`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width === 360 ? 780 : 860 });
      for (const route of ["/", "/start", "/results", "/insights", "/how-it-works", "/jobs/VN-26613"]) {
        await open(page, route, lang);
        if (route === "/results") await page.waitForSelector("article");
        if (route === "/jobs/VN-26613") await page.waitForSelector("h2#job-title");
        await page.waitForTimeout(400);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${route} ${lang} ${width}px overflows horizontally by ${overflow}px`).toBeLessThanOrEqual(0);
        const name = route === "/" ? "landing" : route.replace(/^\//, "").replace(/\//g, "-");
        await page.screenshot({ path: `e2e/screenshots/${lang}-${width}-${name}.png` });
      }
    });
  }
}

// Pseudo-locale (dev server only): every translated letter is accented, so a plain ASCII word left in the UI is hardcoded text.
test("(h) pseudo-locale: no hardcoded English left in the UI on any route", async ({ page }) => {
  test.setTimeout(180_000);
  const allowed = /^(Sortivra|VND|API|COMP50065|VietJobs|MIT|NumPy|AVL|SHA|CV|PDF|DOCX|TXT|ETL|SQL|jobs-\d+|v\d+(\.\d+)*|Top|EN|VI)$/;
  for (const route of ["/", "/start", "/results", "/insights", "/how-it-works", "/saved"]) {
    await page.goto("/start?lang=en");
    await page.evaluate((d) => sessionStorage.setItem("sortivra-draft", JSON.stringify(d)), DRAFT);
    await page.goto(route + "?lang=pseudo");
    if (route === "/results") await page.waitForSelector("article");
    await page.waitForTimeout(500);
    const leftovers = await page.evaluate(() => {
      const found: string[] = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const el = node.parentElement;
        if (!el || el.closest("script,style,noscript,svg,canvas,[translate='no'],[lang],.chip,[aria-hidden='true'],code")) continue;
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;
        for (const word of node.textContent!.match(/[A-Za-z]{2,}(?:-\d+)?/g) ?? []) found.push(word);
      }
      return found;
    });
    const hardcoded = leftovers.filter((w) => !allowed.test(w) && !/^(ms)$/.test(w));
    expect(hardcoded, `plain-ASCII words in pseudo mode on ${route}`).toEqual([]);
  }
});

test("(i) translate this ad: on demand, labelled, reversible, and only offered in English", async ({ page }) => {
  await open(page, "/jobs/VN-18848", "en", false);
  await page.waitForSelector("h2#job-title");
  const buttons = page.getByRole("button", { name: "Translate to English" });
  await expect(buttons).toHaveCount(2); // description and requirements
  // nothing is translated until the visitor asks
  await expect(page.getByText("Original ad in Vietnamese")).toHaveCount(2);
  await buttons.last().click();
  await expect(page.getByText("Machine-translated to English")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Automatic translation can contain mistakes.")).toBeVisible();
  const translated = page.locator('p[lang="en"]').filter({ hasText: /experience/i }).first();
  await expect(translated).toBeVisible();
  // flip back to the original Vietnamese and forward again
  await page.getByRole("button", { name: "Show original" }).click();
  await expect(page.locator('p[lang="vi"]').filter({ hasText: "kinh nghiệm" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Show English translation" }).click();
  await expect(translated).toBeVisible();
  // the other section is untouched
  await expect(page.getByRole("button", { name: "Translate to English" })).toHaveCount(1);
  // in Vietnamese the ad already is in the reader's language: no button
  await page.getByRole("button", { name: /^Language/ }).click();
  await page.getByRole("option", { name: "Tiếng Việt" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(page.getByRole("button", { name: /Dịch sang tiếng Anh/ })).toHaveCount(0);
});

test("(j) graduate mode filters to entry-level ads, and 'What to learn next' follows the filtered pool", async ({ page }) => {
  await open(page, "/results", "en");
  await page.waitForSelector("article");
  await expect(page.getByRole("heading", { name: "What to learn next" })).toBeVisible();
  const requests: Record<string, unknown>[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/recommendations") && r.method() === "POST") requests.push(r.postDataJSON());
  });
  await page.getByRole("checkbox", { name: /Open to graduates only/ }).check();
  await expect.poll(() => requests.at(-1)).toMatchObject({ filters: { entry_level: true } });
  await expect(page.locator("article").first()).toContainText("Open to graduates");
  const cards = await page.locator("article").count();
  await expect(page.locator("article", { hasText: "Open to graduates" })).toHaveCount(cards); // every result is entry-level
  await expect(page.getByRole("list", { name: "Active filters" })).toContainText("Open to graduates");
  // traits such as "trung thực" (honest) are never suggested as something to learn
  await expect(page.getByRole("list", { name: "Skills to learn, ranked" })).not.toContainText("trung thực");
  await page.getByRole("button", { name: "Remove filter Open to graduates" }).click();
  // the unfiltered results are already cached from page load, so no new request is needed
  await expect(page.getByRole("checkbox", { name: /Open to graduates only/ })).not.toBeChecked();
});

test("(k) Vietnamese skill names and titles show in English in the English UI, originals in Vietnamese", async ({ page }) => {
  await open(page, "/jobs/VN-19251", "en", false);
  await page.waitForSelector("h2#job-title");
  const chips = page.locator("li.chip");
  await expect(chips.filter({ hasText: "good logic" })).toHaveCount(1);
  await expect(chips.filter({ hasText: "good logic" }).locator("span")).toHaveAttribute("title", /tư duy logic tốt/);
  await expect(chips.filter({ hasText: "tư duy logic tốt" })).toHaveCount(0);
  await expect(chips.filter({ hasText: "python" })).toHaveCount(1); // tool names stay as written
  await page.getByRole("button", { name: /^Language/ }).click();
  await page.getByRole("option", { name: "Tiếng Việt" }).click();
  await expect(chips.filter({ hasText: "tư duy logic tốt" })).toHaveCount(1);
  await expect(chips.filter({ hasText: "good logic" })).toHaveCount(0);
});
