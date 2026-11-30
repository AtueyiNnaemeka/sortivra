import i18n from "i18next";
import { describe, expect, it } from "vitest";
import { ApiError } from "../api/client";
import { isMapped, labelFor, normalise } from "../i18n/dataLabels";
import { errorMessage } from "../i18n/errors";
import { detectLanguage } from "../i18n";
import { pseudo } from "../i18n/pseudo";
import { detectLang, fold, matchesFolded } from "../i18n/text";
import { formatCount, formatMs, formatMillions, parseSalary } from "../lib/format";

describe("labelFor", () => {
  it("maps employment types, work modes and categories in both languages", () => {
    expect(labelFor("employment_type", "toàn thời gian", "en")).toBe("Full-time");
    expect(labelFor("employment_type", "Bán thời gian", "en")).toBe("Part-time");
    expect(labelFor("employment_type", "bán thời gian", "vi")).toBe("Bán thời gian");
    expect(labelFor("employment_type", "toàn thời gian, thực tập", "en")).toBe("Full-time, Internship");
    expect(labelFor("work_mode", "remote", "vi")).toBe("Làm việc từ xa");
    expect(labelFor("work_mode", "hybrid", "vi")).toBe("Kết hợp");
    expect(labelFor("work_mode", "onsite", "vi")).toBe("Tại văn phòng");
    expect(labelFor("category", "công_nghệ_thông_tin_kỹ_thuật_số", "en")).toBe("Information technology and digital");
    expect(labelFor("category", "công_nghệ_thông_tin_kỹ_thuật_số", "vi")).toBe("Công nghệ thông tin, kỹ thuật số");
  });

  it("maps cities, districts, 'tp' prefixes and compound values", () => {
    expect(labelFor("location", "hà nội", "en")).toBe("Hanoi");
    expect(labelFor("location", "Hà Nội, Việt Nam", "en")).toBe("Hanoi, Vietnam");
    expect(labelFor("location", "hồ chí minh", "en")).toBe("Ho Chi Minh City");
    expect(labelFor("location", "đà nẵng", "en")).toBe("Da Nang");
    expect(labelFor("location", "hải phòng", "vi")).toBe("Hải Phòng");
    expect(labelFor("location", "quận 7", "en")).toBe("District 7");
    expect(labelFor("location", "quận 7", "vi")).toBe("Quận 7");
    expect(labelFor("location", "tp vinh", "en")).toBe("Vinh City");
    expect(labelFor("location", "bắc ninh", "en")).toBe("Bac Ninh");
    expect(labelFor("location", "bắc ninh", "vi")).toBe("Bắc Ninh");
    expect(labelFor("location", "mỹ", "en")).toBe("United States");
    expect(labelFor("location", "'hà nội'", "en")).toBe("Hanoi");
  });

  it("normalises keys: NFC, trim, case, quotes and underscores", () => {
    expect(normalise("  Toàn_Thời Gian ")).toBe("toàn thời gian");
    expect(normalise("Hà Nội".normalize("NFD"))).toBe("hà nội");
  });

  it("never returns blank and never throws on unknown or odd values", () => {
    expect(labelFor("employment_type", "something new", "en")).toBe("Something new");
    expect(labelFor("category", "chưa có trong từ điển", "vi")).toBe("Chưa có trong từ điển");
    expect(labelFor("location", "xyz", "en")).not.toBe("");
    expect(labelFor("location", "", "en")).toBe("");
    expect(labelFor("location", null, "en")).toBe("");
    expect(labelFor("category", "   ", "vi")).toBe("   ");
    expect(isMapped("category", "nhóm_nghề_khác")).toBe(true);
    expect(isMapped("employment_type", "unmapped")).toBe(false);
  });
});

describe("accent-insensitive helpers", () => {
  it("folds Vietnamese to plain letters", () => {
    expect(fold("Hà Nội")).toBe("ha noi");
    expect(fold("Đà Nẵng")).toBe("da nang");
    expect(fold("Thừa Thiên Huế")).toBe("thua thien hue");
  });
  it("finds 'Hà Nội' when typing 'ha noi'", () => {
    expect(matchesFolded("Hà Nội", "ha noi")).toBe(true);
    expect(matchesFolded("Đà Nẵng", "DA NANG")).toBe(true);
    expect(matchesFolded("Hà Nội", "sai gon")).toBe(false);
    expect(matchesFolded("anything", "")).toBe(true);
  });
});

