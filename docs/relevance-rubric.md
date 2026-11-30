# Relevance rubric (PRD 13.3)

Label each candidate job in `data/evaluation/relevance_set.json` for the profile it is listed under.
Judge from the profile's skills, experience and target role against the job's title, skills and description.
The `seed_job_id` only produced the profile's skills; it is **not** automatically relevant.

| Label | Meaning | Test |
| --- | --- | --- |
| 2 | Relevant | The job's core duties use the profile's main skills, the seniority fits (profile years within about 1 year of the stated requirement), and the profile would reasonably apply. |
| 1 | Partially relevant | Some listed skills overlap, or the role is adjacent (same field, different function), or seniority is clearly off. |
| 0 | Not relevant | Overlap is incidental (for example only generic soft skills such as "teamwork") or the field is unrelated. |

Rules: label without looking at Sortivra's score; two passes on a sample of profiles to check consistency; record the labeller and date in this file when done.
Limits to state in the report: only the pooled top-15 candidates are labelled, so recall is measured against labelled-relevant jobs only, and labels come from a single annotator.

## Labelling record (2026-11-29)

- P01 to P07 (first five candidates of P07 onward, up to the first 100 pairs): labelled by the author with the rubric above.
- P07 (remaining), P08 to P20 and the AI/data profiles P21 to P23: labelled by Claude (AI assistant), imitating the author's
  pattern: 2 = same job title or same core duties with matching skills; 1 = same field or a shared hard skill (tool, language,
  software) with a different function or seniority; 0 = only generic soft skills overlap, or an unrelated field.
  The labels were written from the job title and skills only, without looking at Sortivra's scores.
- Limits: one annotator pattern, no second pass, and the candidate pool is the system's own top 15, so recall is measured against
  the labelled pool only. The author should spot-check a sample before quoting the numbers as final.
