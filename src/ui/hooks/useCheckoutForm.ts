import { useState, type FormEvent } from "react";
import type { z } from "zod";
import { checkoutSchema, fieldErrorsOf, type CheckoutData, type CheckoutInput } from "@/application/schemas";
import type { LeadSource } from "@/domain/lead";
import { formatCentsInput, parseMoneyToCents, type Cents } from "@/domain/money";
import { checkSplit, type PaymentPlan } from "@/domain/payment";
import { formatInternationalInput, normalizeWhatsapp } from "@/domain/whatsapp-number";
import { forgetSavedCheckout, loadSavedCheckout, saveCheckout, type SavedCheckout } from "@/ui/lib/saved-checkout";

/** Primeiro nível da escolha: Pix, um cartão ou dividir em duas partes. */
export type PaymentChoice = "pix" | "card" | "split";
export type SplitKind = Extract<PaymentPlan, "two_cards" | "card_pix">;

export type CheckoutValues = Omit<CheckoutInput, "acceptedTerms" | "source" | "referredBy" | "paymentMethod" | "firstPartCents"> & {
  acceptedTerms: boolean;
  /** Vazio até a pessoa escolher. */
  source: LeadSource | "";
  referredBy: string;
  /** Vazio até a pessoa escolher: o Pix só aparece quando o Jota configurou a chave. */
  paymentChoice: PaymentChoice | "";
  splitKind: SplitKind;
  /** Valor do primeiro cartão, como a pessoa digitou ("185,00"). */
  firstPart: string;
  /** Mora fora do Brasil: o WhatsApp vai com "+" e o código do país, e aparece o aviso de proxy e emulador. */
  abroad: boolean;
  /** O número digitado de novo, para não entregar a conta no WhatsApp errado. Só a tela confere. */
  whatsappConfirm: string;
};
export type CheckoutField = keyof CheckoutValues;
type FieldErrors = Partial<Record<CheckoutField, string>>;

const INITIAL_VALUES: CheckoutValues = {
  name: "",
  whatsapp: "",
  whatsappConfirm: "",
  abroad: false,
  document: "",
  source: "",
  referredBy: "",
  paymentChoice: "",
  splitKind: "two_cards",
  firstPart: "",
  acceptedTerms: false,
};

/** Ordem dos campos na tela: o foco vai para o primeiro com erro. */
const FIELD_ORDER: CheckoutField[] = ["name", "whatsapp", "whatsappConfirm", "document", "source", "referredBy", "paymentChoice", "firstPart", "acceptedTerms"];

export const planOf = (values: Pick<CheckoutValues, "paymentChoice" | "splitKind">): PaymentPlan | null =>
  values.paymentChoice === "split" ? values.splitKind : values.paymentChoice || null;

/** Metade do total, arredondada para reais inteiros: ponto de partida da divisão. */
export const halfOf = (total: Cents) => formatCentsInput(Math.round(total / 200) * 100);

/** Máscara do campo: (11) 91234-5678 para o Brasil; +351925812020 para quem mora fora. */
export const formatWhatsappInput = (raw: string, abroad: boolean): string =>
  abroad ? formatInternationalInput(raw) : formatWhatsapp(raw);

export function formatWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function errorsOf(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as CheckoutField | undefined;
    if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
  }
  return fieldErrors;
}

/** Com uma opção só de origem, ela vale mesmo sem a pessoa mexer no campo. */
export const sourceOf = (values: Pick<CheckoutValues, "source">, defaultSource: LeadSource | null): LeadSource | "" =>
  values.source || defaultSource || "";

