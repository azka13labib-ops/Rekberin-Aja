"use client";

import { useEffect, useState } from "react";

export function useCountdown(targetIso: string | null): number | null {
  const [remaining, setRemaining] = useState<number | null>(() =>
    targetIso ? Math.max(0, Math.round((new Date(targetIso).getTime() - Date.now()) / 1000)) : null
  );

  useEffect(() => {
    if (!targetIso) {
      setRemaining(null);
      return;
    }
    const end = new Date(targetIso).getTime();
    const tick = () => {
      setRemaining(Math.max(0, Math.round((end - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [targetIso]);

  return remaining;
}
