import { FOLLOWER_RANGES, SORT_OPTIONS, type CatalogParams } from "./useCatalogParams";

const SELECT_CLASS = "h-11 w-full rounded-full border border-line-strong bg-surface px-4 text-sm text-white focus:border-electric focus:outline-none";

type CatalogFiltersProps = Pick<CatalogParams, "range" | "sort" | "update">;

/**
 * Barra de filtros que acompanha a rolagem: faixa de seguidores e ordem (destaques primeiro: TikTok com Shop do
 * menor para o maior). A rede se escolhe nos cards de tipo logo acima; a fileira de redes saiu a pedido do Jota porque
 * repetia os cards. O país fica nos botões do CountryPicker, sempre à vista. Sem busca por nome.
 */
export function CatalogFilters({ range, sort, update }: CatalogFiltersProps) {
  return (
    <div className="sticky top-14 z-30 -mx-4 border-b border-line bg-black/80 px-4 py-3 backdrop-blur-xl sm:top-16 sm:-mx-6 sm:px-6 sm:py-4">
      <div role="group" aria-label="Filtrar contas" className="grid grid-cols-2 gap-3 sm:flex">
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