function validate(values: CheckoutValues, total: Cents, defaultSource: LeadSource | null): { data: CheckoutData | null; errors: FieldErrors } {
  const split = values.paymentChoice === "split";
  const firstPartCents = split ? parseMoneyToCents(values.firstPart) : null;
  const result = checkoutSchema.safeParse({
    ...values,
    source: sourceOf(values, defaultSource),
    paymentMethod: planOf(values),
    firstPartCents: Number.isNaN(firstPartCents) ? null : firstPartCents,
  });
  const errors: FieldErrors = result.success ? {} : errorsOf(result.error);
  // O schema fala em paymentMethod; na tela, o campo é a escolha (Pix, cartão ou dividir).
  const schemaErrors = result.success ? {} : (fieldErrorsOf(result.error) as Record<string, string | undefined>);
  if (schemaErrors.paymentMethod) errors.paymentChoice = schemaErrors.paymentMethod;
  if (!errors.whatsapp && normalizeWhatsapp(values.whatsappConfirm) !== normalizeWhatsapp(values.whatsapp)) {
    errors.whatsappConfirm = values.whatsappConfirm
      ? "Os dois números não estão iguais. Confira o WhatsApp antes de seguir."
      : "Digite o WhatsApp de novo para confirmar.";
  }
  if (split) {
    const check = checkSplit(total, Number.isNaN(firstPartCents) ? null : firstPartCents);
    if (!check.ok) errors.firstPart = check.message;
  }
  return result.success && !errors.firstPart && !errors.whatsappConfirm ? { data: result.data, errors } : { data: null, errors };
}

/** Dados guardados de uma compra anterior: o WhatsApp já foi conferido naquela vez. */
const valuesFrom = (saved: SavedCheckout | null, total: Cents): CheckoutValues => ({
  ...INITIAL_VALUES,
  firstPart: halfOf(total),
  ...(saved && { ...saved, whatsappConfirm: saved.whatsapp }),
});

const savedOf = (values: CheckoutValues): SavedCheckout => ({
  name: values.name,
  whatsapp: values.whatsapp,
  abroad: values.abroad,
  document: values.document,
  source: values.source,
  referredBy: values.referredBy,
  paymentChoice: values.paymentChoice,
});

/**
 * Checkout numa tela só com validação zod; depois da primeira tentativa, cada campo é revalidado enquanto a pessoa corrige.
 * Com "Lembrar meus dados" marcado, a próxima compra neste aparelho já abre preenchida.
 */
export function useCheckoutForm(total: Cents, onValid: (data: CheckoutData) => void, defaultSource: LeadSource | null = null) {
  const [saved] = useState(loadSavedCheckout);
  const [prefilled, setPrefilled] = useState(saved !== null);
  const [remember, setRemember] = useState(true);
  const [values, setValues] = useState<CheckoutValues>(() => valuesFrom(saved, total));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);

  const setField = <K extends CheckoutField>(field: K, value: CheckoutValues[K]) => {
    const next = { ...values, [field]: value };
    setValues(next);
    if (submitted) setErrors(validate(next, total, defaultSource).errors);
  };

  /** Trocar entre Brasil e fora muda o formato do número: os dois campos de WhatsApp recomeçam. */
  const setAbroad = (abroad: boolean) => {
    const next = { ...values, abroad, whatsapp: "", whatsappConfirm: "" };
    setValues(next);
    if (submitted) setErrors(validate(next, total, defaultSource).errors);
  };

  /** Outra pessoa no mesmo aparelho: apaga o que estava guardado e limpa o formulário. */
  const forgetSaved = () => {
    forgetSavedCheckout();
    setPrefilled(false);
    setValues(valuesFrom(null, total));
    setErrors({});
    setSubmitted(false);
  };

  /** Pedido registrado: guarda (ou apaga) os dados conforme a escolha do cliente. */
  const persistChoice = () => {
    if (remember) saveCheckout(savedOf(values));
    else forgetSavedCheckout();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    const result = validate(values, total, defaultSource);
    setErrors(result.errors);
    if (result.data) {
      onValid(result.data);
      return;
    }
    const first = FIELD_ORDER.find((field) => result.errors[field]);
    if (first) event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  return { values, errors, setField, setAbroad, handleSubmit, prefilled, remember, setRemember, forgetSaved, persistChoice };
}
