import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { describe, expect, it } from "vitest";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { STORAGE_KEY } from "../i18n";

const setup = () => {
  const user = userEvent.setup();
  render(<LanguageSwitcher />);
  return { user, button: () => screen.getByRole("button", { name: /^(Language|Ngôn ngữ)/ }) };
};

describe("LanguageSwitcher", () => {
  it("shows the current code and opens a listbox with both languages, each with its own lang", async () => {
    const { user, button } = setup();
    expect(button()).toHaveTextContent("EN");
    expect(button()).toHaveAttribute("aria-haspopup", "listbox");
    expect(button()).toHaveAttribute("aria-expanded", "false");
    await user.click(button());
    expect(button()).toHaveAttribute("aria-expanded", "true");
    const english = screen.getByRole("option", { name: "English" });
    const vietnamese = screen.getByRole("option", { name: "Tiếng Việt" });
    expect(english).toHaveAttribute("lang", "en");
    expect(vietnamese).toHaveAttribute("lang", "vi");
    expect(english).toHaveAttribute("aria-selected", "true");
    expect(vietnamese).toHaveAttribute("aria-selected", "false");
  });

  it("selects with the mouse: switches language, persists it, updates <html lang>", async () => {
    const { user, button } = setup();
    await user.click(button());
    await user.click(screen.getByRole("option", { name: "Tiếng Việt" }));
    expect(i18n.language).toBe("vi");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("vi");
    expect(document.documentElement.lang).toBe("vi");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(button()).toHaveTextContent("VI");
    expect(button()).toHaveAccessibleName("Ngôn ngữ: Tiếng Việt");
  });

  it("works with the keyboard: arrows move, Enter selects, focus returns to the button", async () => {
    const { user, button } = setup();
    button().focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("listbox")).toHaveFocus();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(i18n.language).toBe("vi");
    expect(button()).toHaveFocus();
  });

  it("selects with Space, and Escape closes without changing the language and returns focus", async () => {
    const { user, button } = setup();
    await user.click(button());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(button()).toHaveFocus();
    expect(i18n.language).toBe("en");
    await user.keyboard("{ArrowDown}{ArrowDown} ");
    expect(i18n.language).toBe("vi");
  });

  it("closes on a click outside", async () => {
    const { user, button } = setup();
    await user.click(button());
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await act(async () => {
      await user.click(document.body);
    });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("still switches when localStorage throws (private mode)", async () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error("blocked");
    };
    try {
      const { user, button } = setup();
      await user.click(button());
      await user.click(screen.getByRole("option", { name: "Tiếng Việt" }));
      expect(i18n.language).toBe("vi");
    } finally {
      Storage.prototype.setItem = original;
    }
  });
});
