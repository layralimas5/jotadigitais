import type { AccountDevice } from "./account-device";
import type { Cents } from "./money";
import type { Platform } from "./platform";

export const ACCOUNT_STATUSES = ["available", "reserved", "sold"] as const;

export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** TikTok Shop em modo piloto (alguns produtos ainda bloqueados), ativo por completo ou sem Shop. O Jota marca na ficha. */
export const SHOP_TIERS = ["pilot", "full", "none"] as const;

export type ShopTier = (typeof SHOP_TIERS)[number];

export const FULL_SHOP_MIN_FOLLOWERS = 2000;

/** Para entrar no Programa de Parcerias do YouTube o canal precisa de 1.000 inscritos e 4.000 horas. */
export const YOUTUBE_PARTNER_MIN_SUBSCRIBERS = 1000;
export const YOUTUBE_PARTNER_MIN_WATCH_HOURS = 4000;

export interface TikTokStats {
  likes: number;
  following: number;
  /** Recebe pelo Programa de Recompensas para Criadores (ou outro recurso de monetização do TikTok). */
  monetized: boolean;
  /** Situação do TikTok Shop marcada na ficha. Contas de antes da marcação vêm sem: vale a regra dos seguidores. */
  shop?: ShopTier;
}

export interface InstagramStats {
  posts: number;
  following: number;
  /** Conta profissional (criador ou comercial), com painel e estatísticas. */
  professional: boolean;
  /** Recebe por bônus, assinaturas, presentes ou parcerias pagas. */
  monetized: boolean;
  /** Loja do Instagram (Instagram Shopping) ativa, marcada na ficha. Contas de antes da marcação vêm sem: sem Shop. */
  shop?: boolean;
}

export interface YouTubeStats {
  views: number;
  videos: number;
  /** Horas de exibição públicas nos últimos 12 meses. */
  watchHours: number;
  monetized: boolean;
}

export type FacebookKind = "page" | "profile";

export interface FacebookStats {
  kind: FacebookKind;
  likes: number;
  monetized: boolean;
}

export interface PlatformStatsMap {
  tiktok: TikTokStats;
  instagram: InstagramStats;
  youtube: YouTubeStats;
  facebook: FacebookStats;
}

/** Rede e dados próprios dela andam juntos: o TypeScript não deixa misturar estatísticas de redes diferentes. */
export type PlatformStats = { [P in Platform]: { platform: P; stats: PlatformStatsMap[P] } }[Platform];

export interface AccountBase {
  slug: string;
  displayName: string;
  handle: string;
  niche: string | null;
  /** Código do país em que a conta foi criada (ver `Country`). */
  country: string;
  /** Seguidores, ou inscritos no YouTube. */
  followers: number;
  /** O que o cliente paga: carrinho, checkout e cupom partem daqui. */
  price: Cents;
  /** Valor anterior da oferta, riscado ao lado do preço ("de R$ 550,00 por R$ 499,00"). Nulo = sem oferta. */
  compareAtPrice: Cents | null;
  status: AccountStatus;
  description: string | null;
  /** A mesma foto de perfil usada na rede social. Sem ela, o site mostra as iniciais. */
  avatarUrl: string | null;
  images: string[];
  listedAt: string;
  /** Parceiro que forneceu a conta. Nulo quando a conta é da própria loja. */
  partnerId: string | null;
  /** Link do perfil na rede, usado para puxar os números. */
  profileUrl: string | null;
  /** Quando os números foram puxados da rede pela última vez. */
  statsSyncedAt: string | null;
  /** O que o Jota escolhe para enfeitar o mockup do celular na página da conta. */
  mockup: AccountMockup;
  /** Ficha técnica escrita na ficha da conta. Nula = automática (rede, números e linhas fixas da aba Site). */
  specs: AccountSpec[] | null;
  /** Etiquetas que o Jota cria (ex.: "Nicho quente", "Pronta pra live"). Aparecem no card e na página da conta. */
  tags: string[];
  /** Aparelho em que a conta está logada: vai na mensagem de entrega. Nulo = não informado. */
  device: AccountDevice | null;
}

/** Desconto da oferta em porcentagem inteira (550 → 499 = 9%). Nulo quando a conta não está em oferta. */
export function discountPercentOf(account: Pick<AccountBase, "price" | "compareAtPrice">): number | null {
  const { price, compareAtPrice } = account;
  if (compareAtPrice === null || compareAtPrice <= price) return null;
  return Math.max(1, Math.floor(((compareAtPrice - price) / compareAtPrice) * 100));
}

