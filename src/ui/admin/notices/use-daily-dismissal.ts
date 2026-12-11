import { useCallback, useState } from "react";

const keyOf = (name: string, date: string) => `jota:notice:${name}:${date}`;

function wasDismissed(name: string, date: string): boolean {
  try {
    return window.localStorage.getItem(keyOf(name, date)) !== null;
  } catch {
    return false;
  }
}

/**
 * Aviso que aparece uma vez por dia neste aparelho: depois de fechado, só volta no dia seguinte.
 * `date` é o dia (AAAA-MM-DD) no horário de Brasília.
 */
export function useDailyDismissal(name: string, date: string) {
  const [dismissedOn, setDismissedOn] = useState<string | null>(() => (wasDismissed(name, date) ? date : null));

  const dismiss = useCallback(() => {
    setDismissedOn(date);
    try {
      window.localStorage.setItem(keyOf(name, date), new Date().toISOString());
    } catch (error) {
      console.error("Não foi possível lembrar que o aviso foi fechado", error);
    }
  }, [name, date]);

  return { dismissed: dismissedOn === date || wasDismissed(name, date), dismiss };
}
