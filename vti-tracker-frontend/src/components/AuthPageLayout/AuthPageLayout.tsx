import React from "react";
import loginBg from "../../assets/login-scene.jpg";

export default function AuthPageLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden px-4 py-8">

      <img src={loginBg} alt="" className="login-scene-fill pointer-events-none" aria-hidden />
      <img src={loginBg} alt="" className="login-scene-photo pointer-events-none" aria-hidden />
      <div className="pointer-events-none fixed inset-0 bg-[#140c28]/20" aria-hidden />

      <div className="liquid-glass-card relative z-10 w-full max-w-[420px] px-8 pt-9 pb-8">
        <div className="relative z-10 [text-shadow:0_1px_3px_rgba(0,0,0,0.2)]">
          {children}
        </div>
      </div>
    </div>
  );
}
