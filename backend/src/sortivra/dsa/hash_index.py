"""Hash-based indexes required by F1 and F3."""

from sortivra.domain.models import Job


class JobHashIndex:
    def __init__(self) -> None:
        self._jobs: dict[str, Job] = {}

    def add(self, job: Job) -> None:
        """Store a job by ID in expected O(1) time and O(1) additional space."""
        self._jobs[job.job_id] = job

    def get(self, job_id: str) -> Job | None:
        """Find a job by ID in expected O(1) time and O(1) space."""
        return self._jobs.get(job_id)


def skill_overlap(candidate: frozenset[str], job: frozenset[str]) -> tuple[frozenset[str], frozenset[str]]:
    """Return matched and missing skills in O(min(a,b)) expected time and O(a+b) space."""
    return candidate.intersection(job), job.difference(candidate)
