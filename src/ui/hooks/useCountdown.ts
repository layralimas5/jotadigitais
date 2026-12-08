import { useEffect, useState } from "react";

const TICK_MS = 1000;

/** Segundos inteiros até `iso`, no relógio deste aparelho. Nunca negativo. */
export function secondsUntil(iso: string): number {
  return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000));
}

/** "04:59". */
export const formatClock = (seconds: number): string =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

/** Segundos que faltam até `iso`, atualizados a cada segundo. Para no zero. */
export function useCountdown(iso: string): number {
  const [left, setLeft] = useState(() => secondsUntil(iso));

  useEffect(() => {
    setLeft(secondsUntil(iso));
    const timer = window.setInterval(() => setLeft(secondsUntil(iso)), TICK_MS);
    return () => window.clearInterval(timer);
  }, [iso]);

  return left;
}
