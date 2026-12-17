import type { Affiliate } from "./affiliate";
import type { Cents } from "./money";
import type { OrderStatus } from "./order";
import type { StockCategory } from "./stock";

/**
 * "Quem indicou?" do checkout x afiliados aprovados. O cliente escreve o nome de mil jeitos ("@thaisfavero",
 * "Thaís", "THAIS FAVORO", "Grupo da Thaís"): aqui o sistema reconhece de quem é a venda e diz o quanto tem certeza.
 * Nome sem dúvida já vira comissão no banco quando o pedido é pago (`referral_affiliate_for`); aqui entram as vendas
 * que sobraram (erro de digitação, nome repetido, duas pessoas), para o Jota aprovar.
 *
 * Sem import de valor de propósito: o teste (scripts/referral-match-check.ts) roda este arquivo direto no Node.
 */

export const REFERRAL_MATCH_STRENGTHS = ["strong", "medium", "ambiguous"] as const;
export type ReferralMatchStrength = (typeof REFERRAL_MATCH_STRENGTHS)[number];

export const REFERRAL_MATCH_LABEL: Record<ReferralMatchStrength, string> = {
  strong: "Nome igual",
  medium: "Parecido",
  ambiguous: "Pode ser de mais de uma pessoa",
};

export const REFERRAL_MATCH_HINT: Record<ReferralMatchStrength, string> = {
  strong: "O cliente escreveu o nome completo, o @ ou o código do afiliado (aceita pequenos erros de digitação).",
  medium: "O cliente escreveu só o primeiro nome, e só esse afiliado tem esse nome.",
  ambiguous: "O texto cita mais de uma pessoa ou serve para mais de um afiliado. Confira antes de aprovar.",
};

/** O que o reconhecimento precisa saber do afiliado. */
export type ReferralAffiliate = Pick<Affiliate, "id" | "name" | "code" | "email"> & Partial<Pick<Affiliate, "previousCodes">>;

export interface ReferralMatch {
  affiliateId: string;
  strength: ReferralMatchStrength;
}

/** Sem acento, sem @, minúsculo e só letras e números separados por um espaço: "@Thaís_Fávero!" vira "thais favero". */
export function normalizeReferralText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/@/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const tokensOf = (normalized: string): string[] => (normalized ? normalized.split(" ") : []);

/** Palavras em volta do nome que não são pessoa ("Grupo da Thaís", "Curso Thais", "vim pela Thais"). */
const CONTEXT_WORDS = new Set([
  "a", "o", "as", "os", "de", "da", "do", "das", "dos", "na", "no", "nas", "nos", "pela", "pelo", "por", "com", "via", "para", "pra",
  "grupo", "curso", "aula", "aulas", "mentoria", "live", "lives", "canal", "perfil", "comunidade", "turma", "equipe", "time", "professora",
  "professor", "prof", "insta", "instagram", "tiktok", "youtube", "whatsapp", "zap", "story", "stories", "video", "videos", "link",
  "indicacao", "indicou", "indicado", "indicada", "amiga", "amigo", "minha", "meu", "vim", "veio", "foi", "conheci", "soube",
]);

/** Liga duas pessoas: "Dani e Thaís", "Ana ou Bia". Os símbolos (&, /, +, vírgula) viram " e " antes de normalizar. */
const CONNECTOR_WORDS = new Set(["e", "ou", "and"]);
const CONNECTOR_SYMBOLS = /[&/+,;]/g;

const isPersonWord = (word: string) => word.length >= 2 && /[a-z]/.test(word) && !CONTEXT_WORDS.has(word) && !CONNECTOR_WORDS.has(word);

/** O texto cita mais de uma pessoa: tem nome dos dois lados de um "e"/"ou"/"&". */
function mentionsSeveralPeople(raw: string): boolean {
  const words = tokensOf(normalizeReferralText(raw.replace(CONNECTOR_SYMBOLS, " e ")));
  let peopleParts = 0;
  let current = false;
  for (const word of words) {
    if (CONNECTOR_WORDS.has(word)) {
      if (current) peopleParts += 1;
      current = false;
    } else if (isPersonWord(word)) {
      current = true;
    }
  }
  if (current) peopleParts += 1;
  return peopleParts >= 2;
}

