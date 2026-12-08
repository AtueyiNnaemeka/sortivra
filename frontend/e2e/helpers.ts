import { expect, type Page } from "@playwright/test";

export const DRAFT = {
  skills: ["python", "sql", "spark", "airflow", "etl"],
  experience_years: 3,
  target_roles: ["Data Engineer"],
  preferred_locations: [],
  preferred_work_modes: [],
  summary: "",
  k: 10,
  consent: false,
  candidate_id: null,
};

export type Lang = "en" | "vi";

/** Open a page in a language via ?lang= (also stores it), with a ready search draft in sessionStorage. */
export async function open(page: Page, path: string, lang: Lang, draft = true) {
  await page.goto("/start?lang=" + lang);
  if (draft) await page.evaluate((d) => sessionStorage.setItem("sortivra-draft", JSON.stringify(d)), DRAFT);
  await page.goto(path + (path.includes("?") ? "&" : "?") + "lang=" + lang);
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
}

export async function requireApi(page: Page) {
  const response = await page.request.get(`${process.env.E2E_API_URL ?? "http://localhost:8000/api/v1"}/health`);
  expect(response.ok(), "the API must be running on :8000 (make run)").toBeTruthy();
}

/** All visible UI text, minus ad content (lang-tagged), skill tokens (translate=no) and the language menu's endonyms. */
export async function uiText(page: Page, opts: { dropLang: "vi" | "en" }): Promise<string> {
  return page.evaluate((drop) => {
    const root = document.body.cloneNode(true) as HTMLElement;
    root.querySelectorAll("script,style,svg,canvas,noscript").forEach((n) => n.remove());
    root.querySelectorAll(`[lang="${drop}"]`).forEach((n) => n.remove());
    root.querySelectorAll('[translate="no"]').forEach((n) => n.remove());
    root.querySelectorAll("[aria-hidden='true']").forEach((n) => n.remove());
    const attrs: string[] = [];
    root.querySelectorAll("[aria-label],[placeholder],[title]").forEach((n) => {
      for (const a of ["aria-label", "placeholder", "title"]) if (n.getAttribute(a)) attrs.push(n.getAttribute(a)!);
    });
    return (root.innerText ?? root.textContent ?? "") + "\n" + attrs.join("\n");
  }, opts.dropLang);
}

// Distinctive UI strings of each language (ad content and skill tokens are removed before the check).
export const ENGLISH_UI = [
  "Find my matches", "How it works", "Clear all", "Salary not stated", "Company not named", "Skills to learn", "Your ranked shortlist",
  "Edit profile", "Show all", "Employment type", "Work mode", "Show results", "Start a search", "Skip to content", "Try again",
  "Search is starting up", "Matched", "Narrowing the field", "Reading your profile", "Ranking the best", "Why it ranks here",
];
export const VIETNAMESE_UI = [
  "Tìm việc phù hợp", "Cách hoạt động", "Xóa tất cả", "Chưa nêu mức lương", "Kỹ năng cần học", "Chỉnh sửa hồ sơ", "Xem tất cả", "Bộ lọc",
  "Hình thức làm việc", "Loại hợp đồng", "Bắt đầu", "Chuyển đến nội dung", "Thử lại", "Vì sao xếp hạng", "Ngành nghề", "Địa điểm",
];
