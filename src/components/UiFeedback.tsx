import React, { useEffect, useState, useCallback, useRef } from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title?: string;
  message: string;
  durationMs: number;
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: "danger" | "warning" | "primary";
  requiredKeyword?: string;
  placeholder?: string;
}

export interface PromptOptions {
  title?: string;
  message: string;
  defaultValue?: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
}

type ToastListener = (item: ToastItem) => void;
type ConfirmRequest = { options: ConfirmOptions; resolve: (value: boolean) => void };
type PromptRequest = { options: PromptOptions; resolve: (value: string | null) => void };
type ConfirmListener = (req: ConfirmRequest) => void;
type PromptListener = (req: PromptRequest) => void;

const toastListeners = new Set<ToastListener>();
const confirmListeners = new Set<ConfirmListener>();
const promptListeners = new Set<PromptListener>();

const inferToneFromMessage = (msg: string): ToastTone => {
  const lower = msg.toLowerCase();
  if (/thất bại|lỗi|không thể|từ chối|không hợp lệ|không có quyền|không tìm thấy|cảnh báo bảo mật|sai /.test(lower)) {
    return "error";
  }
  if (/cảnh báo|vui lòng|chưa |đã đóng|đã đạt|không có /.test(lower)) {
    return "warning";
  }
  if (/thành công|hoàn tất|đã lưu|đã duyệt|đã cập nhật|đã gửi|đã áp dụng|đã xóa|đã mở|đã khóa|đã khôi phục|đã tạo/.test(lower)) {
    return "success";
  }
  return "info";
};

/**
 * Hiển thị thông báo Toast phi chặn luồng (thay thế hoàn toàn window.alert).
 */
