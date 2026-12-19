import { useEffect, type FC } from "react";
import { createPortal } from "react-dom";
import { useModalAnimation } from "../../hooks/useModalAnimation";

interface RegistrationSuccessModalProps {
  isVisible: boolean;
  onClose: () => void;
  email?: string;
}

const RegistrationSuccessModal: FC<RegistrationSuccessModalProps> = ({
  isVisible,
  onClose,
  email,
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
      aria-describedby="reg-success-description"
      aria-labelledby="reg-success-title"
    >
      <div
        className={`fixed inset-0 bg-linear-to-br from-[#dceaff] to-[#bed8ff] ${
          isAnimatingOut ? "opacity-0" : "animate-modal-backdrop-in"
        }`}
        onClick={onClose}
      />

      <div
        className={`relative max-h-full w-full max-w-[410px] overflow-y-auto rounded-[26px] bg-white text-center shadow-xl shadow-blue-900/10 ring-[10px] ring-white/40 ${
          isAnimatingOut ? "animate-modal-panel-out" : "animate-modal-panel-in"
        }`}
      >
        <svg viewBox="0 0 400 216" className="block w-full" aria-hidden="true">
          <defs>
            <linearGradient id="rocket-trail" x2="0" y2="1">
              <stop stopColor="white" />
              <stop offset="1" stopColor="white" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="400" height="216" fill="#3076f7" />
          <g fill="none" stroke="#4988ff" strokeWidth="17">
            <circle cx="7" cy="7" r="40" />
            <circle cx="393" cy="7" r="40" />
          </g>
          <g fill="white">
            <circle cx="92" cy="56" r="3" />
            <circle cx="123" cy="114" r="2" />
            <circle cx="270" cy="28" r="2" />
            <circle cx="320" cy="67" r="3" />
          </g>
          <path fill="#4787ff" d="M0 178Q48 148 130 163T267 143T400 132V216H0Z" />
          <path fill="#85b4ff" d="M0 116A62 62 0 0 1 96 162A32 32 0 0 1 135 198H265A32 32 0 0 1 304 162A62 62 0 0 1 400 116V216H0Z" />
          <path fill="url(#rocket-trail)" d="M191 137h18v77h-18z" />
          <path fill="white" d="M189 38Q200 24 211 38L226 65Q228 69 228 74V98L236 109Q243 122 228 125V131Q228 137 222 137H213Q212 142 207 142H193Q188 142 187 137H178Q172 137 172 131V125Q157 122 164 109L172 98V74Q172 69 174 65Z" />
          <path fill="#a1c6ff" d="M182 63L190 47Q200 35 210 47L218 63Z" />
          <rect x="181" y="52" width="38" height="25" rx="13" fill="#83b2fc" />
          <path fill="#d7e6ff" d="M0 107Q48 110 60 156Q96 145 103 181Q123 173 131 201Q165 167 187 207Q200 193 213 207Q235 167 269 201Q277 173 297 181Q304 145 340 156Q352 110 400 107V216H0Z" />
          <path fill="white" d="M0 163Q52 136 86 189Q114 173 132 204Q151 193 157 216H243Q249 193 268 204Q286 173 314 189Q348 136 400 163V216H0Z" />
        </svg>
        <div className="px-6 py-7 sm:px-9">
          <h3 id="reg-success-title" className="text-3xl font-bold tracking-tight text-zinc-900">
            Sent!
          </h3>
          <p id="reg-success-description" className="mt-3 text-[15px] leading-6 text-slate-600">
            We sent your username and password to{" "}
            <strong className="text-slate-800 [overflow-wrap:anywhere]">{email || "your registered email address"}</strong>.
            {" "}Check your inbox and spam folder.
          </p>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="mt-5 cursor-pointer rounded-full bg-blue-600 px-8 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            Back to login
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default RegistrationSuccessModal;
