#!/usr/bin/env python3
"""Build the manual test pack (user acceptance testing) from one list of test cases.

Writes docs/testing/test-cases.md (for GitHub) and docs/testing/test-pack.html (print-ready; the PDF is printed
from it with `node scripts/print_test_pack.mjs`). Edit the cases here, never in the outputs.
"""

from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "testing"
APP = "http://localhost:5173"

TESTERS = [
    (
        "A",
        "English interface, laptop",
        "Alex: UK graduate looking for a first data role",
        "docs/testing/test-data/cv-en-graduate-data-analyst.txt",
    ),
    (
        "B",
        "Vietnamese interface (Tiếng Việt), laptop + own phone",
        "Mai: Vietnamese accounting graduate",
        "docs/testing/test-data/cv-vi-sinh-vien-ke-toan.txt",
    ),
]

# (id, area, title, steps, expected, priority, who)   who: "A+B" both testers, "A" or "B" one tester
CASES: list[tuple[str, str, str, str, str, str, str]] = [
    # --- Landing and language
    (
        "TC-01",
        "Landing",
        "Home page loads",
        f"Open {APP} in Chrome.",
        "Within about 3 s the page shows the Sortivra header, the headline “Your first job, matched to what you can already do”, a graduate photo and a Find my matches button. Scroll down: the job counts, industries and FAQ appear. "
        "No error message.",
        "High",
        "A+B",
    ),
    (
        "TC-02",
        "Language",
        "Switch language from the header",
        "Click the EN/VI button (top right, globe icon). Choose the other language.",
        "All page text changes language at once, without the page reloading. The button now shows the new language.",
        "High",
        "A+B",
    ),
    (
        "TC-03",
        "Language",
        "Language choice is remembered",
        "After TC-02, press F5 to refresh, then open How it works and Saved.",
        "The chosen language stays on every page and after the refresh.",
        "High",
        "A+B",
    ),
    (
        "TC-04",
        "Language",
        "Switch language on a phone",
        "On a phone (or a narrow browser window), open the menu (☰) and switch language there.",
        "The menu has the language switcher; the page switches language and stays usable.",
        "Medium",
        "B",
    ),
    # --- Profile
    (
        "TC-05",
        "Profile",
        "Upload a CV",
        "Click Start. Upload your tester’s sample CV (see the tester page) with “Choose a file” or by dragging it in.",
        "The app says it found skills (e.g. “Found 9 skills…”) and shows them as chips. Wrong chips can be removed with ×.",
        "High",
        "A+B",
    ),
    (
        "TC-06",
        "Profile",
        "Reject a wrong file type",
        "On step 1, upload any image file (.png or .jpg).",
        "A clear message: “Use a PDF, DOCX or TXT file.” The skills already entered are still there.",
        "Medium",
        "A",
    ),
    (
        "TC-07",
        "Profile",
        "Type skills with suggestions",
        "Type “pyt” in the skills box and pick “python” from the list. Then paste “sql, excel, git” and press Enter.",
        "Suggestions appear while typing; the pasted list becomes three separate chips.",
        "High",
        "A+B",
    ),
    (
        "TC-08",
        "Profile",
        "Cannot search with an empty profile",
        "Remove all skill chips. Go to step 3 without adding a target role and click “Show my matches”.",
        "The app does not search. It explains that at least one skill or one target role is needed.",
        "High",
        "A",
    ),
    (
        "TC-09",
        "Profile",
        "Experience, roles and summary",
        "On step 2 set years of experience (0 for a graduate), add a target role from the suggestions "
        "(A: “Data Analyst”, B: “Kế toán”), and write a one-sentence summary.",
        "The slider value is shown; role suggestions come from real job titles; Next works.",
        "High",
        "A+B",
    ),
    (
        "TC-10",
        "Profile",
        "Preferences and privacy default",
        "On step 3 pick a city (A: none, B: Hà Nội), a work mode, and Top 10. Look at “Store my profile on the server”.",
        "The storage box is unticked by default. Clicking “Show my matches” starts the search.",
        "High",
        "A+B",
    ),
    # --- Matching and results
    (
        "TC-11",
        "Results",
        "Matching screen and speed",
        "After TC-10, watch the matching screen until the results page opens.",
        "An animated matching screen, then the results. The heading reads like “Top 10 of N jobs checked in X ms”; "
        "X is under 1000 ms.",
        "High",
        "A+B",
    ),
    (
        "TC-12",
        "Results",
        "Ranked cards make sense",
        "Read the first five cards.",
        "Cards are numbered #1, #2… with the score circle highest first. Each card shows matched skills (green) and "
        "missing skills (amber). The jobs fit the profile (A: data roles, B: accounting roles).",
        "High",
        "A+B",
    ),
    (
        "TC-13",
        "Results",
        "Change how many results",
        "Use the Show box at the top to pick Top 5, then Top 20.",
        "The list updates to 5, then 20 cards (or fewer, with a note, if fewer jobs matched).",
        "Medium",
        "A",
    ),
    (
        "TC-14",
        "Filters",
        "Filter by category and city",
        "In Filters tick one category and one city. Then remove one filter chip with ×, then click “Clear all”.",
        "Results update after each change; active filters show as chips above the panel; Clear all removes them all.",
        "High",
        "A+B",
    ),
    (
        "TC-15",
        "Filters",
        "City search ignores accents",
        "In the city search box type “da nang” (no accents).",
        "“Da Nang” / “Đà Nẵng” appears in the list.",
        "Medium",
        "B",
    ),
    (
        "TC-16",
        "Filters",
        "Salary range",
        "Enter Min 10 and Max 20 (million VND) and click outside the box.",
        "Only jobs with a stated salary in range remain; a salary chip appears.",
        "Medium",
        "A",
    ),
    (
        "TC-17",
        "Graduates",
        "Graduate mode",
        "Tick “Open to graduates only” (first box in Filters).",
        "Every card now shows the “Open to graduates” badge; an “Open to graduates” chip appears.",
        "High",
        "A+B",
    ),
    (
        "TC-18",
        "Graduates",
        "What to learn next",
        "Look at the “What to learn next” panel above the cards, with and without graduate mode.",
        "Up to 5 skills you do not have, each with how many matching jobs ask for it. No personality traits "
        "(e.g. “honest”, “careful”). The list changes when filters change.",
        "High",
        "A+B",
    ),
    (
        "TC-19",
        "Results",
        "No matches",
        "Combine filters that cannot match (e.g. a small city + salary Min 200).",
        "A friendly “No jobs matched…” message with a “Clear filters” button that brings results back.",
        "Medium",
        "B",
    ),
    # --- Job detail
    (
        "TC-20",
        "Job detail",
        "Open a job",
        "Click the title of result #1.",
        "A panel opens with the title, location, salary, “Why it ranks here” bars, skills you have / to learn, "
        "description and requirements. In English, job titles and skill names are in English (hover one to see the "
        "Vietnamese original); in Vietnamese they are in Vietnamese. Tool names like python or excel stay as written.",
        "High",
        "A+B",
    ),
    (
        "TC-21",
        "Job detail",
        "Translate an ad (English interface)",
        "In English, on a job written in Vietnamese, click “Translate to English” under Requirements. Then “Show original”.",
        "After a few seconds the text is in English, labelled “Machine-translated to English” with a warning note. "
        "Show original brings the Vietnamese back. (In Vietnamese the button is not shown.)",
        "Medium",
        "A",
    ),
    (
        "TC-22",
        "Job detail",
        "Close the panel",
        "Press Escape. Open another job and click Close.",
        "The panel closes both ways and you are back on the same place in the results.",
        "Medium",
        "A+B",
    ),
    (
        "TC-23",
        "Saved",
        "Save jobs",
        "Click the bookmark on two cards. Open Saved (header). Refresh. Remove one.",
        "Both jobs are listed, they survive the refresh, and the removed one disappears.",
        "Medium",
        "A+B",
    ),
    # --- Other pages
    (
        "TC-24",
        "Pages",
        "How it works",
        "Open How it works.",
        "Five score parts are shown; their percentages add up to 100%.",
        "Low",
        "B",
    ),
    (
        "TC-25",
        "Pages",
        "Speed & algorithms (footer)",
        "Scroll to the bottom of any page and open “Speed & algorithms” in the footer.",
        "Speed and correctness figures/charts for the search algorithms are shown.",
        "Low",
        "A",
    ),
    (
        "TC-26",
        "Pages",
        "Unknown address",
        f"Open {APP}/this-page-does-not-exist",
        "A “not found” page with a button back to the start; no blank page.",
        "Low",
        "B",
    ),
    # --- Quality
    (
        "TC-27",
        "Accessibility",
        "Keyboard only",
        "Without the mouse: Tab to Start, fill the profile and get results using Tab, Enter, Space and arrow keys. "
        "Open the language menu, move with arrows, close with Escape.",
        "Everything can be reached; a visible yellow focus outline shows where you are.",
        "Medium",
        "A",
    ),
    (
        "TC-28",
        "Mobile",
        "Phone layout",
        "On a phone, do TC-05 → TC-14 quickly.",
        "No sideways scrolling; text readable; Filters opens as a sheet from the bottom.",
        "High",
        "B",
    ),
    (
        "TC-29",
        "Robustness",
        "Server unavailable",
        "Operator stops the API (Ctrl+C). Tester changes a filter. Operator restarts it; tester clicks Try again.",
        "A friendly error with “Try again”, not a crash; after the restart, Try again shows results.",
        "Medium",
        "A",
    ),
    (
        "TC-30",
        "Results",
        "What to learn next: course links",
        "On the results page, in “What to learn next”, click “Find a course” next to one skill.",
        "A new tab opens a Coursera search for that skill (in English, even for a Vietnamese skill such as “tiếng anh”). "
        "The Sortivra tab stays open.",
        "Low",
        "A",
    ),
    (
        "TC-31",
        "Results",
        "Copy the list and save it as a PDF",
        "Click “Copy list” and paste into Notes or a message. Then click “Save as PDF” and look at the print preview.",
        "The paste is a numbered list with each job's title, match %, city, salary and a link. The print preview shows "
        "only the shortlist: no menu, filters or buttons.",
        "Medium",
        "A+B",
    ),
    (
        "TC-32",
        "Results",
        "Rate a match",
        "Under a job card, answer “Useful match?” with Yes or No. Then change your answer.",
        "The chosen button turns dark green and “Thanks for the feedback.” appears. Changing the answer moves the "
        "highlight; clicking the buttons does not open the job.",
        "Medium",
        "A+B",
    ),
    (
        "TC-33",
        "Overall",
        "First impressions",
        "Answer the short feedback form at the end of this pack.",
        "Form completed.",
        "High",
        "A+B",
    ),
]

