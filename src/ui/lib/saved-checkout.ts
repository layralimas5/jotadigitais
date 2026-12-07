import { z } from "zod";
import { LEAD_SOURCES } from "@/domain/lead";

/**
 * Dados do checkout guardados neste aparelho, só quando o cliente deixa "Lembrar meus dados" marcado. Ficam guardados
 * enquanto ele preenche, mesmo sem finalizar: na volta (uma remessa nova, por exemplo) o formulário já vem preenchido. Dado de cartão nunca passa por aqui: ele é
 * digitado na tela da InfinitePay.
 */
const STORAGE_KEY = "jd:checkout-dados";

const savedCheckoutSchema = z.object({
  name: z.string().max(120),
  whatsapp: z.string().max(40),
  abroad: z.boolean(),
  document: z.string().max(20),
  source: z.union([z.enum(LEAD_SOURCES), z.literal("")]),
  referredBy: z.string().max(120),
  paymentChoice: z.enum(["pix", "card", "split", ""]),
});

export type SavedCheckout = z.infer<typeof savedCheckoutSchema>;

export function loadSavedCheckout(): SavedCheckout | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = savedCheckoutSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
    window.localStorage.removeItem(STORAGE_KEY);
    return null;
  } catch {
    // Sem localStorage (aba anônima restrita) ou JSON corrompido: o formulário abre vazio, como antes.
    return null;
  }
}

export function saveCheckout(data: SavedCheckout): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedCheckoutSchema.parse(data)));
  } catch {
    // Sem localStorage os dados não ficam guardados: o checkout segue normal, só não abre preenchido na volta.
  }
}

export function forgetSavedCheckout(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sem localStorage não há nada guardado para apagar.
  }
}
