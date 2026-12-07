"""Entry-level ("open to graduates") detection from stored job fields only."""

from sortivra.domain.models import Job

ENTRY_MAX_YEARS = 1.0
_TITLE_MARKERS = ("intern", "fresher", "junior", "graduate", "thực tập", "mới tốt nghiệp", "mới ra trường", "sinh viên")
_TYPE_MARKERS = ("thực tập", "intern")


def is_entry_level(job: Job) -> bool:
    """True when the ad asks for at most one year, is an internship, or says fresher/junior/graduate. O(len(title)).

    Ads that state no experience requirement are NOT counted: unknown is not the same as "open to graduates".
    """
    if job.experience_min is not None and job.experience_min <= ENTRY_MAX_YEARS:
        return True
    kind = (job.employment_type or "").casefold()
    if any(marker in kind for marker in _TYPE_MARKERS):
        return True
    title = job.title.casefold()
    return any(marker in title for marker in _TITLE_MARKERS)
