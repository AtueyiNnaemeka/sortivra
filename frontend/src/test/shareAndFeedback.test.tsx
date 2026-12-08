import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { courseUrl } from "../components/LearnNext";
import { MatchFeedback } from "../components/MatchFeedback";
import { ShareBar } from "../components/ShareBar";

afterEach(() => {
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
});

describe("course links", () => {
  it("search Coursera by the English skill name, so Vietnamese skills still find courses", () => {
    expect(courseUrl("tiếng anh")).toBe("https://www.coursera.org/search?query=English");
    expect(courseUrl("power bi")).toBe("https://www.coursera.org/search?query=power%20bi");
  });
});

describe("ShareBar", () => {
  it("copies a numbered shortlist with score, place, salary and a link per job", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(
      <ShareBar
        heading="My Sortivra matches"
        items={[{ job_id: "VN-1", title: "Data Analyst", location: "hà nội", salary: "10.0 - 15.0 triệu", score: 0.874 }]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Copy list" }));
    const text = writeText.mock.calls[0][0] as string;
    expect(text.split("\n")[0]).toBe("My Sortivra matches");
    expect(text).toContain("1. Data Analyst · 87% match · Hanoi · 10–15M VND");
    expect(text).toContain(`${window.location.origin}/jobs/VN-1`);
    expect(await screen.findByRole("status")).toHaveTextContent("Copied");
  });

  it("opens the print dialog for Save as PDF", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<ShareBar heading="x" items={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Save as PDF" }));
    expect(print).toHaveBeenCalledOnce();
  });
});

describe("MatchFeedback", () => {
  it("sends one vote per run and job, shows it pressed, and remembers it in this tab", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const { unmount } = render(<MatchFeedback runId="run-1" jobId="VN-1" />);
    await userEvent.click(screen.getByRole("button", { name: "Yes" }));
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toMatch(/\/feedback$/);
    expect(JSON.parse(init.body)).toEqual({ run_id: "run-1", job_id: "VN-1", useful: true });
    expect(screen.getByRole("button", { name: "Yes" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Thanks");
    unmount();
    render(<MatchFeedback runId="run-1" jobId="VN-1" />);
    expect(screen.getByRole("button", { name: "Yes" })).toHaveAttribute("aria-pressed", "true");
  });

  it("undoes the choice and says so when the vote cannot be sent", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    render(<MatchFeedback runId="run-2" jobId="VN-1" />);
    await userEvent.click(screen.getByRole("button", { name: "No" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Couldn't send"));
    expect(screen.getByRole("button", { name: "No" })).toHaveAttribute("aria-pressed", "false");
  });
});
