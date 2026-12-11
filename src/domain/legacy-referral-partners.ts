import type { Partner } from "./partner";
import { normalizeReferralName } from "./referral";

/**
 * Programa antigo de pontos por indicação (aba Parceiros) virou Afiliados (chamado "painel de afiliados", 11/12).
 * Quem só indicava clientes passa a ser afiliado por convite; aqui fica quem ainda falta convidar.
 */

/** O mínimo de um afiliado ou convite para saber se a pessoa do programa antigo já migrou. */
export interface AffiliateIdentity {
  name: string;
  whatsapp: string | null;
  partnerId?: string | null;
}

const onlyDigits = (value: string | null | undefined) => (value ?? "").replace(/\D/g, "");

/** Mesmo número com ou sem o 55 na frente. */
function sameWhatsapp(a: string | null, b: string | null): boolean {
  const left = onlyDigits(a).replace(/^55(?=\d{10,11}$)/, "");
  const right = onlyDigits(b).replace(/^55(?=\d{10,11}$)/, "");
  return left.length >= 10 && left === right;
}

/** "Thais" cobre "Thais Favero": o nome do parceiro inteiro aparece no começo do nome do afiliado. */
function sameName(partnerName: string, affiliateName: string): boolean {
  const partner = normalizeReferralName(partnerName);
  const affiliate = normalizeReferralName(affiliateName);
  return partner.length > 0 && (affiliate === partner || affiliate.startsWith(`${partner} `));
}

export function isAlreadyAffiliate(partner: Partner, people: readonly AffiliateIdentity[]): boolean {
  return people.some(
    (person) => person.partnerId === partner.id || sameWhatsapp(partner.whatsapp, person.whatsapp) || sameName(partner.name, person.name),
  );
}

/** Parceiros ativos do programa antigo que ainda não são afiliados nem têm convite. */
export function partnersToInvite(partners: readonly Partner[], people: readonly AffiliateIdentity[]): Partner[] {
  return partners.filter((partner) => partner.active && !isAlreadyAffiliate(partner, people));
}
