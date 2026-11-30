# VietJobs Dataset Audit

- Source: `VietJobs.csv`
- Rows: 48,092
- Encoding: UTF-8
- Licence: MIT (VinNLP, 2025; verified from source repository)

## Fields

| Field | Non-empty rows |
| --- | ---: |
| `job_title` | 48092 |
| `location` | 48092 |
| `country` | 48092 |
| `qualifications` | 47722 |
| `technical_skills` | 41655 |
| `soft_skills` | 45451 |
| `languages_required` | 12296 |
| `experience_required` | 48092 |
| `salary` | 48092 |
| `contract_type` | 48092 |
| `working_hours` | 43110 |
| `benefits` | 48053 |
| `description` | 48092 |
| `requirements_text` | 48083 |
| `category` | 48092 |
| `salary_min` | 48092 |
| `salary_max` | 48092 |
| `salary_avg` | 48092 |

## Sortivra Mapping

| Canonical field | VietJobs source |
| --- | --- |
| `job_id`, `source_id` | deterministic `VN-{row_number:05d}` because the source has no ID |
| `title` | `job_title` |
| `location` | `location`, `country` |
| `skills` | `technical_skills`, `soft_skills`, `languages_required` |
| `experience_min` | extracted from `experience_required` |
| `salary_*` | numeric `salary_min`, `salary_max`; source `salary` retained for display |
| `employment_type` | `contract_type` |
| `requirements` | `requirements_text` |
| `description`, `category` | same-name source fields |