/** Distância de edição com troca de letras vizinhas ("thias" x "thais" = 1). */
export function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table: number[][] = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  const at = (i: number, j: number) => table[i]?.[j] ?? Number.POSITIVE_INFINITY;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, at(i - 2, j - 2) + 1);
      const row = table[i];
      if (row) row[j] = best;
    }
  }
  return at(a.length, b.length);
}

/** Quantos erros de digitação o nome completo junto aceita. Com o primeiro nome escrito certo, aceita um a mais. */
function typoLimit(length: number, anchored: boolean): number {
  if (anchored && length >= 10) return 3;
  if (length >= 8) return 2;
  return length >= 5 ? 1 : 0;
}

const MIN_JOINED_ALIAS = 6;
const MIN_FUZZY_FIRST_NAME = 4;

interface Aliases {
  /** Nome completo com espaço: "thais favero". */
  full: string;
  /** Nome completo junto: "thaisfavero". */
  joined: string;
  first: string;
  /** Nome com sobrenome: só ele aceita o nome junto e erro de digitação no nome inteiro. */
  hasSurname: boolean;
  /** Código atual e os antigos (os links já mandados continuam valendo). */
  codes: string[];
  /** Parte do e-mail antes do @, junta ("thais.favero@..." vira "thaisfavero"). Nula se curta ou só número. */
  emailLocal: string | null;
}

function aliasesOf(affiliate: ReferralAffiliate): Aliases {
  const full = normalizeReferralText(affiliate.name);
  const words = tokensOf(full);
  const emailLocal = normalizeReferralText(affiliate.email.split("@")[0] ?? "").replace(/ /g, "");
  return {
    full,
    joined: words.join(""),
    first: words[0] ?? "",
    hasSurname: words.length >= 2,
    codes: [affiliate.code, ...(affiliate.previousCodes ?? [])].map((code) => normalizeReferralText(code).replace(/ /g, "")).filter(Boolean),
    emailLocal: emailLocal.length >= MIN_JOINED_ALIAS && /[a-z]/.test(emailLocal) ? emailLocal : null,
  };
}

/** Uma palavra do texto é o primeiro nome: igual ou, em nome de 4 letras ou mais, com um erro ("thays" x "thais"). */
function isFirstName(word: string, first: string): boolean {
  if (!first || CONTEXT_WORDS.has(word)) return false;
  if (word === first) return true;
  return first.length >= MIN_FUZZY_FIRST_NAME && word.length >= 3 && word[0] === first[0] && editDistance(word, first) <= 1;
}

/** Pedaços do texto que podem ser o nome completo junto: o texto todo, cada palavra e cada par de palavras vizinhas. */
function joinedCandidates(words: readonly string[]): string[] {
  const pairs = words.slice(1).map((word, index) => `${words[index] ?? ""}${word}`);
  return [words.join(""), ...words, ...pairs];
}

type Level = "strong" | "medium" | "shared";

function levelFor(words: readonly string[], spaced: string, aliases: Aliases, firstNameShared: boolean): Level | null {
  const hasFirstName = words.some((word) => isFirstName(word, aliases.first));
  const containsAlias = (alias: string | null) => alias !== null && words.some((word) => word.includes(alias));
  if (aliases.hasSurname && ` ${spaced} `.includes(` ${aliases.full} `)) return "strong";
  if (aliases.hasSurname && aliases.joined.length >= MIN_JOINED_ALIAS && containsAlias(aliases.joined)) return "strong";
  if (aliases.codes.some(containsAlias) || containsAlias(aliases.emailLocal)) return "strong";
  if (aliases.hasSurname) {
    const limit = typoLimit(aliases.joined.length, hasFirstName);
    if (limit > 0 && joinedCandidates(words).some((candidate) => editDistance(candidate, aliases.joined) <= limit)) return "strong";
  }
  if (!hasFirstName) return null;
  return firstNameShared ? "shared" : "medium";
}

const LEVEL_RANK: Record<Level, number> = { strong: 3, medium: 2, shared: 1 };

