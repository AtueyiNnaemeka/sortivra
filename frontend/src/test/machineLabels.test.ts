import { describe, expect, it } from "vitest";
import { labelFor, machineLabel, registerMachineLabels } from "../i18n/dataLabels";

describe("machine labels for titles and skills", () => {
  registerMachineLabels({
    titles: { "Nhà Phân Tích Dữ Liệu Kinh Doanh": "Business Data Analyst" },
    skills: { "giải quyết vấn đề hiệu quả": "solving problems effectively", "tiếng anh": "english (machine)" },
  });

  it("shows the English label only in the English interface", () => {
    expect(labelFor("title", "Nhà Phân Tích Dữ Liệu Kinh Doanh", "en")).toBe("Business Data Analyst");
    expect(labelFor("title", "Nhà Phân Tích Dữ Liệu Kinh Doanh", "vi")).toBe("Nhà Phân Tích Dữ Liệu Kinh Doanh");
    expect(labelFor("skill", "Giải quyết vấn đề hiệu quả", "en")).toBe("solving problems effectively");
    expect(labelFor("skill", "giải quyết vấn đề hiệu quả", "vi")).toBe("giải quyết vấn đề hiệu quả");
  });

  it("keeps curated labels ahead of machine ones and leaves unknown values as written", () => {
    expect(labelFor("skill", "tiếng anh", "en")).toBe("English");
    expect(machineLabel("skill", "tiếng anh")).toBeUndefined();
    expect(labelFor("skill", "python", "en")).toBe("python");
    expect(labelFor("title", "Data Engineer", "en")).toBe("Data Engineer");
  });
});