export const notifyToast = (
  message: string,
  tone?: ToastTone,
  options?: { title?: string; durationMs?: number }
) => {
  const cleanMsg = String(message || "").trim();
  if (!cleanMsg) return;
  const resolvedTone = tone || inferToneFromMessage(cleanMsg);
  const item: ToastItem = {
    id: `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    tone: resolvedTone,
    title: options?.title,
    message: cleanMsg,
    durationMs: options?.durationMs ?? (resolvedTone === "error" ? 6000 : 4200)
  };
  toastListeners.forEach(fn => fn(item));
};

/**
 * Hiển thị hộp thoại xác nhận chuẩn UI/UX (thay thế hoàn toàn window.confirm).
 */
export const requestConfirm = (optionsOrMessage: string | ConfirmOptions): Promise<boolean> => {
  const options: ConfirmOptions =
    typeof optionsOrMessage === "string" ? { message: optionsOrMessage } : optionsOrMessage;

  return new Promise<boolean>((resolve) => {
    if (confirmListeners.size === 0) {
      resolve(false);
      return;
    }
    const req: ConfirmRequest = { options, resolve };
    confirmListeners.forEach(fn => fn(req));
  });
};

/**
 * Hiển thị hộp thoại nhập liệu chuẩn UI/UX (thay thế hoàn toàn window.prompt).
 */
export const requestPrompt = (
  optionsOrMessage: string | PromptOptions,
  defaultValue?: string
): Promise<string | null> => {
  const options: PromptOptions =
    typeof optionsOrMessage === "string"
      ? { message: optionsOrMessage, defaultValue }
      : optionsOrMessage;

  return new Promise<string | null>((resolve) => {
    if (promptListeners.size === 0) {
      resolve(null);
      return;
    }
    const req: PromptRequest = { options, resolve };
    promptListeners.forEach(fn => fn(req));
  });
};

/**
 * Thành phần Host hiển thị Toast, ConfirmDialog và PromptDialog toàn cục.
 * Gắn 1 lần ở gốc ứng dụng (`App.tsx`).
 */
export const UiFeedbackHost: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmQueue, setConfirmQueue] = useState<ConfirmRequest[]>([]);
  const [promptQueue, setPromptQueue] = useState<PromptRequest[]>([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [promptInput, setPromptInput] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  useEffect(() => {
    const onToast: ToastListener = (item) => {
      setToasts(prev => [...prev.slice(-4), item]);
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== item.id));
      }, item.durationMs);
    };
    const onConfirm: ConfirmListener = (req) => {
      setConfirmQueue(prev => [...prev, req]);
    };
    const onPrompt: PromptListener = (req) => {
      setPromptQueue(prev => [...prev, req]);
    };

    toastListeners.add(onToast);
    confirmListeners.add(onConfirm);
    promptListeners.add(onPrompt);
    return () => {
      toastListeners.delete(onToast);
      confirmListeners.delete(onConfirm);
      promptListeners.delete(onPrompt);
    };
  }, []);

  const activeConfirm = confirmQueue[0] || null;
  const activePrompt = !activeConfirm ? (promptQueue[0] || null) : null;

  useEffect(() => {
    if (activeConfirm) {
      setKeywordInput("");
    }
  }, [activeConfirm]);

  useEffect(() => {
    if (activePrompt) {
      setPromptInput(activePrompt.options.defaultValue || "");
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [activePrompt]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (activeConfirm) {
          activeConfirm.resolve(false);
          setConfirmQueue(prev => prev.slice(1));
        } else if (activePrompt) {
          activePrompt.resolve(null);
          setPromptQueue(prev => prev.slice(1));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeConfirm, activePrompt]);

  const closeConfirm = (result: boolean) => {
    if (!activeConfirm) return;
    activeConfirm.resolve(result);
    setConfirmQueue(prev => prev.slice(1));
  };

  const closePrompt = (result: string | null) => {
    if (!activePrompt) return;
    activePrompt.resolve(result);
    setPromptQueue(prev => prev.slice(1));
  };

  const confirmDisabled = Boolean(
    activeConfirm?.options.requiredKeyword &&
      keywordInput.trim() !== activeConfirm.options.requiredKeyword.trim()
  );

  return (
    <>
      {/* Stacked Toast Region */}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-md pointer-events-none"
      >
        {toasts.map(toast => {
          const styles =
            toast.tone === "success"
              ? {
                  wrap: "bg-white ring-emerald-600/20 text-slate-900",
                  bar: "bg-emerald-600",
                  icon: <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                }
              : toast.tone === "error"
              ? {
                  wrap: "bg-white ring-rose-600/20 text-slate-900",
                  bar: "bg-rose-600",
                  icon: <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                }
              : toast.tone === "warning"
              ? {
                  wrap: "bg-white ring-amber-600/25 text-slate-900",
                  bar: "bg-amber-500",
                  icon: <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                }
              : {
                  wrap: "bg-white ring-blue-600/20 text-slate-900",
                  bar: "bg-blue-600",
                  icon: <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                };

          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto relative overflow-hidden rounded-xl shadow-lg ring-1 p-3.5 pl-4 flex items-start gap-3 transition-all animate-fade-in-up ${styles.wrap}`}
            >
              <div className={`absolute inset-y-0 left-0 w-1 ${styles.bar}`} />
              {styles.icon}
              <div className="flex-1 min-w-0 text-sm leading-relaxed">
                {toast.title && <div className="font-semibold text-slate-900 mb-0.5">{toast.title}</div>}
                <div className="text-slate-700 whitespace-pre-line break-words">{toast.message}</div>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Đóng thông báo"
                className="p-1.5 -m-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Confirm Dialog */}
      {activeConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
          onClick={() => closeConfirm(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-900/10 space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  activeConfirm.options.tone === "danger"
                    ? "bg-rose-50 text-rose-600"
                    : activeConfirm.options.tone === "warning"
                    ? "bg-amber-50 text-amber-600"
                    : "bg-blue-50 text-blue-600"
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900 leading-tight">
                  {activeConfirm.options.title || "Xác nhận thao tác"}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 whitespace-pre-line">
                  {activeConfirm.options.message}
                </p>
              </div>
            </div>

            {activeConfirm.options.requiredKeyword && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Nhập chính xác <code className="px-1.5 py-0.5 rounded bg-slate-100 text-rose-700 font-mono">{activeConfirm.options.requiredKeyword}</code> để xác nhận:
                </label>
                <input
                  type="text"
                  value={keywordInput}
                  onChange={e => setKeywordInput(e.target.value)}
                  placeholder={activeConfirm.options.placeholder || activeConfirm.options.requiredKeyword}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 font-mono"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => closeConfirm(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-white ring-1 ring-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400 active:scale-[0.98] transition-all cursor-pointer"
              >
                {activeConfirm.options.cancelText || "Hủy bỏ"}
              </button>
              <button
                type="button"
                disabled={confirmDisabled}
                onClick={() => closeConfirm(true)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none transition-all cursor-pointer ${
                  activeConfirm.options.tone === "danger"
                    ? "bg-rose-600 hover:bg-rose-700 focus:ring-rose-500"
                    : activeConfirm.options.tone === "warning"
                    ? "bg-amber-600 hover:bg-amber-700 focus:ring-amber-500"
                    : "bg-blue-600 hover:bg-blue-700 focus:ring-blue-500"
                }`}
              >
                {activeConfirm.options.confirmText || "Xác nhận"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Dialog */}
      {activePrompt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
          onClick={() => closePrompt(null)}
        >
          <form
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-900/10 space-y-4"
            onClick={e => e.stopPropagation()}
            onSubmit={e => {
              e.preventDefault();
              closePrompt(promptInput);
            }}
          >
            <div>
              <h3 className="text-base font-bold text-slate-900 leading-tight">
                {activePrompt.options.title || "Nhập thông tin"}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 whitespace-pre-line">
                {activePrompt.options.message}
              </p>
            </div>

            <input
              ref={inputRef}
              type="text"
              value={promptInput}
              onChange={e => setPromptInput(e.target.value)}
              placeholder={activePrompt.options.placeholder || "Nhập nội dung..."}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => closePrompt(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-white ring-1 ring-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400 active:scale-[0.98] transition-all cursor-pointer"
              >
                {activePrompt.options.cancelText || "Hủy bỏ"}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 active:scale-[0.98] transition-all cursor-pointer"
              >
                {activePrompt.options.confirmText || "Xác nhận"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
