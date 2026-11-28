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
  if (/thất bại|lỗi|không thể|từ chối|không hợp lệ|không có quyền|không tìm thấy|sai /.test(lower)) {
    return "error";
  }
  if (/cảnh báo|vui lòng|chưa |đã đủ|không được|đã hủy/.test(lower)) {
    return "warning";
  }
  if (/thành công|hoàn tất|đã lưu|đã duyệt|đã cập nhật|đã xóa|đã làm sạch|đã chạy|đã nhận diện/.test(lower)) {
    return "success";
  }
  return "info";
};

export const notifyToast = (
  message: string,
  tone?: ToastTone,
  options?: { title?: string; durationMs?: number }
) => {
  const cleanMsg = String(message || "").trim();
  if (!cleanMsg) return;
  const resolvedTone = tone || inferToneFromMessage(cleanMsg);
  const item: ToastItem = {
    id: `admin_toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    tone: resolvedTone,
    title: options?.title,
    message: cleanMsg,
    durationMs: options?.durationMs ?? (resolvedTone === "error" ? 6000 : 4200)
  };
  toastListeners.forEach(fn => fn(item));
};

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
    const onConfirm: ConfirmListener = (req) => setConfirmQueue(prev => [...prev, req]);
    const onPrompt: PromptListener = (req) => setPromptQueue(prev => [...prev, req]);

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
    if (activeConfirm) setKeywordInput("");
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

  const getToneColors = (tone: ToastTone) => {
    if (tone === "success") return { accent: "#059669", icon: <CheckCircle2 size={20} color="#059669" /> };
    if (tone === "error") return { accent: "#dc2626", icon: <XCircle size={20} color="#dc2626" /> };
    if (tone === "warning") return { accent: "#d97706", icon: <AlertTriangle size={20} color="#d97706" /> };
    return { accent: "#0284c7", icon: <Info size={20} color="#0284c7" /> };
  };

  return (
    <>
      <div
        aria-live="polite"
        style={{
          position: "fixed",
          top: 16,
          right: 16,
          zIndex: 9999,
          display: "flex",
          flexDirection: "column",
          gap: 10,
          width: "min(420px, calc(100vw - 32px))",
          pointerEvents: "none"
        }}
      >
        {toasts.map(toast => {
          const { accent, icon } = getToneColors(toast.tone);
          return (
            <div
              key={toast.id}
              role="status"
              style={{
                pointerEvents: "auto",
                position: "relative",
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                background: "#ffffff",
                color: "#0f172a",
                borderRadius: 12,
                padding: "14px 14px 14px 18px",
                boxShadow: "0 10px 30px rgba(15, 23, 42, 0.14)",
                border: "1px solid rgba(15, 23, 42, 0.08)",
                overflow: "hidden"
              }}
            >
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, background: accent }} />
              <div style={{ flexShrink: 0, marginTop: 2 }}>{icon}</div>
              <div style={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 1.55, whiteSpace: "pre-line", wordBreak: "break-word" }}>
                {toast.title && <div style={{ fontWeight: 700, marginBottom: 2 }}>{toast.title}</div>}
                <div style={{ color: "#334155" }}>{toast.message}</div>
              </div>
              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={() => dismissToast(toast.id)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#64748b",
                  cursor: "pointer",
                  padding: 4,
                  borderRadius: 6,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center"
                }}
              >
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>

      {activeConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => closeConfirm(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            background: "rgba(15, 23, 42, 0.55)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 460,
              background: "#ffffff",
              borderRadius: 16,
              padding: 24,
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
              border: "1px solid #e2e8f0",
              display: "flex",
              flexDirection: "column",
              gap: 16
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  background: activeConfirm.options.tone === "danger" ? "#fef2f2" : activeConfirm.options.tone === "warning" ? "#fffbeb" : "#eff6ff",
                  color: activeConfirm.options.tone === "danger" ? "#dc2626" : activeConfirm.options.tone === "warning" ? "#d97706" : "#2563eb"
                }}
              >
                <AlertTriangle size={20} />
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
                  {activeConfirm.options.title || "Xác nhận thao tác"}
                </h3>
                <p style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.6, color: "#475569", whiteSpace: "pre-line" }}>
                  {activeConfirm.options.message}
                </p>
              </div>
            </div>

            {activeConfirm.options.requiredKeyword && (
              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "#334155", marginBottom: 6 }}>
                  Nhập chính xác <code style={{ padding: "2px 6px", background: "#f1f5f9", color: "#be123c", borderRadius: 6 }}>{activeConfirm.options.requiredKeyword}</code> để xác nhận:
                </label>
                <input
                  type="text"
                  value={keywordInput}
                  onChange={e => setKeywordInput(e.target.value)}
                  placeholder={activeConfirm.options.placeholder || activeConfirm.options.requiredKeyword}
                  style={{
                    width: "100%",
                    minHeight: 44,
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: "1px solid #cbd5e1",
                    fontSize: 14,
                    fontFamily: "'JetBrains Mono', monospace",
                    color: "#0f172a"
                  }}
                />
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                onClick={() => closeConfirm(false)}
                style={{
                  minHeight: 44,
                  padding: "0 16px",
                  borderRadius: 10,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#334155",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                {activeConfirm.options.cancelText || "Hủy bỏ"}
              </button>
              <button
                type="button"
                disabled={confirmDisabled}
                onClick={() => closeConfirm(true)}
                style={{
                  minHeight: 44,
                  padding: "0 18px",
                  borderRadius: 10,
                  border: "none",
                  background: activeConfirm.options.tone === "danger" ? "#dc2626" : activeConfirm.options.tone === "warning" ? "#d97706" : "#2563eb",
                  color: "#ffffff",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: confirmDisabled ? "not-allowed" : "pointer",
                  opacity: confirmDisabled ? 0.5 : 1
                }}
              >
                {activeConfirm.options.confirmText || "Xác nhận"}
              </button>
            </div>
          </div>
        </div>
      )}

      {activePrompt && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => closePrompt(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            background: "rgba(15, 23, 42, 0.55)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16
          }}
        >
          <form
            onClick={e => e.stopPropagation()}
            onSubmit={e => {
              e.preventDefault();
              closePrompt(promptInput);
            }}
            style={{
              width: "100%",
              maxWidth: 460,
              background: "#ffffff",
              borderRadius: 16,
              padding: 24,
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
              border: "1px solid #e2e8f0",
              display: "flex",
              flexDirection: "column",
              gap: 16
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
                {activePrompt.options.title || "Nhập thông tin xác nhận"}
              </h3>
              <p style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.6, color: "#475569", whiteSpace: "pre-line" }}>
                {activePrompt.options.message}
              </p>
            </div>

            <input
              ref={inputRef}
              type="text"
              value={promptInput}
              onChange={e => setPromptInput(e.target.value)}
              placeholder={activePrompt.options.placeholder || "Nhập nội dung..."}
              style={{
                width: "100%",
                minHeight: 44,
                padding: "10px 12px",
                borderRadius: 10,
                border: "1px solid #cbd5e1",
                fontSize: 14,
                color: "#0f172a"
              }}
            />

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                onClick={() => closePrompt(null)}
                style={{
                  minHeight: 44,
                  padding: "0 16px",
                  borderRadius: 10,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#334155",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                {activePrompt.options.cancelText || "Hủy bỏ"}
              </button>
              <button
                type="submit"
                style={{
                  minHeight: 44,
                  padding: "0 18px",
                  borderRadius: 10,
                  border: "none",
                  background: "#2563eb",
                  color: "#ffffff",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer"
                }}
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
