import { useCallback, useState } from "react";
import { container } from "@/app/container";
import { ValidationError } from "@/application/schemas";
import { submitSiteFeedback } from "@/application/use-cases";

export type SiteFeedbackState =
  | { status: "idle" }
  | { status: "submitting" }
  | { status: "done" }
  | { status: "error"; message: string; fieldErrors: Record<string, string> };

/** Envio da ouvidoria do site. */
export function useSiteFeedback() {
  const [state, setState] = useState<SiteFeedbackState>({ status: "idle" });

  const submit = useCallback(async (raw: unknown) => {
    setState({ status: "submitting" });
    try {
      await submitSiteFeedback(container.store, raw);
      setState({ status: "done" });
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : "Não foi possível enviar. Tente de novo.";
      setState({ status: "error", message, fieldErrors: error instanceof ValidationError ? error.fieldErrors : {} });
    }
  }, []);

  const reset = useCallback(() => setState({ status: "idle" }), []);

  return { state, submit, reset };
}
