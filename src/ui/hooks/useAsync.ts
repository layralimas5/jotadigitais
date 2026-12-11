import { useCallback, useEffect, useState } from "react";
import { reportIfUnexpected } from "@/application/error-reporting";

export type AsyncState<T> =
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: Error };

interface UseAsyncOptions {
  /** Mantém o último resultado na tela enquanto recarrega (evita piscar ao filtrar). */
  keepPrevious?: boolean;
}

function toError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error("Algo deu errado. Tente novamente.");
}

export function useAsync<T>(
  load: () => Promise<T>,
  key: string,
  { keepPrevious = false }: UseAsyncOptions = {},
): AsyncState<T> & { retry: () => void; stale: boolean } {
  const [state, setState] = useState<AsyncState<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [settledKey, setSettledKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState((previous) =>
      previous.status === "loading" || (keepPrevious && previous.status === "success") ? previous : { status: "loading" },
    );
    load().then(
      (data) => {
        if (cancelled) return;
        setState({ status: "success", data });
        setSettledKey(key);
      },
      (reason: unknown) => {
        if (cancelled) return;
        console.error(reason);
        reportIfUnexpected(reason);
        // Recarga em segundo plano que falha (rede caiu ao voltar do app do banco) não tira da tela o que já estava certo.
        setState((previous) => (keepPrevious && previous.status === "success" ? previous : { status: "error", error: toError(reason) }));
        setSettledKey(key);
      },
    );
    return () => {
      cancelled = true;
    };
    // `load` muda a cada render; a identidade da leitura é dada por `key`.
  }, [key, attempt, keepPrevious]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  // Com keepPrevious, o que está na tela ainda é da leitura anterior até a nova chegar (ex.: a lista do filtro de antes).
  const stale = state.status === "success" && settledKey !== key;
  return { ...state, retry, stale };
}