FEEDBACK = [
    "It was easy to build my profile.",
    "The top results fit what I am looking for.",
    "I understood why each job was ranked where it was.",
    "“What to learn next” would help me plan my learning.",
    "I would use Sortivra in my real job search.",
]


def markdown() -> str:
    lines = [
        "# Sortivra: manual test cases (user acceptance testing)",
        "",
        "Generated by `scripts/make_test_pack.py`; edit the cases there. Printable pack: `test-pack.pdf`.",
        "",
        "## Testers",
        "",
        "| Tester | Setup | Persona | Sample CV |",
        "| --- | --- | --- | --- |",
        *[f"| {t} | {setup} | {persona} | `{cv}` |" for t, setup, persona, cv in TESTERS],
        "",
        "## Cases",
        "",
        "| ID | Area | Test | Steps | Expected result | Priority | Tester |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    lines += [f"| {i} | {a} | {t} | {s} | {e} | {p} | {w} |" for i, a, t, s, e, p, w in CASES]
    lines += ["", "## Feedback (1 = strongly disagree, 5 = strongly agree)", ""]
    lines += [f"{n}. {q}" for n, q in enumerate(FEEDBACK, 1)]
    return "\n".join(lines) + "\n"


CSS = """
@page { size: A4 landscape; margin: 12mm; }
* { box-sizing: border-box; }
body { font-family: "DM Sans", "Segoe UI", Arial, sans-serif; color: #164a41; font-size: 10pt; margin: 0; }
h1 { font-size: 20pt; margin: 0 0 4mm; } h2 { font-size: 14pt; margin: 6mm 0 3mm; } p, li { line-height: 1.45; }
.sheet { page-break-after: always; } .sheet:last-child { page-break-after: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #9dc88d; padding: 2mm; vertical-align: top; text-align: left; }
th { background: #164a41; color: #fff; font-size: 9pt; }
tr { page-break-inside: avoid; }
.id { font-weight: 700; white-space: nowrap; } .small { font-size: 8.5pt; color: #4d774e; }
.box { display: inline-block; width: 4mm; height: 4mm; border: 1px solid #164a41; margin-right: 1mm; vertical-align: -0.6mm; }
.fill { height: 8mm; border-bottom: 1px solid #9dc88d; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
.card { border: 1px solid #9dc88d; border-radius: 3mm; padding: 4mm; }
.tag { background: #f1b24a; padding: 0.5mm 2mm; border-radius: 2mm; font-weight: 700; }
"""


def tester_sheets(letter: str, setup: str, persona: str, cv: str) -> str:
    rows = "".join(
        f"<tr><td class='id'>{i}</td><td><b>{escape(t)}</b><div class='small'>{escape(a)} · {p}</div></td>"
        f"<td>{escape(s)}</td><td>{escape(e)}</td>"
        "<td style='white-space:nowrap'><span class='box'></span>Pass<br><span class='box'></span>Fail<br>"
        "<span class='box'></span>Blocked</td><td style='width:22%'></td></tr>"
        for i, a, t, s, e, p, w in CASES
        if letter in w
    )
    count = sum(letter in w for *_, w in CASES)
    return f"""
<section class="sheet">
  <h1>Sortivra test sheet · Tester {letter}</h1>
  <div class="grid">
    <div class="card"><b>Setup:</b> {escape(setup)}<br><b>Persona:</b> {escape(persona)}<br>
      <b>Sample CV:</b> {escape(cv)}<br><b>App:</b> {APP} · Chrome · {count} test cases</div>
    <div class="card">Tester name: <div class="fill"></div>Date / time: <div class="fill"></div>
      Device and browser: <div class="fill"></div></div>
  </div>
  <p class="small">For each case: do the steps, compare with the expected result, tick one box. If it is not exactly as
  expected, tick Fail and write what you saw in Notes (a screenshot helps). Blocked = could not be run.</p>
  <table><thead><tr><th>ID</th><th style="width:15%">Test</th><th style="width:24%">Steps</th>
  <th style="width:27%">Expected result</th><th>Result</th><th>Notes / what actually happened</th></tr></thead>
  <tbody>{rows}</tbody></table>
  <h2>Feedback (circle one: 1 = strongly disagree, 5 = strongly agree)</h2>
  <table><tbody>{"".join(f"<tr><td>{n}. {escape(q)}</td><td style='width:30%'>1 &nbsp; 2 &nbsp; 3 &nbsp; 4 &nbsp; 5</td></tr>" for n, q in enumerate(FEEDBACK, 1))}
  <tr><td colspan="2">What was the most useful thing? What was confusing or missing?<div class="fill"></div><div class="fill"></div><div class="fill"></div></td></tr>
  </tbody></table>
  <p>Signature: ______________________________</p>
</section>"""


def html() -> str:
    defect_rows = "".join(
        f"<tr><td>D-{n:02d}</td><td></td><td></td><td></td><td></td><td></td></tr>" for n in range(1, 9)
    )
    summary_rows = "".join(
        f"<tr><td>Tester {t}</td><td>{sum(t in w for *_, w in CASES)}</td><td></td><td></td><td></td></tr>"
        for t, *_ in TESTERS
    )
    intro = f"""
<section class="sheet">
  <h1>Sortivra · User acceptance test pack</h1>
  <p><b>Purpose:</b> check, with real users, that Sortivra does what it promises for fresh graduates in Vietnam and the UK:
  build a profile, get ranked jobs in under a second, understand why, and see what to learn next, in English or Vietnamese.</p>
  <div class="grid">
    <div class="card"><h2>Before the session (operator)</h2><ol>
      <li>Start the app (<code>make run</code> and <code>make web</code>); open {APP}.</li>
      <li>Copy the two sample CVs to the test laptop (docs/testing/test-data/).</li>
      <li>Clear the browser data for localhost (fresh start) and set the language the tester should start in.</li>
      <li>Start a screen recording with the microphone on (ask the tester first).</li>
    </ol></div>
    <div class="card"><h2>During the session</h2><ol>
      <li>Give the tester their own sheet; let them read each step aloud and do it themselves.</li>
      <li>Do not help unless they are stuck for more than a minute; note where they hesitated.</li>
      <li>TC-29 needs the operator to stop and restart the API.</li>
      <li>Every Fail goes into the defect log below with the TC number.</li>
    </ol></div>
  </div>
  <h2>Summary (fill in after both sessions)</h2>
  <table><thead><tr><th>Tester</th><th>Cases</th><th>Passed</th><th>Failed</th><th>Blocked</th></tr></thead>
  <tbody>{summary_rows}</tbody></table>
</section>
<section class="sheet">
  <h1>Defect log</h1>
  <p class="small">Severity: Critical (cannot continue) · Major (wrong result) · Minor (cosmetic). Status: Open → Fixed (commit) → Re-tested.</p>
  <table><thead><tr><th>Defect</th><th>Test case</th><th style="width:35%">What happened (steps to reproduce)</th>
  <th>Severity</th><th>Status</th><th>Fixed in / re-tested by</th></tr></thead><tbody>{defect_rows}</tbody></table>
</section>"""
    sheets = "".join(tester_sheets(*t) for t in TESTERS)
    return f"<!doctype html><html lang='en'><head><meta charset='utf-8'><title>Sortivra test pack</title><style>{CSS}</style></head><body>{intro}{sheets}</body></html>"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "test-cases.md").write_text(markdown())
    (OUT / "test-pack.html").write_text(html())
    print(f"{len(CASES)} cases -> {OUT / 'test-cases.md'}, {OUT / 'test-pack.html'}")


if __name__ == "__main__":
    main()
