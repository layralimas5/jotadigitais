import { useMemo, useRef } from "react";
import type { AccountFilter } from "@/application/ports";
import type { Account } from "@/domain/account";
import type { AccountKind } from "@/domain/account-kind";
import { OTHER_NETWORKS_FIRST, type Platform } from "@/domain/platform";
import type { StockCategory } from "@/domain/stock";
import { isStockAlertCategory, type StockAlertCategory } from "@/domain/stock-alert";
import { Button } from "@/ui/components/Button";
import { AccountCard, AccountCardSkeleton } from "@/ui/components/account/AccountCard";
import { Reveal, RevealItem } from "@/ui/components/Reveal";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { StockAlertButton } from "@/ui/components/stock-alert/StockAlertButton";
import { StorefrontClosed, useStorefrontClosed } from "@/ui/components/stock-alert/StorefrontClosed";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { useAccounts } from "@/ui/hooks/useStore";
import { CatalogFilters } from "@/ui/sections/catalog/CatalogFilters";
import { CountryPicker } from "@/ui/sections/catalog/CountryPicker";
import { CatalogIntro } from "@/ui/sections/catalog/CatalogIntro";
import { CategoryPicker } from "@/ui/sections/catalog/CategoryPicker";
import { PreorderOffer } from "@/ui/sections/catalog/PreorderOffer";
import { ResultsHeader } from "@/ui/sections/catalog/ResultsHeader";
import { listTitleOf } from "@/ui/sections/catalog/category-view";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { FOLLOWER_RANGES, selectedCardOf, useCatalogParams } from "@/ui/sections/catalog/useCatalogParams";

/** No TikTok a pessoa escolhe entre Shop, monetizada e sem Shop; nas outras redes o tipo já vem marcado. */
const ALERT_PRESET: Record<Platform, StockAlertCategory[]> = { tiktok: [], instagram: ["instagram"], youtube: ["youtube"], facebook: [] };

/** Veio do quadro da página da conta e não achou nada: o aviso já abre com o tipo procurado. */
const KIND_ALERT_PRESET: Record<AccountKind, StockAlertCategory[]> = {
  "tiktok-shop": ["shop_full", "shop_pilot"],
  "shop-ativo": ["shop_full"],
  "tiktok-monetizada": ["tiktok_monetized"],
  "instagram-shop": ["instagram"],
  "instagram-monetizada": ["instagram"],
  "youtube-monetizado": ["youtube"],
};

const ALL_ACCOUNTS: AccountFilter = {};

/** Tipos que o "Me avise" já abre marcados: o card escolhido, o recorte da página da conta ou a rede. */
function alertPresetOf(category: StockCategory | undefined, kind: AccountKind | undefined, platform: Platform | undefined): StockAlertCategory[] {
  if (category && isStockAlertCategory(category)) return [category];
  if (kind) return KIND_ALERT_PRESET[kind];
  return platform ? ALERT_PRESET[platform] : [];
}

/** Agrupa por rede na ordem Instagram, YouTube, TikTok, mantendo a ordem escolhida dentro de cada rede. */
function groupOtherNetworksFirst(accounts: readonly Account[]): Account[] {
  const rank = (account: Account) => OTHER_NETWORKS_FIRST.indexOf(account.platform);
  return [...accounts].sort((a, b) => rank(a) - rank(b));
}

export default function CatalogPage() {
  useDocumentMeta(
    "Contas disponíveis",
    "Contas de TikTok, Instagram, YouTube e Facebook prontas para usar. Filtre por tipo de conta, rede social, país e número de seguidores.",
  );
  const { platform, country, range, sort, kind, category, otherNetworksFirst, update, reset, searchFor } = useCatalogParams();
  const closed = useStorefrontClosed();
  const catalogCopy = useSiteContent().catalogPage;
  const resultsRef = useRef<HTMLDivElement>(null);

  const filter = useMemo<AccountFilter>(
    () => ({
      platform,
      country,
      minFollowers: FOLLOWER_RANGES[range].min,
      maxFollowers: FOLLOWER_RANGES[range].max,
      sort,
      kind,
      category,
    }),
    [platform, country, range, sort, kind, category],
  );
  const fetched = useAccounts(filter);
  // Estoque por tipo sem os filtros: mostra o que está esgotado mesmo com outra rede escolhida.
  const allAccounts = useAccounts(ALL_ACCOUNTS);
  const accounts = useMemo(
    () =>
      otherNetworksFirst && fetched.status === "success"
        ? { ...fetched, data: groupOtherNetworksFirst(fetched.data) }
        : fetched,
    [fetched, otherNetworksFirst],
  );
  const hasFilters = Boolean(platform || country || kind || category || range !== "todas");
  const alertPreset = alertPresetOf(category, kind, platform);
  const selectedCard = selectedCardOf({ category, platform, kind });
  // Enquanto a lista do filtro novo não chega, a de antes segue na tela: a contagem espera para não contar a lista errada.
  const availableCount =
    accounts.status === "success" && !accounts.stale ? accounts.data.filter((account) => account.status === "available").length : null;
  // Rolagem suave pelo CSS da página, que já respeita quem pede menos movimento.
  const scrollToResults = () => resultsRef.current?.scrollIntoView({ block: "start" });

  return (
    <div className="relative pt-20 pb-20 sm:pt-28 md:pt-36 md:pb-24">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-gradient-to-b from-violet/20 to-transparent" />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <CatalogIntro />

        {closed ? (
          <StorefrontClosed className="mt-8 sm:mt-12" />
        ) : (
          <>
            <CategoryPicker
              stock={allAccounts}
              selected={selectedCard}
              searchFor={searchFor}
              onPick={scrollToResults}
              alertPreset={alertPreset}
              className="mt-10 sm:mt-14"
            />

            <section aria-labelledby="contas-title" className="mt-8 sm:mt-12">
              <CatalogFilters range={range} sort={sort} update={update} />
              <CountryPicker selected={country} onSelect={(code) => update("pais", code)} />

              <ResultsHeader
                ref={resultsRef}
                title={listTitleOf({ card: selectedCard, platform, kind }, catalogCopy.cardNames)}
                availableCount={availableCount}
                clearSearch={selectedCard === "all" ? null : searchFor("all")}
              />
              <PreorderOffer card={selectedCard} />

              <div className="mt-5" aria-busy={accounts.stale || undefined}>
                {accounts.status === "loading" && (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
                    {Array.from({ length: 6 }, (_, index) => (
                      <AccountCardSkeleton key={index} />
                    ))}
                  </div>
                )}
                {accounts.status === "error" && <ErrorState message={accounts.error.message} onRetry={accounts.retry} />}
                {accounts.status === "success" && accounts.data.length === 0 && (
                  <EmptyState
                    title={catalogCopy.emptyTitle}
                    description={catalogCopy.emptyText}
                    action={
                      <div className="flex flex-wrap justify-center gap-3">
                        <StockAlertButton variant="primary" initial={alertPreset} />
                        {hasFilters && (
                          <Button variant="secondary" onClick={reset}>
                            Limpar filtros
                          </Button>
                        )}
                      </div>
                    }
                  />
                )}
                {accounts.status === "success" && accounts.data.length > 0 && (
                  <Reveal
                    as="ul"
                    stagger
                    trigger="mount"
                    key={`${JSON.stringify(filter)}-${otherNetworksFirst}`}
                    className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    {accounts.data.map((account) => (
                      <RevealItem as="li" key={account.id}>
                        <AccountCard account={account} />
                      </RevealItem>
                    ))}
                  </Reveal>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
