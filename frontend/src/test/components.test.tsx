import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { JobCard, SkillChips } from "../components/JobCard";
import { ScoreRing } from "../components/ScoreRing";

describe("ScoreRing", () => {
  it("announces the score as a percentage", () => {
    render(<ScoreRing score={0.87} />);
    expect(screen.getByRole("img", { name: "Match score 87 percent" })).toBeInTheDocument();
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
});

describe("JobCard", () => {
  it("links to the job with the run id and shows the rank", () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <JobCard
          runId="run-1"
          result={{
            rank: 2,
            job_id: "VN-1",
            title: "Data Engineer",
            company: null,
            location: "hà nội",
            salary: "Not stated",
            employment_type: "Toàn thời gian",
            total_score: 0.61,
            breakdown: { skill: 0.3, semantic: 0.8, experience: 1, role: 1, location: 0.5 },
            matched_skills: ["python"],
            missing_skills: ["aws"],
            skills_missing: false,
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Data Engineer" })).toHaveAttribute("href", "/jobs/VN-1?run=run-1");
    expect(screen.getByLabelText("Rank 2")).toBeInTheDocument();
    expect(screen.getByText("Salary not stated")).toBeInTheDocument();
  });
});
