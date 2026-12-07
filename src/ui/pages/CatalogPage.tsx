import { useMemo, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import type { AccountFilter, AccountSort } from "@/application/ports";
import type { Account } from "@/domain/account";
import { COUNTRY_CODE_PATTERN, fallbackCountryName, type Country } from "@/domain/country";
import { OTHER_NETWORKS_FIRST, PLATFORMS, PLATFORM_LABEL, isPlatform, type Platform } from "@/domain/platform";
import { Button } from "@/ui/components/Button";
import { ChipMarquee } from "@/ui/components/ChipMarquee";
import { PlatformGlyph } from "@/ui/components/PlatformGlyph";
import { AccountCard, AccountCardSkeleton } from "@/ui/components/account/AccountCard";
import { AccountKindsGuide } from "@/ui/components/account/AccountKindsGuide";
import { Reveal, RevealItem } from "@/ui/components/Reveal";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { useAccounts, useStockCountries } from "@/ui/hooks/useStore";
import { OTHER_NETWORKS_PARAM, OTHER_NETWORKS_VALUE } from "@/ui/lib/catalog-links";
import { cn } from "@/ui/lib/cn";
import { editable } from "@/ui/lib/site-preview";
import { StockAlertButton } from "@/ui/components/stock-alert/StockAlertButton";
import { StockOverview, StockOverviewLoading } from "@/ui/components/stock-alert/StockOverview";
import { StorefrontClosed, useStorefrontClosed } from "@/ui/components/stock-alert/StorefrontClosed";
import type { StockAlertCategory } from "@/domain/stock-alert";
import { ACCOUNT_KIND_LABEL, isAccountKind, type AccountKind } from "@/domain/account-kind";
import { X } from "lucide-react";
import { ReadyCheckoutLink } from "@/ui/components/ReadyCheckoutLink";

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

const FOLLOWER_RANGES = {
  todas: { label: "Todas", min: undefined, max: undefined },
  "ate-2mil": { label: "Até 2 mil", min: undefined, max: 2000 },
  "2mil-10mil": { label: "2 a 10 mil", min: 2000, max: 10_000 },
  "10mil-50mil": { label: "10 a 50 mil", min: 10_000, max: 50_000 },
  "50mil-mais": { label: "50 mil ou mais", min: 50_000, max: undefined },
} as const satisfies Record<string, { label: string; min: number | undefined; max: number | undefined }>;

type RangeKey = keyof typeof FOLLOWER_RANGES;

const SORT_OPTIONS: Record<AccountSort, string> = {
  featured: "Destaques",
  recent: "Mais recentes",
  "price-asc": "Menor preço",
  "followers-desc": "Mais seguidores",
};

function isRange(value: string | null): value is RangeKey {
  return value !== null && value in FOLLOWER_RANGES;
}

function isSort(value: string | null): value is AccountSort {
  return value !== null && value in SORT_OPTIONS;
}

function useCatalogParams() {
  const [params, setParams] = useSearchParams();
  const platformParam = params.get("rede");
  const rangeParam = params.get("seguidores");
  const sortParam = params.get("ordem");
  const countryParam = params.get("pais")?.toUpperCase();
  const country = countryParam && COUNTRY_CODE_PATTERN.test(countryParam) ? countryParam : undefined;
  const platform = isPlatform(platformParam) ? platformParam : undefined;
  const range: RangeKey = isRange(rangeParam) ? rangeParam : "todas";
  const sort: AccountSort = isSort(sortParam) ? sortParam : "featured";
  const otherNetworksFirst = params.get(OTHER_NETWORKS_PARAM) === OTHER_NETWORKS_VALUE;
  const kindParam = params.get("tipo");
  const kind = isAccountKind(kindParam) ? kindParam : undefined;

  const update = (key: string, value: string | undefined) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key === "rede") next.delete("tipo");
        return next;
      },
      { replace: true },
    );
  };

  return { platform, country, range, sort, kind, otherNetworksFirst, update, reset: () => setParams({}, { replace: true }) };
}

/** Países da lista; o do link continua na caixa enquanto a lista carrega (ou se não estiver nela). */
function countryOptionsOf(countries: readonly Country[], selected: string | undefined): Country[] {
  if (!selected || countries.some((item) => item.code === selected)) return [...countries];
  return [{ code: selected, name: fallbackCountryName(selected) }, ...countries];
}

