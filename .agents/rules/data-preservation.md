# QUY TẮC BẢO TOÀN DỮ LIỆU VĨNH VIỄN (ZERO DATA LOSS GUARANTEE)

> **BẮT BUỘC 100% CHO MỌI PHIÊN NÂNG CẤP, CHỈNH SỬA CODE, DEPLOY VÀ CẬP NHẬT FIRESTORE TRÊN `unihubhg` & `unihub-admin`.**

## 7 Nguyên tắc bất di bất dịch

1. **Tiến hóa Schema CHỈ BỔ SUNG (Additive-Only Schema Evolution)**:
   - Khi nâng cấp tính năng, CHỈ được thêm trường tùy chọn mới (`newField?: Type`) hoặc collection mới.
   - TUYỆT ĐỐI KHÔNG đổi tên, xóa bỏ, hoặc thay đổi cấu trúc/định dạng Document ID của các collection hiện có (`students`, `users`, `results`, `subjectGradeSheets`, `creditEnrollments`, `classCongresses`, `serviceRequests`, `residencyRecords`, v.v.) nếu không có lớp đọc tương thích ngược (backward-compatible read adapter).

2. **Bắt buộc ghi non-destructive `{ merge: true }`**:
   - Mọi lệnh `setDoc(...)` và `batch.set(...)` lên Firestore PHẢI truyền `{ merge: true }` để không bao giờ xóa mất các trường dữ liệu cũ hoặc trường mới do phiên bản khác vừa ghi.

3. **Cấm tự động ghi đè dữ liệu thật bằng dữ liệu mẫu (`SEED_*`)**:
   - Mọi cơ chế khởi tạo baseline/seed CHỈ được phép thêm bản ghi khi `!docSnap.exists()` hoặc khi collection hoàn toàn rỗng (lần cài đặt đầu tiên).
   - TUYỆT ĐỐI KHÔNG ghi đè sinh viên, tài khoản, bảng điểm, điểm rèn luyện đã tồn tại trên Cloud.

4. **Cấm tự động xóa ngầm dữ liệu lịch sử (No Silent Auto-Purge)**:
   - KHÔNG BAO GIỜ chạy `deleteDoc` tự động trong background đối với dữ liệu lịch sử (`activities`, `announcements`, `results`, `subjectGradeSheets`, `attendance`, `serviceRequests`...). Mọi dữ liệu hết hạn chỉ được gắn trạng thái lưu trữ (`ENDED` / `ARCHIVED`) hoặc chuyển vào `recycleBin`.

5. **Tương thích ngược `firestore.rules`**:
   - Trước khi `firebase deploy --only firestore:rules`, phải kiểm tra kỹ không khóa quyền đọc/ghi của các tài liệu đang tồn tại (ví dụ: không bắt buộc trường mới mà các tài liệu cũ chưa có).

6. **Cập nhật đồng bộ Danh mục Sao lưu Toàn vẹn (Full JSON Backup)**:
   - Mỗi khi thêm một collection Firestore mới, PHẢI bổ sung ngay collection đó vào:
     1. `DataBackupRestoreModal.tsx` và `restoreAllDataBackup` + `saveToFirestore` trong `src/state.tsx`
     2. `FULL_BACKUP_COLLECTIONS` trong `unihub-admin/src/App.tsx`

7. **Tách biệt Mã nguồn (Vercel) & Dữ liệu (Firebase Firestore `unihubhg-tnu`)**:
   - Deploy bản nâng cấp lên GitHub/Vercel CHỈ cập nhật giao diện tĩnh; dữ liệu thật nằm độc lập trên Firebase Firestore & Firebase Auth.
   - `localStorage` chỉ là bộ đệm hiển thị nhanh — KHÔNG BAO GIỜ lấy mảng rỗng cục bộ ghi đè lên dữ liệu Cloud.
