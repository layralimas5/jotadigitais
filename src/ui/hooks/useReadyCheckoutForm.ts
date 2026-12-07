import { useState, type FormEvent } from "react";
import { readyCheckoutSchema } from "@/application/schemas";
import type { LeadSource } from "@/domain/lead";
import { normalizeWhatsapp } from "@/domain/whatsapp-number";
import { forgetSavedCheckout, loadSavedCheckout, saveCheckout } from "@/ui/lib/saved-checkout";
import {
  errorsOf,
  savedOf,
  sourceOf,
  valuesFrom,
  type CheckoutField,
  type CheckoutValues,
  type FieldErrors,
} from "./useCheckoutForm";

const FIELD_ORDER: CheckoutField[] = ["name", "whatsapp", "whatsappConfirm", "document", "source", "referredBy"];

function validate(values: CheckoutValues, defaultSource: LeadSource | null): FieldErrors {
  const result = readyCheckoutSchema.safeParse({ ...values, source: sourceOf(values, defaultSource) || null });
  const errors = result.success ? {} : errorsOf(result.error);
  if (!errors.whatsapp && normalizeWhatsapp(values.whatsappConfirm) !== normalizeWhatsapp(values.whatsapp)) {
    errors.whatsappConfirm = values.whatsappConfirm
      ? "Os dois números não estão iguais. Confira o WhatsApp."
      : "Digite o WhatsApp de novo para confirmar.";
  }
  return errors;
}

/**
 * "Deixar meus dados prontos": preenche os dados do checkout sem escolher conta e guarda neste aparelho, no mesmo
 * lugar que o checkout usa. Na remessa, o checkout de qualquer conta já abre preenchido.
 */
export function useReadyCheckoutForm(defaultSource: LeadSource | null) {
  const [hadSaved] = useState(() => loadSavedCheckout() !== null);
  const [values, setValues] = useState<CheckoutValues>(() => valuesFrom(loadSavedCheckout(), 0));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saved, setSaved] = useState(false);

  const change = (next: CheckoutValues) => {
    setValues(next);
    setSaved(false);
    if (submitted) setErrors(validate(next, defaultSource));
  };

  const setField = <K extends CheckoutField>(field: K, value: CheckoutValues[K]) => change({ ...values, [field]: value });

  /** Trocar entre Brasil e fora muda o formato do número: os dois campos de WhatsApp recomeçam. */
  const setAbroad = (abroad: boolean) => change({ ...values, abroad, whatsapp: "", whatsappConfirm: "" });

  const forget = () => {
    forgetSavedCheckout();
    setValues(valuesFrom(null, 0));
    setErrors({});
    setSubmitted(false);
    setSaved(false);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    const nextErrors = validate(values, defaultSource);
    setErrors(nextErrors);
    const first = FIELD_ORDER.find((field) => nextErrors[field]);
    if (first) {
      event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    saveCheckout(savedOf({ ...values, source: sourceOf(values, defaultSource) }));
    setSaved(true);
  };

  return { values, errors, setField, setAbroad, handleSubmit, forget, saved, hadSaved };
}
