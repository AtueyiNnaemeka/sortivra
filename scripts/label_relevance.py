#!/usr/bin/env python3
"""Terminal tool to label data/evaluation/relevance_set.json by hand (rubric: docs/relevance-rubric.md).

Keys: 2 relevant, 1 partially relevant, 0 not relevant, s skip, b back, q save and quit.
Progress is saved after every label, so you can stop and resume at any time.
"""

import json
import sys
from pathlib import Path

PATH = Path(__file__).resolve().parents[1] / "data" / "evaluation" / "relevance_set.json"


def main() -> None:
    data = json.loads(PATH.read_text())
    todo = [(p, c) for p in data["profiles"] for c in p["candidates"] if c["label"] is None]
    print(
        f"{len(todo)} unlabelled candidates. Judge by the profile, not by the rank. Rubric: docs/relevance-rubric.md\n"
    )
    index = 0
    while 0 <= index < len(todo):
        profile, cand = todo[index]
        print(
            f"[{index + 1}/{len(todo)}] {profile['profile_id']}  role: {', '.join(profile['target_roles'])} | "
            f"{profile['experience_years']:.0f} yrs | skills: {', '.join(profile['skills'])}"
        )
        print(f"   JOB: {cand['title']}\n   skills: {', '.join(cand['skills'][:12])}")
        answer = input("   label (2/1/0, s, b, q)? ").strip().lower()
        if answer in {"0", "1", "2"}:
            cand["label"] = int(answer)
            PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False))
            index += 1
        elif answer == "s":
            index += 1
        elif answer == "b":
            index = max(0, index - 1)
        elif answer == "q":
            break
    print("saved. Run: python scripts/run_evaluation.py")


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        sys.exit(0)
