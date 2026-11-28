import { UserRole } from "../types";

/**
 * Bộ từ điển thuật ngữ hành chính - giáo dục đại học thống nhất
 * cho Phân hiệu Đại học Thái Nguyên tại tỉnh Hà Giang (UniHubHG).
 */
export const INSTITUTION = {
  PARENT_UNIVERSITY: "Đại học Thái Nguyên",
  FULL_NAME: "Phân hiệu Đại học Thái Nguyên tại tỉnh Hà Giang",
  SHORT_NAME: "Phân hiệu ĐHTN tại tỉnh Hà Giang",
  UPPER_NAME: "PHÂN HIỆU ĐẠI HỌC THÁI NGUYÊN TẠI TỈNH HÀ GIANG",
  TRAINING_DEPT_FULL: "Phòng Đào tạo, Nghiên cứu khoa học và Hợp tác quốc tế",
  TRAINING_DEPT_SHORT: "Phòng Đào tạo - NCKH & HTQT",
  TRAINING_DEPT_UPPER: "PHÒNG ĐÀO TẠO, NCKH & HTQT",
  TRAINING_DEPT_HEAD_TITLE: "TRƯỞNG PHÒNG ĐÀO TẠO, NCKH & HTQT",
  STUDENT_AFFAIRS: "Phòng Công tác Học sinh - Sinh viên",
  DEFAULT_ADDRESS: "Tổ 16, Phường Nguyễn Trãi, TP. Hà Giang, Tỉnh Hà Giang",
  DEFAULT_EMAIL: "phhagiang@tnu.edu.vn",
  DEFAULT_PHONE: "0219.386.1234",
  DEFAULT_SIGNING_PLACE: "Hà Giang",
  PORTAL_NAME: "Hệ thống Quản lý Sinh viên UniHubHG",
  ADMIN_PORTAL_NAME: "Cổng Quản trị Hệ thống UniHubHG"
} as const;

export const ROLE_LABELS: Record<string, string> = {
  [UserRole.STUDENT]: "Sinh viên",
  [UserRole.GROUP_LEADER]: "Tổ trưởng sinh viên",
  [UserRole.CLASS_MONITOR]: "Ban Cán sự lớp",
  [UserRole.ADVISER]: "Cố vấn học tập (CVHT)",
  [UserRole.TEACHER]: "Giảng viên Bộ môn",
  [UserRole.FACULTY]: "Văn phòng Khoa",
  [UserRole.TRAINING_DEPT]: "Phòng Đào tạo - NCKH & HTQT",
  [UserRole.YOUTH_UNION]: "Đoàn Thanh niên Phân hiệu",
  [UserRole.STUDENT_UNION]: "Hội Sinh viên Phân hiệu",
  [UserRole.CLUB_MANAGER]: "Ban Chủ nhiệm Câu lạc bộ",
  [UserRole.ORGANIZER]: "Ban Tổ chức / Câu lạc bộ",
  [UserRole.ADMIN]: "Quản trị Hệ thống"
};

export const getFriendlyRoleName = (role?: string): string => {
  if (!role) return "Người dùng";
  return ROLE_LABELS[role] || "Cán bộ quản lý";
};

/**
 * Bộ ánh xạ các mã trạng thái/enum sang nhãn tiếng Việt chuẩn mực hiển thị trên giao diện.
 */
export const STATUS_LABELS: Record<string, string> = {
  // Điểm rèn luyện
  AUTO: "Tạm tính tự động",
  DRAFT: "Bản nháp",
  PENDING_CLASS: "Chờ Ban Cán sự lớp duyệt",
  APPROVED_CLASS: "Ban Cán sự lớp đã duyệt",
  APPROVED_ADVISER: "CVHT đã phê duyệt",
  APPROVED_FACULTY: "Khoa đã phê duyệt",
  APPROVED_ADMIN: "Phân hiệu đã phê duyệt",
  APPROVED_FINAL: "Điểm chính thức",
  LOCKED: "Đã khóa sổ",

  // Chuyên cần
  PHÉP: "Nghỉ có phép",
  "KHÔNG_PHÉP": "Nghỉ không phép",

  // Nhật ký sổ điểm
  "NẠP_MỚI": "Nhập điểm mới",
  "SỬA_ĐIỂM": "Chỉnh sửa điểm",
  "LƯU_NHÁP": "Lưu bản nháp",
  "CHỐT_NỘP": "Chốt nộp bảng điểm",
  "MỞ_KHÓA": "Mở khóa bảng điểm",
  "PHÚC_KHẢO": "Cập nhật sau phúc khảo",

  // Nguồn cộng điểm ĐRL
  "ĐÀO TẠO": "Phòng Đào tạo",
  "CLB_ATTENDANCE": "Hoạt động Đoàn - Hội & CLB",
  "MINH_CHỨNG": "Minh chứng đã duyệt",
  "BCS_DUYỆT": "Ban Cán sự lớp xác nhận",
  "GV_ĐIỀU_CHỈNH": "Cố vấn học tập điều chỉnh",
  ADMIN: "Quản trị Hệ thống",

  // Trạng thái phê duyệt chung
  PENDING: "Chờ phê duyệt",
  APPROVED: "Đã phê duyệt",
  REJECTED: "Đã từ chối",
  ACTIVE: "Đang hoạt động",
  INACTIVE: "Tạm dừng",
  UPCOMING: "Sắp diễn ra",
  ONGOING: "Đang diễn ra",
  COMPLETED: "Đã kết thúc",
  SUBMITTED: "Đã chốt nộp",
  UNLOCKED: "Đang mở khóa"
};

export const formatStatusLabel = (code?: string): string => {
  if (!code) return "Chưa xác định";
  return STATUS_LABELS[code] || code;
};
