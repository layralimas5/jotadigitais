import { useMemo } from "react";
import { fallbackCountryName, type Country } from "@/domain/country";
import { useStockCountries } from "@/ui/hooks/useStore";
import { FOLLOWER_RANGES, SORT_OPTIONS, type CatalogParams } from "./useCatalogParams";

/** Países da lista; o do link continua na caixa enquanto a lista carrega (ou se não estiver nela). */
function countryOptionsOf(countries: readonly Country[], selected: string | undefined): Country[] {
  if (!selected || countries.some((item) => item.code === selected)) return [...countries];
  return [{ code: selected, name: fallbackCountryName(selected) }, ...countries];
}

const SELECT_CLASS = "h-11 w-full rounded-full border border-line-strong bg-surface px-4 text-sm text-white focus:border-electric focus:outline-none";

type CatalogFiltersProps = Pick<CatalogParams, "country" | "range" | "sort" | "update">;

/**
 * Barra de filtros que acompanha a rolagem: país, faixa de seguidores e ordem (destaques primeiro: TikTok com Shop do
 * menor para o maior). A rede se escolhe nos cards de tipo logo acima; a fileira de redes saiu a pedido do Jota porque
 * repetia os cards. Sem busca por nome.
 */
export function CatalogFilters({ country, range, sort, update }: CatalogFiltersProps) {
  const countries = useStockCountries();
  // Com um país só no estoque o filtro não separa nada; volta sozinho quando entrar conta de outro país.
  const showCountryFilter = (countries.status === "success" && countries.data.length > 1) || country !== undefined;
  const countryOptions = useMemo(() => countryOptionsOf(countries.status === "success" ? countries.data : [], country), [countries, country]);

  return (
    <div className="sticky top-14 z-30 -mx-4 border-b border-line bg-black/80 px-4 py-3 backdrop-blur-xl sm:top-16 sm:-mx-6 sm:px-6 sm:py-4">
      <div role="group" aria-label="Filtrar contas" className="grid grid-cols-2 gap-3 sm:flex">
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
  );
}
