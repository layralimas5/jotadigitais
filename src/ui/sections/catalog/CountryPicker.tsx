import type { CountryStock } from "@/application/catalog";
import { fallbackCountryName } from "@/domain/country";
import { whatsappMessageUrl } from "@/domain/store-settings";
import { useStockCountries } from "@/ui/hooks/useStore";
import { useStoreSettings } from "@/ui/hooks/useStoreSettings";

const OTHER_COUNTRY_MESSAGE = "Olá! Procuro uma conta de outro país. Vocês conseguem?";
const ALL_COUNTRIES = "todos";

/** O país do link continua marcado mesmo sem conta no estoque, para a pessoa ver por que a lista está vazia. */
function withSelected(countries: readonly CountryStock[], selected: string | undefined): CountryStock[] {
  if (!selected || countries.some((country) => country.code === selected)) return [...countries];
  return [...countries, { code: selected, name: fallbackCountryName(selected), available: 0 }];
}

interface CountryPickerProps {
  selected: string | undefined;
  onSelect: (code: string | undefined) => void;
}

/**
 * País das contas numa linha pequena abaixo dos filtros. Saiu dos botões grandes a pedido do Jota (19/12: "não precisa
 * ser tão visível"), mas segue sempre à vista: cada país mostra quantas contas tem e quem procura outro pergunta no
 * WhatsApp.
 */
export function CountryPicker({ selected, onSelect }: CountryPickerProps) {
  const countries = useStockCountries();
  const { whatsappUrl } = useStoreSettings();
  const options = withSelected(countries.status === "success" ? countries.data : [], selected);
  const total = options.reduce((sum, country) => sum + country.available, 0);

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-mist">
      <label className="inline-flex items-center gap-2">
        <span aria-hidden>País</span>
        <select
          aria-label="País da conta"
          value={selected ?? ALL_COUNTRIES}
          onChange={(event) => onSelect(event.target.value === ALL_COUNTRIES ? undefined : event.target.value)}
          className="h-8 rounded-full border border-line-strong bg-surface px-3 text-xs text-white focus:border-electric focus:outline-none"
        >
          <option value={ALL_COUNTRIES}>Todos ({total})</option>
          {options.map(({ code, name, available }) => (
            <option key={code} value={code}>
              {name} ({available})
            </option>
          ))}
        </select>
      </label>
      {whatsappUrl && (
        <span>
          Outro país?{" "}
          <a
            href={whatsappMessageUrl(whatsappUrl, OTHER_COUNTRY_MESSAGE)}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric"
          >
            Pergunte no WhatsApp
          </a>
        </span>
      )}
    </div>
  );
}
