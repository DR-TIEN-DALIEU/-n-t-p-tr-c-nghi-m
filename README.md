# Ôn Thi Trắc Nghiệm (Bản GitHub Pages — Đã nâng cấp hoàn chỉnh)

Bản chuyển đổi thuần tĩnh (HTML / CSS / JS, không cần build) từ Chrome Extension `MyQuiz / thitracnghiem` để chạy trực tiếp trên **GitHub Pages**, tối ưu cho việc **bổ sung, kiểm tra lỗi tự động, bật/tắt hoặc xóa nguồn câu hỏi**.

## Cấu trúc thư mục

```text
├── .nojekyll                         # Tắt xử lý Jekyll trên GitHub Pages
├── .github/workflows/validate-data.yml  # Tự động kiểm tra dữ liệu mỗi khi push lên GitHub
├── tools/validate_data.py            # Script kiểm tra manifest.json & toàn bộ file câu hỏi
├── index.html                        # Giao diện chính, Sổ tay câu sai, Lịch sử & Quản lý nguồn
├── src/
│   ├── style.css                     # Giao diện responsive + Sáng/Tối
│   ├── app.js                        # Logic nạp nhiều nguồn động, IndexedDB, chấm điểm, đánh dấu câu
│   ├── xlsx.js                       # Nhập & tạo file mẫu Excel (.xlsx/.xls) offline
│   └── favicon.ico
├── data/
│   ├── manifest.json                 # ⭐ FILE DUY NHẤT để quản lý danh sách nguồn trên repo
│   ├── benh-hoc-noi-khoa-2018.json   # 7 chủ đề, 1.052 câu
│   ├── sinh-ly-hoc-2018.json         # 9 chủ đề, 729 câu
│   └── _template.json                # File mẫu JSON (hỗ trợ cả trường "explain" giải thích đáp án)
├── ecg/                              # Ôn tập ECG (tham khảo)
└── xq/                               # Ôn tập X-quang (tham khảo)
```

## Cách đưa lên GitHub Pages (chỉ mất 2 phút)

1. Tạo một repository mới trên GitHub (ví dụ `thitracnghiem`).
2. Upload toàn bộ file/thư mục bên trong `thitracnghiem-github` lên nhánh `main` (bao gồm cả `.github/` và `.nojekyll`).
3. Vào **Settings → Pages → Build and deployment**: chọn `Deploy from a branch`, nhánh `main`, thư mục `/ (root)` → **Save**.
4. Mở `https://<ten-tai-khoan>.github.io/thitracnghiem/`.

> Chạy thử trên máy cá nhân: `python3 -m http.server 8080` rồi mở `http://localhost:8080`.
> Kiểm tra dữ liệu trước khi commit: `python3 tools/validate_data.py`.

## Cách bổ sung hoặc xóa bỏ nguồn câu hỏi

### Cách 1: Quản lý trực tiếp trên GitHub (áp dụng cho mọi người dùng)
- **Thêm nguồn mới**: tải `data/_template.json` (hoặc nhấn **Mẫu Excel** trong app rồi nhập lại và bấm **Tải JSON**), upload file `.json` vào thư mục `data/`, rồi thêm 1 mục vào `"sources"` trong `data/manifest.json`.
- **Tạm ẩn nguồn**: đổi `"enabled": false` trong `data/manifest.json`.
- **Xóa hẳn nguồn**: xóa mục tương ứng trong `data/manifest.json` và xóa file `.json` trong `data/`.
- Mỗi lần push, **GitHub Actions** sẽ tự chạy `tools/validate_data.py` để báo ngay nếu có lỗi cú pháp JSON, thiếu file hoặc đáp án không khớp lựa chọn.

### Cách 2: Thêm / Bật tắt / Xóa nhanh ngay trên trình duyệt (**Quản lý nguồn**)
- **Lưu trữ IndexedDB**: không bị giới hạn 5 MB như `localStorage`, thoải mái lưu thêm nhiều bộ câu hỏi lớn.
- **Nhập JSON hoặc Excel (`.xlsx/.xls`)**: tự động kiểm tra và báo số câu hợp lệ / số câu lỗi.
- **Thêm từ URL Raw GitHub**: nạp trực tiếp bộ đề từ repo công khai khác.
- **Nút Copy JSON**: sao chép nhanh đoạn cấu hình để dán vào `data/manifest.json`.

## Định dạng JSON (hỗ trợ thêm trường giải thích `"explain"`)

```json
{
  "ma_chu_de": {
    "name": "Tên chủ đề hiển thị",
    "1": {
      "Q": "Nội dung câu hỏi?",
      "1": "Đáp án A",
      "2": "Đáp án B",
      "3": "Đáp án C",
      "4": "Đáp án D",
      "A": "A",
      "explain": "Giải thích ngắn gọn (tùy chọn, sẽ hiện sau khi trả lời hoặc nộp bài)."
    }
  }
}
```

## Tính năng học tập & nâng cấp đã hoàn thiện

- **Thi thử trộn nhiều nguồn** (`Thi thử trộn tất cả nguồn đang bật`) bên cạnh ôn tập, kiểm tra chủ đề và thi thử toàn nguồn.
- **Sổ tay câu đã làm sai**: tự động gom câu sai/bỏ trống sau mỗi bài kiểm tra hoặc thi thử; làm đúng lại sẽ tự rút khỏi sổ tay.
- **Lịch sử làm bài**: lưu 20 lần thi gần nhất (tên đề, điểm số, phần trăm, thời gian làm, ngày giờ).
- **Đánh dấu câu khó (`☆/★`)**: lọc riêng các câu đã đánh dấu, hiển thị chấm vàng trên bảng điều hướng số câu.
- **An toàn khi thi**: cảnh báo khi lỡ tay nhấn `Đóng` hoặc `ESC` lúc đang làm bài chưa nộp; phím tắt `/` mở nhanh ô tìm kiếm (đã debounce).
