import { useEffect, useEffectEvent } from "react";

export function useSuccessAutoClose(visible: boolean, onClose: () => void) {
  const close = useEffectEvent(onClose);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => close(), 5000);
    return () => window.clearTimeout(timer);
  }, [visible]);
}
