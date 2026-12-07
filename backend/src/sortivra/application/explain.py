"""Explanation assembly from stored scoring features only (no generative text)."""

from sortivra.application.scoring import ScoreComponents
from sortivra.domain.levels import is_entry_level
from sortivra.domain.models import CandidateProfile, Job
from sortivra.dsa.hash_index import skill_overlap


def explain(rank: int, profile: CandidateProfile, job: Job, scores: ScoreComponents) -> dict[str, object]:
    """Build a response explanation in O(s) time and O(s) space."""
    matched, missing = skill_overlap(profile.skills, job.skills)
    return {
        "rank": rank,
        "job_id": job.job_id,
        "title": job.title,
        "company": job.company,
        "location": job.location,
        "salary": job.salary_text or "Not stated",
        "employment_type": job.employment_type,
        "entry_level": is_entry_level(job),
        "total_score": round(scores.total, 6),
        "breakdown": {
            "skill": round(scores.skill, 6),
            "semantic": round(scores.semantic, 6),
            "experience": round(scores.experience, 6),
            "role": round(scores.role, 6),
            "location": round(scores.location, 6),
        },
        "matched_skills": sorted(matched),
        "missing_skills": sorted(missing),
        "skills_missing": scores.skills_missing,
    }
