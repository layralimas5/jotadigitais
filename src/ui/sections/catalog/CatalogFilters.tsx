import { useMemo, type ReactNode } from "react";
import { fallbackCountryName, type Country } from "@/domain/country";
import { PLATFORMS, PLATFORM_LABEL } from "@/domain/platform";
import { DraggableMarquee } from "@/ui/components/DraggableMarquee";
import { PlatformGlyph } from "@/ui/components/PlatformGlyph";
import { useStockCountries } from "@/ui/hooks/useStore";
import { cn } from "@/ui/lib/cn";
import { PLATFORM_PARAM } from "@/ui/lib/catalog-links";
import { FOLLOWER_RANGES, SORT_OPTIONS, type CatalogParams } from "./useCatalogParams";

/** Países da lista; o do link continua na caixa enquanto a lista carrega (ou se não estiver nela). */
function countryOptionsOf(countries: readonly Country[], selected: string | undefined): Country[] {
  if (!selected || countries.some((item) => item.code === selected)) return [...countries];
  return [{ code: selected, name: fallbackCountryName(selected) }, ...countries];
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

const SELECT_CLASS = "h-11 w-full rounded-full border border-line-strong bg-surface px-4 text-sm text-white focus:border-electric focus:outline-none";

type CatalogFiltersProps = Pick<CatalogParams, "platform" | "country" | "range" | "sort" | "update">;

/**
 * Barra de filtros que acompanha a rolagem. Filtros pedidos pelo Jota: rede social, país, faixa de seguidores e ordem
 * (destaques primeiro: TikTok com Shop do menor para o maior). Sem busca por nome.
 */
export function CatalogFilters({ platform, country, range, sort, update }: CatalogFiltersProps) {
  const countries = useStockCountries();
  // Com um país só no estoque o filtro não separa nada; volta sozinho quando entrar conta de outro país.
  const showCountryFilter = (countries.status === "success" && countries.data.length > 1) || country !== undefined;
  const countryOptions = useMemo(() => countryOptionsOf(countries.status === "success" ? countries.data : [], country), [countries, country]);

  return (
    <div className="sticky top-14 z-30 -mx-4 border-b border-line bg-black/80 px-4 py-3 backdrop-blur-xl sm:top-16 sm:-mx-6 sm:px-6 sm:py-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* A pedido do Jota: "Todas as redes" fica fixo no início e as redes passam em loop para a esquerda. */}
        <div role="group" aria-label="Filtrar por rede social" className="-mx-4 flex min-w-0 items-center gap-2 pl-4 sm:mx-0 sm:pl-0 lg:flex-1">
          <FilterChip active={!platform} onClick={() => update(PLATFORM_PARAM, undefined)}>
            Todas as redes
          </FilterChip>
          <DraggableMarquee label="Redes sociais" className="min-w-0 flex-1">
            {(repeated) =>
              PLATFORMS.map((option) => (
                <FilterChip key={option} active={platform === option} repeated={repeated} onClick={() => update(PLATFORM_PARAM, option)}>
                  <PlatformGlyph platform={option} className="size-4" />
                  {PLATFORM_LABEL[option]}
                </FilterChip>
              ))
            }
          </DraggableMarquee>
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-3 sm:flex">
          {showCountryFilter && (
            <label className="col-span-2 sm:flex-1 lg:flex-none">
              <span className="sr-only">País da conta</span>
              <select value={country ?? ""} onChange={(event) => update("pais", event.target.value || undefined)} className={SELECT_CLASS}>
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
              className={SELECT_CLASS}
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
              className={SELECT_CLASS}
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
  );
}