/** Agrupa por rede na ordem Instagram, YouTube, TikTok, mantendo a ordem escolhida dentro de cada rede. */
function groupOtherNetworksFirst(accounts: readonly Account[]): Account[] {
  const rank = (account: Account) => OTHER_NETWORKS_FIRST.indexOf(account.platform);
  return [...accounts].sort((a, b) => rank(a) - rank(b));
}

interface FilterChipProps {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  /** Cópia repetida do loop: clicável, mas fora do Tab. */
  repeated?: boolean;
}

function FilterChip({ active, onClick, children, repeated = false }: FilterChipProps) {
  return (
    <button
      type="button"
      tabIndex={repeated ? -1 : undefined}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors",
        active
          ? "border-electric bg-electric/15 text-white"
          : "border-line-strong text-mist hover:border-white/25 hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

export default function CatalogPage() {
  useDocumentMeta(
    "Contas disponíveis",
    "Contas de TikTok, Instagram, YouTube e Facebook prontas para usar. Filtre por rede social, país e número de seguidores.",
  );
  const { platform, country, range, sort, kind, otherNetworksFirst, update, reset } = useCatalogParams();
  const copy = useSiteContent().catalogPage;
  const closed = useStorefrontClosed();

  const filter = useMemo<AccountFilter>(
    () => ({
      platform,
      country,
      minFollowers: FOLLOWER_RANGES[range].min,
      maxFollowers: FOLLOWER_RANGES[range].max,
      sort,
      kind,
    }),
    [platform, country, range, sort, kind],
  );
  const fetched = useAccounts(filter);
  // Estoque por tipo sem os filtros: mostra o que está esgotado mesmo com outra rede escolhida.
  const allAccounts = useAccounts(ALL_ACCOUNTS);
  const countries = useStockCountries();
  // Com um país só no estoque o filtro não separa nada; volta sozinho quando entrar conta de outro país.
  const showCountryFilter = (countries.status === "success" && countries.data.length > 1) || country !== undefined;
  const countryOptions = useMemo(() => countryOptionsOf(countries.status === "success" ? countries.data : [], country), [countries, country]);
  const accounts = useMemo(
    () =>
      otherNetworksFirst && fetched.status === "success"
        ? { ...fetched, data: groupOtherNetworksFirst(fetched.data) }
        : fetched,
    [fetched, otherNetworksFirst],
  );
  const hasFilters = Boolean(platform || country || kind || range !== "todas");
  const alertPreset = kind ? KIND_ALERT_PRESET[kind] : platform ? ALERT_PRESET[platform] : [];
  const availableCount =
    accounts.status === "success" ? accounts.data.filter((account) => account.status === "available").length : null;

  return (
    <div className="relative pt-24 pb-20 sm:pt-28 md:pt-36 md:pb-24">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-gradient-to-b from-violet/20 to-transparent" />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <header className="max-w-2xl">
          <p {...editable("catalogPage.eyebrow")} className="font-display text-xs font-semibold tracking-[0.2em] text-electric uppercase">
            {copy.eyebrow}
          </p>
          <h1 {...editable("catalogPage.title")} className="mt-3 font-display text-hero font-semibold tracking-tight text-white sm:mt-4 md:text-6xl">
            {copy.title}
          </h1>
          <p {...editable("catalogPage.description")} className="mt-3 text-[0.95rem] text-mist sm:mt-4 md:text-lg">
            {copy.description}
          </p>
          {!closed && <AccountKindsGuide className="mt-3" />}
          {closed ? null : allAccounts.status === "success" ? (
            <StockOverview accounts={allAccounts.data} alertPreset={alertPreset} />
          ) : allAccounts.status === "error" ? (
            <StockAlertButton initial={alertPreset} className="mt-5" />
          ) : (
            <StockOverviewLoading />
          )}
          {!closed && <ReadyCheckoutLink className="mt-4" />}
        </header>

        {closed ? (
          <StorefrontClosed className="mt-8 sm:mt-12" />
        ) : (
          <>
        <div className="sticky top-14 z-30 -mx-4 mt-6 border-b border-line bg-black/80 px-4 py-3 backdrop-blur-xl sm:top-16 sm:-mx-6 sm:mt-10 sm:px-6 sm:py-4">
          {/* Filtros pedidos pelo Jota: rede social, país, faixa de seguidores e ordem (destaques primeiro: TikTok com Shop do menor para o maior). Sem busca por nome. */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* A pedido do Jota: "Todas as redes" fica fixo no início e as redes passam em loop para a esquerda. */}
            <div role="group" aria-label="Filtrar por rede social" className="-mx-4 flex min-w-0 items-center gap-2 pl-4 sm:mx-0 sm:pl-0 lg:flex-1">
              <FilterChip active={!platform} onClick={() => update("rede", undefined)}>
                Todas as redes
              </FilterChip>
              <ChipMarquee label="Redes sociais" className="min-w-0 flex-1">
                {(repeated) =>
                  PLATFORMS.map((option) => (
                    <FilterChip key={option} active={platform === option} repeated={repeated} onClick={() => update("rede", option)}>
                      <PlatformGlyph platform={option} className="size-4" />
                      {PLATFORM_LABEL[option]}
                    </FilterChip>
                  ))
                }
              </ChipMarquee>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-3 sm:flex">
              {showCountryFilter && (
                <label className="col-span-2 sm:flex-1 lg:flex-none">
                  <span className="sr-only">País da conta</span>
                  <select
                    value={country ?? ""}
                    onChange={(event) => update("pais", event.target.value || undefined)}
                    className="h-11 w-full rounded-full border border-line-strong bg-surface px-4 text-sm text-white focus:border-electric focus:outline-none"
                  >
                    <option value="">Todos os países</option>
                    {countryOptions.map((option) => (
                      <option key={option.code} value={option.code}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="sm:flex-1 lg:flex-none">
                <span className="sr-only">Seguidores ou inscritos</span>
                <select
                  value={range}
                  onChange={(event) => update("seguidores", event.target.value === "todas" ? undefined : event.target.value)}
                  className="h-11 w-full rounded-full border border-line-strong bg-surface px-4 text-sm text-white focus:border-electric focus:outline-none"
                >
                  {Object.entries(FOLLOWER_RANGES).map(([key, option]) => (
                    <option key={key} value={key}>
                      {key === "todas" ? "Seguidores" : option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:flex-1 lg:flex-none">
                <span className="sr-only">Ordenar</span>
                <select
                  value={sort}
                  onChange={(event) => update("ordem", event.target.value === "featured" ? undefined : event.target.value)}
                  className="h-11 w-full rounded-full border border-line-strong bg-surface px-4 text-sm text-white focus:border-electric focus:outline-none"
                >
                  {Object.entries(SORT_OPTIONS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </div>

        {kind && (
          <p className="mt-6 flex flex-wrap items-center gap-2 text-sm text-fog">
            Mostrando só
            <span className="inline-flex items-center gap-1.5 rounded-full border border-electric/50 bg-electric/10 py-1 pr-1 pl-3 font-semibold text-white">
              {ACCOUNT_KIND_LABEL[kind]}
              <button
                type="button"
                onClick={() => update("tipo", undefined)}
                aria-label={`Tirar o filtro ${ACCOUNT_KIND_LABEL[kind]}`}
                className="grid size-6 place-items-center rounded-full text-mist hover:bg-white/10 hover:text-white"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </span>
          </p>
        )}

        <p className={cn(kind ? "mt-3" : "mt-8", "text-sm text-mist")} aria-live="polite">
          {availableCount === null
            ? "Carregando contas…"
            : `${availableCount} ${availableCount === 1 ? "conta disponível" : "contas disponíveis"}`}
        </p>

        <div className="mt-6">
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
              title="Nenhuma conta com esses filtros"
              description="Tente outra rede social, outro país ou outra faixa de seguidores. Entram contas novas toda semana."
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
            <Reveal as="ul" stagger trigger="mount" key={`${JSON.stringify(filter)}-${otherNetworksFirst}`} className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {accounts.data.map((account) => (
                <RevealItem as="li" key={account.id}>
                  <AccountCard account={account} />
                </RevealItem>
              ))}
            </Reveal>
          )}
        </div>
          </>
        )}
      </div>
    </div>
  );
}