describe("detectLang", () => {
  it("says vi when Vietnamese diacritics are present, otherwise en", () => {
    expect(detectLang("Kỹ sư phần mềm")).toBe("vi");
    expect(detectLang("Nhân viên kinh doanh")).toBe("vi");
    expect(detectLang("Đà Nẵng")).toBe("vi");
    expect(detectLang("Senior Data Engineer")).toBe("en");
    expect(detectLang("")).toBe("en");
    expect(detectLang(null)).toBe("en");
  });
});

describe("detectLanguage precedence", () => {
  it("url param beats stored beats browser beats english", () => {
    expect(detectLanguage("?lang=vi", "en", "en-US")).toEqual({ lang: "vi", fromUrl: true });
    expect(detectLanguage("", "vi", "en-US")).toEqual({ lang: "vi", fromUrl: false });
    expect(detectLanguage("", null, "vi-VN")).toEqual({ lang: "vi", fromUrl: false });
    expect(detectLanguage("", null, "fr-FR")).toEqual({ lang: "en", fromUrl: false });
    expect(detectLanguage("?lang=xx", null, "vi")).toEqual({ lang: "vi", fromUrl: false });
    expect(detectLanguage("?lang=xx", "bogus", "")).toEqual({ lang: "en", fromUrl: false });
  });
});

describe("Intl formatting", () => {
  it("formats counts, milliseconds and millions with the locale's marks", () => {
    expect(formatCount(35404, "en-US")).toBe("35,404");
    expect(formatCount(35404, "vi-VN")).toBe("35.404");
    expect(formatMs(84.2, "en-US")).toMatch(/^84\s?ms$/);
    expect(formatMs(8.4, "vi-VN")).toMatch(/^8,4\s?ms$/);
    expect(formatMs(0.034, "en-US")).toMatch(/^0\.03\s?ms$/);
    expect(formatMillions(7_500_000, "vi-VN")).toBe("7,5");
    expect(formatMillions(25_000_000, "en-US")).toBe("25");
  });
  it("parses the API's salary text and rejects anything else", () => {
    expect(parseSalary("30.0 - 40.0 triệu")).toEqual({ min: 30, max: 40 });
    expect(parseSalary("39.0 triệu")).toEqual({ min: 39, max: null });
    expect(parseSalary("Not stated")).toBeNull();
    expect(parseSalary("Thỏa thuận")).toBeNull();
  });
});

describe("errorMessage maps the envelope code, never the backend text", () => {
  const api = (code: string, fields: { field: string; message: string }[] = []) => new ApiError("ENGLISH BACKEND TEXT", 422, code, fields);
  it("translates every known code in English and Vietnamese", async () => {
    for (const code of ["VALIDATION_ERROR", "FILE_TOO_LARGE", "RATE_LIMITED", "INDEX_NOT_READY", "INTERNAL_ERROR", "NOT_FOUND", "BAD_REQUEST", "NETWORK"]) {
      await i18n.changeLanguage("en");
      const en = errorMessage(api(code));
      await i18n.changeLanguage("vi");
      const vi = errorMessage(api(code));
      expect(en).not.toContain("ENGLISH BACKEND TEXT");
      expect(vi).not.toContain("ENGLISH BACKEND TEXT");
      expect(en).not.toBe(vi);
      expect(en).not.toMatch(/^errors:/);
    }
  });
  it("adds field-level hints for validation errors and falls back for unknown codes", async () => {
    expect(errorMessage(api("VALIDATION_ERROR", [{ field: "profile.skills", message: "has too many items" }]))).toContain("“skills”");
    await i18n.changeLanguage("vi");
    expect(errorMessage(api("VALIDATION_ERROR", [{ field: "k", message: "must be <= 50" }]))).toContain("“số lượng kết quả”");
    expect(errorMessage(api("SOMETHING_NEW"))).toBe("Đã xảy ra lỗi. Vui lòng thử lại.");
    expect(errorMessage(new Error("boom"))).toBe("Đã xảy ra lỗi. Vui lòng thử lại.");
  });
});

describe("pseudo-locale", () => {
  it("brackets, accents and lengthens text but keeps markup", () => {
    const out = pseudo("Find <em>jobs</em> now");
    expect(out.startsWith("[")).toBe(true);
    expect(out.endsWith("]")).toBe(true);
    expect(out).toContain("<em>");
    expect(out).toContain("</em>");
    expect(out).not.toContain("Find");
    expect(out.length).toBeGreaterThan(22 * 1.2);
  });
});
