import { useLayoutEffect, useRef } from "react";
import { useSuccessAutoClose } from "../../hooks/useSuccessAutoClose";
import { useModalAnimation } from "../../hooks/useModalAnimation";

interface ForgotPasswordSuccessModalProps {
  isVisible: boolean;
  onClose: () => void;
  email: string;
}

export default function ForgotPasswordSuccessModal({ isVisible, onClose, email }: ForgotPasswordSuccessModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { shouldRender, isAnimatingOut } = useModalAnimation(isVisible, 220);
  useSuccessAutoClose(isVisible, onClose);
  useLayoutEffect(() => {
    const panel = dialog.current;
    const form = panel?.parentElement;
    if (!shouldRender || !panel || !form) return;
    // Native modal dialogs use viewport coordinates even when nested in the form.
    const position = () => {
      const bounds = form.getBoundingClientRect();
      panel.style.left = `${bounds.left + bounds.width / 2}px`;
      panel.style.top = `${bounds.top + bounds.height / 2}px`;
      panel.style.width = `${bounds.width - 32}px`;
      panel.style.maxHeight = `${bounds.height - 32}px`;
    };
    position();
    panel.showModal();
    const observer = new ResizeObserver(position);
    observer.observe(form);
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      panel.close();
    };
  }, [shouldRender]);

  if (!shouldRender) return null;

  return (
    <dialog ref={dialog} data-confirmation={isAnimatingOut ? "closing" : "opening"}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      aria-labelledby="reset-title" aria-describedby="reset-info"
      className="modal-glass modal-glass-light fixed right-auto bottom-auto m-0 -translate-x-1/2 -translate-y-1/2 max-w-[360px] overflow-y-auto rounded-[32px] px-6 pt-10 pb-6 text-center shadow-lg backdrop:bg-slate-950/30">
      <button type="button" onClick={onClose} aria-label="Close confirmation"
        className="absolute top-4 right-5 size-9 cursor-pointer rounded-full text-2xl text-neutral-500 hover:bg-neutral-100">×</button>
      <svg aria-hidden="true" viewBox="0 0 160 130" className="mx-auto mb-8 w-[35%] overflow-visible drop-shadow-[0_15px_10px_#ff237e50]">
        <defs>
          <linearGradient id="mail-body" x2="0" y2="1">
            <stop stopColor="#ff574f"/><stop offset="1" stopColor="#ff3585"/>
          </linearGradient>
          <linearGradient id="mail-flap" x2="0" y2="1">
            <stop stopColor="#ffadbf"/><stop offset=".13" stopColor="#ffb2b9"/>
            <stop offset=".23" stopColor="#fa5967"/><stop offset="1" stopColor="#ff9aa4"/>
          </linearGradient>
        </defs>
        <rect y="12" width="160" height="116" rx="16" fill="url(#mail-body)"/>
        <path fill="#ff255e" d="M0 113 80 49 160 113Q158 128 144 128H16Q2 128 0 113Z"/>
        <path fill="url(#mail-flap)" className="drop-shadow-[0_7px_6px_#cf143a66]"
          d="M12 0H148Q159 0 160 10Q161 16 154 21L87 73Q80 79 73 73L6 21Q-1 16 0 10Q1 0 12 0Z"/>
      </svg>
      <h2 id="reset-title" className="text-2xl font-bold tracking-tight text-black">Email Confirmation</h2>
      <p id="reset-info" className="mt-3 mb-2 text-sm leading-5 text-neutral-600">
        If <strong className="font-medium text-rose-600 [overflow-wrap:anywhere]">{email}</strong> is registered,
        check your inbox for your new password.
      </p>
    </dialog>
  );
}
