import React, { useState, useMemo, useEffect } from "react";
import {
  Home,
  Building2,
  MapPin,
  Phone,
  CheckCircle2,
  Clock,
  Save,
  Search,
  ShieldCheck,
  Users
} from "lucide-react";
import { useUniHub, normalizeClassId } from "../state";
import { StudentResidencyRecord, UserRole } from "../types";
import { notifyToast } from "./UiFeedback";

const RESIDENCY_LABELS: Record<StudentResidencyRecord["residencyType"], { label: string; cls: string }> = {
  NOI_TRU_KTX: { label: "Nội trú Ký túc xá", cls: "bg-blue-50 text-blue-700 ring-blue-600/20" },
  NGOAI_TRU: { label: "Ngoại trú (Thuê trọ)", cls: "bg-amber-50 text-amber-800 ring-amber-600/20" },
  GIA_DINH: { label: "Ở cùng gia đình", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" }
};

export const ResidencyDormView: React.FC = () => {
  const {
    currentUser,
    students,
    residencyRecords,
    saveResidencyRecord,
    verifyResidencyRecord
  } = useUniHub();

  const isStaff = Boolean(
    currentUser &&
      [UserRole.ADMIN, UserRole.TRAINING_DEPT, UserRole.FACULTY, UserRole.ADVISER].includes(
        currentUser.role
      )
  );

  const currentStudent = useMemo(() => {
    if (!currentUser || isStaff) return null;
    return (
      students.find(
        s =>
          (currentUser.targetId && s.id.toLowerCase() === currentUser.targetId.toLowerCase()) ||
          (currentUser.username && s.id.toLowerCase() === currentUser.username.toLowerCase()) ||
          (currentUser.email && s.email && s.email.toLowerCase() === currentUser.email.toLowerCase())
      ) || null
    );
  }, [students, currentUser, isStaff]);

  const studentId = currentStudent?.id || currentUser?.targetId || currentUser?.username || "";
  const existingRecord = useMemo(
    () => residencyRecords.find(r => r.studentId.toLowerCase() === studentId.toLowerCase()) || null,
    [residencyRecords, studentId]
  );

  // Student form states
  const [residencyType, setResidencyType] = useState<StudentResidencyRecord["residencyType"]>(
    existingRecord?.residencyType || "NOI_TRU_KTX"
  );
  const [dormBuilding, setDormBuilding] = useState<string>(existingRecord?.dormBuilding || "Nhà KTX A");
  const [dormRoom, setDormRoom] = useState<string>(existingRecord?.dormRoom || "");
  const [address, setAddress] = useState<string>(
    existingRecord?.address || currentStudent?.temporaryAddress || ""
  );
  const [ward, setWard] = useState<string>(existingRecord?.ward || "Phường Quang Trung, TP. Hà Giang");
  const [landlordName, setLandlordName] = useState<string>(existingRecord?.landlordName || "");
  const [landlordPhone, setLandlordPhone] = useState<string>(existingRecord?.landlordPhone || "");
  const [emergencyPhone, setEmergencyPhone] = useState<string>(
    existingRecord?.emergencyPhone || currentStudent?.fatherPhone || currentStudent?.motherPhone || ""
  );
  const [startDate, setStartDate] = useState<string>(
    existingRecord?.startDate || new Date().toISOString().split("T")[0]
  );
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (existingRecord) {
      setResidencyType(existingRecord.residencyType);
      setDormBuilding(existingRecord.dormBuilding || "Nhà KTX A");
      setDormRoom(existingRecord.dormRoom || "");
      setAddress(existingRecord.address || "");
      setWard(existingRecord.ward || "");
      setLandlordName(existingRecord.landlordName || "");
      setLandlordPhone(existingRecord.landlordPhone || "");
      setEmergencyPhone(existingRecord.emergencyPhone || "");
      setStartDate(existingRecord.startDate || new Date().toISOString().split("T")[0]);
    }
  }, [existingRecord?.updatedAt]);

  // Staff filters
  const [typeFilter, setTypeFilter] = useState<"ALL" | StudentResidencyRecord["residencyType"]>("ALL");
  const [verifiedFilter, setVerifiedFilter] = useState<"ALL" | "VERIFIED" | "PENDING">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const scopedRecords = useMemo(() => {
    if (!currentUser || !isStaff) return [];
    if (currentUser.role === UserRole.ADVISER && currentUser.targetId) {
      const targetNorm = normalizeClassId(currentUser.targetId);
      return residencyRecords.filter(r => normalizeClassId(r.classId) === targetNorm);
    }
    if (currentUser.role === UserRole.FACULTY && currentUser.targetId) {
      const fac = currentUser.targetId.toLowerCase();
      return residencyRecords.filter(r => (r.facultyId || "").toLowerCase() === fac || !r.facultyId);
    }
    return residencyRecords;
  }, [residencyRecords, currentUser, isStaff]);

  const filteredRecords = useMemo(() => {
    return scopedRecords.filter(r => {
      if (typeFilter !== "ALL" && r.residencyType !== typeFilter) return false;
      if (verifiedFilter === "VERIFIED" && !r.verified) return false;
      if (verifiedFilter === "PENDING" && r.verified) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (
          !r.studentName.toLowerCase().includes(q) &&
          !r.studentId.toLowerCase().includes(q) &&
          !r.classId.toLowerCase().includes(q) &&
          !r.address.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [scopedRecords, typeFilter, verifiedFilter, searchQuery]);

  const staffStats = useMemo(() => {
    return {
      total: scopedRecords.length,
      ktx: scopedRecords.filter(r => r.residencyType === "NOI_TRU_KTX").length,
      ngoaiTru: scopedRecords.filter(r => r.residencyType === "NGOAI_TRU").length,
      verified: scopedRecords.filter(r => r.verified).length
    };
  }, [scopedRecords]);

  const handleSaveStudentResidency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) return;
    const computedAddress =
      residencyType === "NOI_TRU_KTX"
        ? `${dormBuilding}${dormRoom ? ` - Phòng ${dormRoom}` : ""}, KTX Phân hiệu ĐHTN tại Hà Giang`
        : address.trim();

    if (!computedAddress) {
      notifyToast("Vui lòng nhập đầy đủ địa chỉ cư trú hiện tại.", "warning");
      return;
    }

    try {
      setSaving(true);
      await saveResidencyRecord({
        id: studentId,
        studentId,
        studentName: currentStudent?.name || currentUser?.name || "Sinh viên",
        classId: currentStudent?.classId || "Chưa phân lớp",
        facultyId: currentStudent?.facultyId || "",
        residencyType,
        dormBuilding: residencyType === "NOI_TRU_KTX" ? dormBuilding : undefined,
        dormRoom: residencyType === "NOI_TRU_KTX" ? dormRoom.trim() : undefined,
        address: computedAddress,
        ward: ward.trim() || undefined,
        landlordName: residencyType === "NGOAI_TRU" ? landlordName.trim() || undefined : undefined,
        landlordPhone: residencyType === "NGOAI_TRU" ? landlordPhone.trim() || undefined : undefined,
        emergencyPhone: emergencyPhone.trim() || undefined,
        startDate,
        verified: false
      });
      notifyToast("Đã gửi tờ khai Nội trú / Ngoại trú theo Thông tư 27/2011/TT-BGDĐT!", "success");
    } catch (err: any) {
      notifyToast("Lỗi khi lưu hồ sơ cư trú: " + (err?.message || err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 shadow-sm ring-1 ring-slate-900/5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold uppercase tracking-wider">
            <Home className="w-3.5 h-3.5" />
            <span>Thông tư 27/2011/TT-BGDĐT • Công tác HSSV Nội - Ngoại trú</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 leading-tight">
            {isStaff
              ? "Quản lý Nội trú Ký túc xá & Tạm trú Ngoại trú"
              : "Khai báo Nội trú Ký túc xá / Tạm trú Ngoại trú"}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
            {isStaff
              ? "Theo dõi tỷ lệ sinh viên ở Ký túc xá, ngoại trú thuê trọ, thông tin chủ nhà trọ và xác nhận hồ sơ tạm trú định kỳ từng học kỳ."
              : "Sinh viên có trách nhiệm khai báo chính xác nơi cư trú (KTX hoặc địa chỉ trọ, SĐT chủ trọ) để phục vụ công tác quản lý và chấm điểm rèn luyện tiêu chí TC2."}
          </p>
        </div>

        {isStaff && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="bg-slate-50 rounded-xl px-4 py-3 ring-1 ring-slate-900/5 text-right">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Đã khai báo</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">{staffStats.total}</div>
            </div>
            <div className="bg-blue-50/70 rounded-xl px-4 py-3 ring-1 ring-blue-600/15 text-right">
              <div className="text-xs font-semibold text-blue-800 uppercase tracking-wider">Nội trú KTX</div>
              <div className="text-xl font-bold font-mono tabular-nums text-blue-700 mt-0.5">{staffStats.ktx}</div>
            </div>
            <div className="bg-amber-50/70 rounded-xl px-4 py-3 ring-1 ring-amber-600/15 text-right">
              <div className="text-xs font-semibold text-amber-800 uppercase tracking-wider">Ngoại trú</div>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">{staffStats.ngoaiTru}</div>
            </div>
            <div className="bg-emerald-50/70 rounded-xl px-4 py-3 ring-1 ring-emerald-600/15 text-right">
              <div className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">Đã xác nhận</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">{staffStats.verified}</div>
            </div>
          </div>
        )}
      </div>

      {/* STUDENT MODE */}
      {!isStaff && (
        <form
          onSubmit={handleSaveStudentResidency}
          className="bg-white rounded-2xl p-6 shadow-sm ring-1 ring-slate-900/5 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Tờ khai Cư trú Sinh viên Học kỳ hiện tại</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Trạng thái hiện tại:{" "}
                {existingRecord ? (
                  existingRecord.verified ? (
                    <span className="font-semibold text-emerald-700">
                      Đã được xác nhận bởi {existingRecord.verifiedBy || "Cán bộ nhà trường"}
                    </span>
                  ) : (
                    <span className="font-semibold text-amber-700">Đã nộp tờ khai — Đang chờ xác nhận</span>
                  )
                ) : (
                  <span className="font-semibold text-rose-700">Chưa khai báo cư trú</span>
                )}
              </p>
            </div>
          </div>

          {/* 3 Residency Type Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {([
              { id: "NOI_TRU_KTX", title: "Nội trú Ký túc xá", desc: "Ở tại các dãy nhà KTX của Phân hiệu ĐHTN tại Hà Giang.", icon: <Building2 className="w-5 h-5" /> },
              { id: "NGOAI_TRU", title: "Ngoại trú (Thuê trọ)", desc: "Thuê phòng trọ bên ngoài, có thông tin chủ nhà trọ và tạm trú.", icon: <MapPin className="w-5 h-5" /> },
              { id: "GIA_DINH", title: "Ở cùng gia đình", desc: "Cư trú cùng bố mẹ / người thân trên địa bàn.", icon: <Home className="w-5 h-5" /> }
            ] as const).map(opt => {
              const active = residencyType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setResidencyType(opt.id)}
                  className={`min-h-[44px] text-left p-4 rounded-xl transition-all cursor-pointer flex items-start gap-3 ${
                    active
                      ? "bg-blue-50/80 ring-2 ring-blue-600 shadow-sm"
                      : "bg-slate-50 hover:bg-white ring-1 ring-slate-900/5"
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${active ? "bg-blue-600 text-white" : "bg-white text-blue-600 ring-1 ring-slate-200"}`}>
                    {opt.icon}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{opt.title}</div>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{opt.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {residencyType === "NOI_TRU_KTX" ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Khu / Dãy nhà Ký túc xá (*)</label>
                  <select
                    value={dormBuilding}
                    onChange={e => setDormBuilding(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  >
                    <option value="Nhà KTX A">Nhà KTX A</option>
                    <option value="Nhà KTX B">Nhà KTX B</option>
                    <option value="Nhà KTX C">Nhà KTX C</option>
                    <option value="Khu KTX Tự quản">Khu KTX Tự quản</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Số phòng KTX (*)</label>
                  <input
                    type="text"
                    required
                    value={dormRoom}
                    onChange={e => setDormRoom(e.target.value)}
                    placeholder="VD: 204"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Địa chỉ chi tiết (Số nhà, tổ dân phố / thôn) (*)</label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={e => setAddress(e.target.value)}
                    placeholder="VD: Số nhà 45, Tổ 8, đường Nguyễn Trãi..."
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phường / Xã cư trú</label>
                  <input
                    type="text"
                    value={ward}
                    onChange={e => setWard(e.target.value)}
                    placeholder="VD: Phường Nguyễn Trãi, TP. Hà Giang"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </>
            )}

            {residencyType === "NGOAI_TRU" && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Họ tên Chủ nhà trọ (*)</label>
                  <input
                    type="text"
                    required
                    value={landlordName}
                    onChange={e => setLandlordName(e.target.value)}
                    placeholder="VD: Ông Nguyễn Văn Minh"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SĐT Chủ nhà trọ (*)</label>
                  <input
                    type="tel"
                    required
                    value={landlordPhone}
                    onChange={e => setLandlordPhone(e.target.value)}
                    placeholder="VD: 0987654321"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SĐT liên hệ khẩn cấp (Gia đình)</label>
              <input
                type="tel"
                value={emergencyPhone}
                onChange={e => setEmergencyPhone(e.target.value)}
                placeholder="VD: 0912345678"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày bắt đầu cư trú</label>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-600/20 focus:outline-none focus:ring-2 focus:ring-blue-500 active:scale-[0.98] disabled:opacity-50 transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? "Đang lưu tờ khai..." : existingRecord ? "Cập nhật tờ khai cư trú" : "Nộp tờ khai cư trú"}</span>
            </button>
          </div>
        </form>
      )}

      {/* STAFF MODE */}
      {isStaff && (
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">
                Danh sách Tờ khai Nội - Ngoại trú ({filteredRecords.length})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Tìm SV, lớp, địa chỉ..."
                  className="min-h-[44px] pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl w-52 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <select
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value as any)}
                className="min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="ALL">Tất cả hình thức</option>
                <option value="NOI_TRU_KTX">Nội trú KTX</option>
                <option value="NGOAI_TRU">Ngoại trú</option>
                <option value="GIA_DINH">Ở gia đình</option>
              </select>

              <select
                value={verifiedFilter}
                onChange={e => setVerifiedFilter(e.target.value as any)}
                className="min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="PENDING">Chờ xác nhận</option>
                <option value="VERIFIED">Đã xác nhận</option>
              </select>
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="py-12 text-center bg-slate-50/70 rounded-xl space-y-2">
              <Home className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-700">Chưa có tờ khai cư trú nào</div>
              <p className="text-xs text-slate-500">Sinh viên khai báo từ mục "KTX & Ngoại trú" sẽ tự động hiển thị tại đây.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200/80">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider border-b border-slate-200/80">
                    <th className="py-3 px-4">Sinh viên</th>
                    <th className="py-3 px-3">Hình thức</th>
                    <th className="py-3 px-4">Địa chỉ / Phòng KTX</th>
                    <th className="py-3 px-3">Liên hệ chủ trọ / GĐ</th>
                    <th className="py-3 px-4 text-right">Xác nhận</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredRecords.map(rec => {
                    const meta = RESIDENCY_LABELS[rec.residencyType];
                    return (
                      <tr key={rec.studentId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{rec.studentName}</div>
                          <div className="font-mono text-slate-500">
                            {rec.studentId} • {rec.classId}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className={`px-2.5 py-0.5 rounded-full font-semibold ring-1 ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-700 max-w-xs">
                          <div className="font-medium text-slate-900">{rec.address}</div>
                          {rec.ward && <div className="text-slate-500">{rec.ward}</div>}
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {rec.landlordName && <div>Chủ trọ: {rec.landlordName} ({rec.landlordPhone || "—"})</div>}
                          {rec.emergencyPhone && (
                            <div className="font-mono text-slate-700 inline-flex items-center gap-1">
                              <Phone className="w-3 h-3" /> {rec.emergencyPhone}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {rec.verified ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                              <ShieldCheck className="w-4 h-4" /> Đã xác nhận
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                await verifyResidencyRecord(rec.studentId, true);
                                notifyToast(`Đã xác nhận hồ sơ cư trú cho SV ${rec.studentName}!`, "success");
                              }}
                              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer active:scale-[0.98]"
                            >
                              Xác nhận tạm trú
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
