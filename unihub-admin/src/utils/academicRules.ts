import type { EvaluationResult } from "../types";

/**
 * Chuẩn hóa xếp loại Điểm Rèn Luyện theo Điều 9, Thông tư 16/2015/TT-BGDĐT:
 * - 90 – 100: XUẤT SẮC
 * - 80 – 89:  TỐT
 * - 65 – 79:  KHÁ
 * - 50 – 64:  TRUNG BÌNH
 * - 35 – 49:  YẾU
 * - < 35:     KÉM
 */
export const classifyConductGrade = (totalPoints: number): EvaluationResult["grade"] => {
  const pts = Number.isFinite(totalPoints) ? totalPoints : 0;
  if (pts >= 90) return "XUẤT SẮC";
  if (pts >= 80) return "TỐT";
  if (pts >= 65) return "KHÁ";
  if (pts >= 50) return "TRUNG BÌNH";
  if (pts >= 35) return "YẾU";
  return "KÉM";
};

export interface CreditGradeConversion {
  tb10: number;
  tb4: number;
  diemChu: "A" | "B+" | "B" | "C+" | "C" | "D+" | "D" | "F";
  xepLoai: "Xuất sắc" | "Giỏi" | "Khá" | "Trung bình" | "Trung bình yếu" | "Kém";
  isPass: boolean;
}

/**
 * Chuẩn hóa quy đổi điểm học phần thang 10 -> thang 4 & điểm chữ
 * theo Thông tư 08/2021/TT-BGDĐT và Quy chế Đào tạo tín chỉ Đại học Thái Nguyên.
 */
export const convertScore10ToCreditGrade = (
  rawScore10: number,
  passScoreMin10 = 4.0,
  roundingDecimals = 1
): CreditGradeConversion => {
  const factor = Math.pow(10, roundingDecimals);
  const clamped = Math.max(0, Math.min(10, Number.isFinite(rawScore10) ? rawScore10 : 0));
  const tb10 = Math.round(clamped * factor) / factor;

  if (tb10 >= 8.5) {
    return { tb10, tb4: 4.0, diemChu: "A", xepLoai: tb10 >= 9.0 ? "Xuất sắc" : "Giỏi", isPass: true };
  }
  if (tb10 >= 8.0) {
    return { tb10, tb4: 3.5, diemChu: "B+", xepLoai: "Giỏi", isPass: true };
  }
  if (tb10 >= 7.0) {
    return { tb10, tb4: 3.0, diemChu: "B", xepLoai: "Khá", isPass: true };
  }
  if (tb10 >= 6.5) {
    return { tb10, tb4: 2.5, diemChu: "C+", xepLoai: "Khá", isPass: true };
  }
  if (tb10 >= 5.5) {
    return { tb10, tb4: 2.0, diemChu: "C", xepLoai: "Trung bình", isPass: true };
  }
  if (tb10 >= 5.0) {
    return { tb10, tb4: 1.5, diemChu: "D+", xepLoai: "Trung bình", isPass: true };
  }
  if (tb10 >= passScoreMin10) {
    return { tb10, tb4: 1.0, diemChu: "D", xepLoai: "Trung bình yếu", isPass: true };
  }
  return { tb10, tb4: 0.0, diemChu: "F", xepLoai: "Kém", isPass: false };
};

/**
 * Chuẩn hóa xếp loại học lực học kỳ / tích lũy theo GPA thang điểm 4
 * (Điều 10, Thông tư 08/2021/TT-BGDĐT).
 */
export const classifySemesterAcademicGrade = (gpa4: number): string => {
  const g = Number.isFinite(gpa4) ? gpa4 : 0;
  if (g >= 3.6) return "Xuất sắc";
  if (g >= 3.2) return "Giỏi";
  if (g >= 2.5) return "Khá";
  if (g >= 2.0) return "Trung bình";
  if (g >= 1.0) return "Yếu";
  return "Kém";
};

const CONGRESS_HASH_SALT = "TNU_PHHG_CONGRESS_SECRET_BALLOT_V2";

/**
 * Tạo mã băm một chiều (SHA-256) chống truy ngược danh tính cử tri trong Đại hội Chi đoàn.
 * Trả về tiền tố `sha256:` để phân biệt với dữ liệu cũ nếu có.
 */
export const hashCongressVoter = async (
  campaignId: string,
  classId: string,
  ballotBoxId: string,
  voterStudentId: string
): Promise<string> => {
  const payload = `${CONGRESS_HASH_SALT}::${campaignId.trim()}::${classId.trim().toUpperCase()}::${ballotBoxId.trim()}::${voterStudentId.trim().toUpperCase()}`;
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const encoded = new TextEncoder().encode(payload);
      const digest = await crypto.subtle.digest("SHA-256", encoded);
      const hex = Array.from(new Uint8Array(digest))
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");
      return `sha256:${hex}`;
    }
  } catch {
    // Fallback to deterministic non-reversible dual FNV-1a 64-bit hash when subtle crypto is unavailable
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i * 31);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fnv:${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
};

/**
 * Hỗ trợ kiểm tra trùng phiếu đối với dữ liệu bỏ phiếu cũ trước khi nâng cấp sang SHA-256.
 */
export const getLegacyCongressVoterHashes = (
  campaignId: string,
  classId: string,
  ballotBoxId: string,
  voterStudentId: string
): string[] => {
  const raw = `${campaignId}_${classId}_${ballotBoxId}_${voterStudentId.trim().toUpperCase()}`;
  const set = new Set<string>();
  try {
    set.add(btoa(encodeURIComponent(raw)));
  } catch {}
  try {
    set.add(btoa(raw));
  } catch {}
  return Array.from(set).filter(Boolean);
};
