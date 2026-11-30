# Vietnamese UI glossary (DRAFT: needs native-speaker review)

The Vietnamese in `frontend/src/i18n/locales/vi/*.json` was written by an AI assistant (Claude), not by a native speaker.
It follows the glossary below and addresses the user neutrally and politely as "bạn". **A native speaker should review it before
the interface is shown to real users**; the terms marked ⚠ are the ones most worth a second opinion.

| English | Vietnamese |
| --- | --- |
| Job(s) | Việc làm |
| Skills | Kỹ năng |
| Matched skills | Kỹ năng phù hợp |
| Missing skills / Skills to learn | Kỹ năng còn thiếu / Kỹ năng cần học |
| Match score | Điểm phù hợp |
| Find my matches | Tìm việc phù hợp với tôi |
| How it works | Cách hoạt động |
| Insights | Phân tích |
| Saved | Đã lưu |
| Start | Bắt đầu |
| Filters | Bộ lọc |
| Clear all | Xóa tất cả |
| Category | Ngành nghề |
| Location | Địa điểm |
| Work mode | Hình thức làm việc |
| Employment type | Loại hợp đồng |
| Salary | Mức lương |
| Salary not stated | Chưa nêu mức lương |
| Company not named in the ad | Tin tuyển dụng không nêu tên công ty |
| Experience | Kinh nghiệm |
| Target roles | Vị trí mong muốn |
| Full-time / Part-time | Toàn thời gian / Bán thời gian |
| Remote / Hybrid / Onsite | Làm việc từ xa / Kết hợp / Tại văn phòng |

Terms added beyond your glossary (all ⚠ for review):

| English | Vietnamese | Note |
| --- | --- | --- |
| Meaning (semantic score) | Ngữ nghĩa | the 0.20 "semantic" component |
| Role (score component) | Vị trí | the 0.10 role component; same word as "Target roles" |
| Inverted index / min-heap / AVL tree / binary search | Chỉ mục đảo ngược / min-heap / cây AVL / tìm kiếm nhị phân | data-structure names; "min-heap", "heap", "Top-K" are kept in English, as Vietnamese CS courses do |
| Embedding | Mô hình nhúng / vector nhúng | |
| Internship | Thực tập | dataset value "thực tập" |
| Freelance / collaborator | Cộng tác viên | dataset value |
| Seasonal | Thời vụ | dataset value |
| Original ad in Vietnamese / English | Tin gốc bằng tiếng Việt / tiếng Anh | tag on ad text in the other language |
| Stay on this view | Giữ nguyên màn hình này | button on the matching screen |
| Narrowing the field | Đang thu hẹp chỉ mục | matching screen headline |
| Why it ranks here | Vì sao xếp hạng này | job detail |

Kept in English on purpose: the brand "Sortivra", technical tokens and skill names (Python, SQL, Airflow, AWS, Docker, …), and
"Top K" / "Top 10". Salary is shown as "25–40 triệu VND" in Vietnamese and "25–40M VND" in English.
