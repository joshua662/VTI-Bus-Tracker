import { useEffect, type FC } from "react";
import { createPortal } from "react-dom";
import { useModalAnimation } from "../../hooks/useModalAnimation";

interface RegistrationSuccessModalProps {
  isVisible: boolean;
  onClose: () => void;
  email?: string;
  message?: string;
}

const RegistrationSuccessModal: FC<RegistrationSuccessModalProps> = ({
  isVisible,
  onClose,
  email,
  message,
}) => {
  const { shouldRender, isAnimatingOut } = useModalAnimation(isVisible, 300);

  useEffect(() => {
    if (!isVisible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isVisible, onClose]);

  if (!shouldRender) return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[10000] flex items-center justify-center p-4 transition-opacity ${
        isAnimatingOut ? "opacity-0" : "opacity-100"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reg-success-title"
    >
      <div
        className={`fixed inset-0 bg-black/70 backdrop-blur-md ${
          isAnimatingOut ? "opacity-0" : "animate-modal-backdrop-in"
        }`}
        onClick={onClose}
      />

      <div
        className={`relative w-full max-w-md rounded-3xl border border-white/10 bg-[#1e1e24] p-10 text-center text-zinc-100 shadow-2xl ${
          isAnimatingOut ? "animate-modal-panel-out" : "animate-modal-panel-in"
        }`}
      >
        <div className="relative mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 ring-1 ring-emerald-400/30">
          <svg
            className="h-8 w-8 text-emerald-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>

        <h3 id="reg-success-title" className="mb-3 text-2xl font-bold text-white">
          Registration Complete
        </h3>
        <p className="mb-8 text-[14.5px] leading-relaxed text-zinc-400">
          {message ? (
            message
          ) : email ? (
            <>
              Your administrator credentials have been sent to{" "}
              <span className="font-semibold text-zinc-200">{email}</span>.
            </>
          ) : (
            "Your administrator credentials have been sent to your registered email."
          )}
        </p>

        <button
          type="button"
          onClick={onClose}
          className="w-full cursor-pointer rounded-full bg-white py-3.5 text-sm font-semibold text-slate-900 shadow-lg transition hover:bg-slate-100 active:scale-[0.99]"
        >
          Proceed to Login
        </button>
      </div>
    </div>,
    document.body
  );
};

export default RegistrationSuccessModal;