/**
 * De qual afiliado aprovado é o "quem indicou". Nome completo (com espaço, junto, com @ ou com até 2 ou 3 erros),
 * código ou e-mail: "strong". Só o primeiro nome, de um afiliado só: "medium". Texto que cita duas pessoas, primeiro
 * nome que mais de um afiliado tem ou empate entre afiliados: "ambiguous" para cada um. Sem nada: lista vazia.
 */
export function matchReferral(referredBy: string, affiliates: readonly ReferralAffiliate[]): ReferralMatch[] {
  const spaced = normalizeReferralText(referredBy);
  const words = tokensOf(spaced);
  if (words.length === 0) return [];

  const aliases = affiliates.map((affiliate) => ({ affiliate, aliases: aliasesOf(affiliate) }));
  const firstNameCount = new Map<string, number>();
  for (const { aliases: item } of aliases) firstNameCount.set(item.first, (firstNameCount.get(item.first) ?? 0) + 1);

  const leveled = aliases.flatMap(({ affiliate, aliases: item }) => {
    const level = levelFor(words, spaced, item, (firstNameCount.get(item.first) ?? 0) > 1);
    return level ? [{ affiliateId: affiliate.id, level }] : [];
  });
  if (leveled.length === 0) return [];

  const bestRank = Math.max(...leveled.map((item) => LEVEL_RANK[item.level]));
  const best = leveled.filter((item) => LEVEL_RANK[item.level] === bestRank);
  const sure = best.length === 1 && !mentionsSeveralPeople(referredBy);
  return best.map(({ affiliateId, level }) => ({
    affiliateId,
    strength: sure && level !== "shared" ? level : "ambiguous",
  }));
}

// ---------------------------------------------------------------------------
// Vendas para conferir
// ---------------------------------------------------------------------------

/**
 * Pedido pago ou entregue, sem afiliado e sem comissão, em que o cliente escreveu quem indicou e o Jota ainda não
 * disse "não é dela/dele". Igual a `referral_match_candidates` no banco.
 */
export interface ReferralCandidateOrder {
  code: string;
  /** Código do pedido principal do carrinho (nulo fora de carrinho). */
  cartCode: string | null;
  createdAt: string;
  deliveredAt: string | null;
  status: Extract<OrderStatus, "paid" | "delivered">;
  customerName: string;
  referredBy: string;
  accountId: string | null;
  accountHandle: string;
  /** Tipo e seguidores da conta, para a prévia da comissão (regras por tipo de conta). Nulos se a conta foi apagada. */
  accountCategory: StockCategory | null;
  accountFollowers: number | null;
  total: Cents;
}

/** Uma venda: o pedido sozinho ou o carrinho inteiro (aprovar atribui o carrinho todo de uma vez). */
export interface ReferralSale {
  /** Código que vai para a aprovação: o do pedido ou o do principal do carrinho. */
  code: string;
  orders: ReferralCandidateOrder[];
  createdAt: string;
  deliveredAt: string | null;
  customerName: string;
  referredBy: string;
  total: Cents;
}

/** Junta os pedidos de um mesmo carrinho numa venda só, a mais nova primeiro. */
export function referralSalesOf(orders: readonly ReferralCandidateOrder[]): ReferralSale[] {
  const sales = new Map<string, ReferralCandidateOrder[]>();
  for (const order of orders) {
    const code = order.cartCode ?? order.code;
    sales.set(code, [...(sales.get(code) ?? []), order]);
  }
  return [...sales.entries()]
    .map(([code, items]): ReferralSale => {
      const lead = items.find((order) => order.code === code) ?? items[0];
      return {
        code,
        orders: items,
        createdAt: lead?.createdAt ?? "",
        deliveredAt: lead?.deliveredAt ?? null,
        customerName: lead?.customerName ?? "",
        referredBy: lead?.referredBy ?? "",
        total: items.reduce((sum, order) => sum + order.total, 0),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * A venda só entra para o afiliado se foi feita depois que ele foi aprovado no programa. Venda anterior já foi
 * tratada fora dele (por exemplo, como parceira) e aprovar de novo pagaria duas vezes.
 */
export function soldWhileAffiliate(sale: Pick<ReferralSale, "createdAt">, affiliate: Pick<Affiliate, "approvedAt">): boolean {
  if (affiliate.approvedAt === null) return true;
  return Date.parse(sale.createdAt) >= Date.parse(affiliate.approvedAt);
}