/** Mesmo limite da checagem `accounts_tags` no banco. */
export const MAX_ACCOUNT_TAGS = 5;
export const MAX_ACCOUNT_TAG_LENGTH = 24;

/** Uma linha da ficha técnica na página da conta. */
export interface AccountSpec {
  label: string;
  value: string;
}

/** Mesmo limite da checagem `accounts_specs` no banco. */
export const MAX_ACCOUNT_SPECS = 20;

/** Fotos de posts que cabem no mockup: a grade do Instagram tem 9. */
export const MAX_MOCKUP_POSTS = 9;

export interface AccountMockup {
  bio: string | null;
  /** Capa do canal (YouTube) ou da página (Facebook). */
  coverUrl: string | null;
  /** Grade do Instagram, capas de vídeo do YouTube, foto do post do Facebook. */
  posts: string[];
}

export const EMPTY_MOCKUP: AccountMockup = { bio: null, coverUrl: null, posts: [] };

/** Dados que o administrador preenche. */
export type AccountData = AccountBase & PlatformStats;

/** Conta banida em observação: segue vendida e fora da vitrine até o Jota decidir o que fazer com ela. */
export interface AccountBan {
  bannedAt: string;
  note: string | null;
}

export type Account = AccountData & {
  id: string;
  /** Prazo da reserva feita no checkout. `null` quando não há reserva ou o pagamento já foi confirmado. */
  reservedUntil: string | null;
  /** Nome do país, lido junto com a conta. */
  countryName: string;
  /** Quem da equipe anunciou a conta. Só o painel lê; nulo nas contas de antes desse registro. */
  announcedBy?: string | null;
  /** Só o painel lê; nulo quando a conta não está em observação. */
  ban?: AccountBan | null;
};

export type AccountOf<P extends Platform> = Extract<Account, { platform: P }>;

/** Redes com que a loja trabalha hoje. Facebook segue aceito só nas contas que já existiam. */
export const MONETIZED_PLATFORMS = ["tiktok", "instagram", "youtube"] as const satisfies readonly Platform[];

export const isMonetized = (account: Pick<Account, "stats">) => account.stats.monetized === true;

/** Reserva vencida sem pagamento devolve a conta para a vitrine sem depender de rotina agendada. */
export function effectiveStatus(
  status: AccountStatus,
  reservedUntil: string | null,
  now: Date = new Date(),
): AccountStatus {
  if (status === "reserved" && reservedUntil && new Date(reservedUntil).getTime() <= now.getTime()) {
    return "available";
  }
  return status;
}

/** O que o Jota marcou na ficha; sem marcação (conta antiga), a regra dos 2 mil seguidores. */
export function shopTierOf(account: { followers: number; stats: Pick<TikTokStats, "shop"> }): ShopTier {
  return account.stats.shop ?? (account.followers >= FULL_SHOP_MIN_FOLLOWERS ? "full" : "pilot");
}

/** "nicho quente, Nicho Quente , live" vira ["nicho quente", "live"]: espaços sobrando e repetidas saem. */
export function normalizeAccountTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  return tags
    .map((tag) => tag.trim().replace(/\s+/g, " "))
    .filter((tag) => {
      const key = tag.toLowerCase();
      if (!tag || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function followersToFullShop(account: Pick<Account, "followers">): number {
  return Math.max(FULL_SHOP_MIN_FOLLOWERS - account.followers, 0);
}

const NEW_LISTING_DAYS = 7;
const DAY_MS = 86_400_000;

export function isNewListing(account: Pick<Account, "listedAt">, now: Date = new Date()): boolean {
  return now.getTime() - new Date(account.listedAt).getTime() < NEW_LISTING_DAYS * DAY_MS;
}

export function isPurchasable(account: Pick<Account, "status">): boolean {
  return account.status === "available";
}

/** Conta vendida sai da vitrine; a página dela continua no ar para quem tem o link (o comprador, por exemplo). */
export function isListedInStore(account: Pick<Account, "status">): boolean {
  return account.status !== "sold";
}

const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("pt-BR");

export function formatCount(value: number): string {
  return value < 10_000 ? full.format(value) : compact.format(value);
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
