import { render, screen } from "@testing-library/react";
import i18n from "i18next";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { JobCard, SkillChips } from "../components/JobCard";
import { LearnNext } from "../components/LearnNext";
import { ScoreRing } from "../components/ScoreRing";

const result = {
  rank: 2,
  job_id: "VN-1",
  title: "Kỹ sư phần mềm",
  company: null,
  location: "hà nội",
  salary: "30.0 - 40.0 triệu",
  employment_type: "Toàn thời gian",
  entry_level: true,
  total_score: 0.61,
  breakdown: { skill: 0.3, semantic: 0.8, experience: 1, role: 1, location: 0.5 },
  matched_skills: ["python"],
  missing_skills: ["aws"],
  skills_missing: false,
};

const card = () =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <JobCard runId="run-1" result={result} />
    </MemoryRouter>,
  );

describe("ScoreRing", () => {
  it("announces the score as a percentage, in the active language", async () => {
    const { rerender } = render(<ScoreRing score={0.87} />);
    expect(screen.getByRole("img", { name: "Match score 87 percent" })).toBeInTheDocument();
    await i18n.changeLanguage("vi");
    rerender(<ScoreRing score={0.87} />);
    expect(screen.getByRole("img", { name: "Điểm phù hợp 87 phần trăm" })).toBeInTheDocument();
  });
});

describe("SkillChips", () => {
  it("shows four chips then +N, keeping one missing skill visible", () => {
    render(<SkillChips matched={["a", "b", "c", "d", "e"]} missing={["x", "y"]} />);
    const chips = screen.getAllByRole("listitem");
    expect(chips).toHaveLength(5);
    expect(chips[3]).toHaveTextContent("x");
    expect(chips[4]).toHaveTextContent("+3");
  });

  it("marks skill chips translate=no so page translators leave them alone", () => {
    render(<SkillChips matched={["python"]} missing={[]} />);
    expect(screen.getByText("python").closest("li")).toHaveAttribute("translate", "no");
  });
});

describe("JobCard", () => {
  it("links to the job with the run id, tags the Vietnamese title, and labels data in English", () => {
    card();
    const link = screen.getByRole("link", { name: "Kỹ sư phần mềm" });
    expect(link).toHaveAttribute("href", "/jobs/VN-1?run=run-1");
    expect(screen.getByText("Kỹ sư phần mềm")).toHaveAttribute("lang", "vi"); // no English label known: shown as written, tagged vi
    expect(screen.getByLabelText("Rank 2")).toBeInTheDocument();
    expect(screen.getByText("Hanoi")).toBeInTheDocument();
    expect(screen.getByText("Full-time")).toBeInTheDocument();
    expect(screen.getByText("30–40M VND")).toBeInTheDocument();
  });

  it("switches every label to Vietnamese without re-rendering from outside", async () => {
    const view = card();
    await i18n.changeLanguage("vi");
    view.rerender(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <JobCard runId="run-1" result={result} />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText("Hạng 2")).toBeInTheDocument();
    expect(screen.getByText("Hà Nội")).toBeInTheDocument();
    expect(screen.getByText("Toàn thời gian")).toBeInTheDocument();
    expect(screen.getByText("30–40 triệu VND")).toBeInTheDocument();
  });

  it("does not repeat 'company not named' on every card", () => {
    card();
    expect(screen.queryByText(/company not named/i)).not.toBeInTheDocument();
  });
});

describe("Graduate badge and LearnNext", () => {
  it("shows the graduate badge on entry-level cards", async () => {
    await i18n.changeLanguage("en");
    card();
    expect(screen.getByText("Open to graduates")).toBeInTheDocument();
  });

  it("ranks missing skills with plural-aware counts in both languages", async () => {
    await i18n.changeLanguage("en");
    const rows = [
      { skill: "airflow", jobs: 412, unlocks: 37, pool_size: 1203 },
      { skill: "docker", jobs: 1, unlocks: 0, pool_size: 1203 },
    ];
    const { rerender } = render(<LearnNext rows={rows} pool={1203} />);
    expect(screen.getByRole("heading", { name: "What to learn next" })).toBeInTheDocument();
    expect(screen.getByText("Asked for in 412 jobs")).toBeInTheDocument();
    expect(screen.getByText("37 jobs need only this skill from you")).toBeInTheDocument();
    expect(screen.getByText("Asked for in 1 job")).toBeInTheDocument();
    rerender(<LearnNext rows={[{ skill: "tiếng anh", jobs: 5, unlocks: 0, pool_size: 9 }]} pool={9} />);
    expect(screen.getByText("English")).toBeInTheDocument(); // Vietnamese skill names get an English label
    rerender(<LearnNext rows={rows} pool={1203} />);
    await i18n.changeLanguage("vi");
    rerender(<LearnNext rows={rows} pool={1203} />);
    expect(screen.getByRole("heading", { name: "Nên học gì tiếp theo" })).toBeInTheDocument();
    expect(screen.getByText("37 việc làm chỉ còn thiếu kỹ năng này")).toBeInTheDocument();
    await i18n.changeLanguage("en");
  });
});
