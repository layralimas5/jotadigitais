import { CircleDollarSign, LayoutGrid, Rocket, ShoppingBag, UserRound, type LucideIcon } from "lucide-react";
import { ACCOUNT_KIND_LABEL, type AccountKind } from "@/domain/account-kind";
import { PLATFORM_LABEL, type Platform } from "@/domain/platform";
import type { CatalogCard } from "@/domain/site-content";

/** Nome de cada card da vitrine (o editor da aba Site usa os mesmos). */
export const CATALOG_CARD_LABEL: Record<CatalogCard, string> = {
  all: "Todas as contas",
  shop_full: "TikTok Shop ativo",
  shop_pilot: "TikTok Shop piloto",
  tiktok_monetized: "TikTok monetizado",
  tiktok: "TikTok sem Shop",
  instagram: PLATFORM_LABEL.instagram,
  youtube: PLATFORM_LABEL.youtube,
  facebook: PLATFORM_LABEL.facebook,
};

/** Ícone do card de todas e dos tipos de TikTok; Instagram, YouTube e Facebook usam o símbolo da rede. */
export const CATALOG_CARD_ICON: Partial<Record<CatalogCard, LucideIcon>> = {
  all: LayoutGrid,
  shop_full: ShoppingBag,
  shop_pilot: Rocket,
  tiktok_monetized: CircleDollarSign,
  tiktok: UserRound,
};

interface ListSlice {
  card: CatalogCard | null;
  platform: Platform | undefined;
  kind: AccountKind | undefined;
}

/** Título da lista de contas: o card escolhido, o recorte vindo da página da conta ou a rede. */
export function listTitleOf({ card, platform, kind }: ListSlice): string {
  if (kind) return ACCOUNT_KIND_LABEL[kind];
  if (card) return CATALOG_CARD_LABEL[card];
  return platform ? `Contas de ${PLATFORM_LABEL[platform]}` : CATALOG_CARD_LABEL.all;
}
