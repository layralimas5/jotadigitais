import { Globe, MessageCircle } from "lucide-react";
import type { CountryStock } from "@/application/catalog";
import { fallbackCountryName } from "@/domain/country";
import { whatsappMessageUrl } from "@/domain/store-settings";
import { useStockCountries } from "@/ui/hooks/useStore";
import { useStoreSettings } from "@/ui/hooks/useStoreSettings";
import { cn } from "@/ui/lib/cn";
import { countryFlagSrc } from "@/ui/lib/country-flag";

const OTHER_COUNTRY_MESSAGE = "Olá! Procuro uma conta de outro país. Vocês conseguem?";

/** O país do link continua marcado mesmo sem conta no estoque, para a pessoa ver por que a lista está vazia. */
function withSelected(countries: readonly CountryStock[], selected: string | undefined): CountryStock[] {
  if (!selected || countries.some((country) => country.code === selected)) return [...countries];
  return [...countries, { code: selected, name: fallbackCountryName(selected), available: 0 }];
}

function CountryFlag({ code, name }: { code: string; name: string }) {
  const src = countryFlagSrc(code, name);
  if (!src) return <Globe aria-hidden className="size-4 shrink-0" />;
  return <img src={src} alt="" width={21} height={14} className="h-3.5 w-[1.3rem] shrink-0 rounded-[2px] object-cover ring-1 ring-white/20" />;
}

interface CountryPickerProps {
  selected: string | undefined;
  onSelect: (code: string | undefined) => void;
}

/**
 * País das contas, sempre à vista (mesmo com um só no estoque): quem chega precisa saber de onde são as contas. Cada
 * botão mostra quantas estão disponíveis; para os países sem conta agora, o caminho é pedir no WhatsApp.
 */
export function CountryPicker({ selected, onSelect }: CountryPickerProps) {
  const countries = useStockCountries();
  const { whatsappUrl } = useStoreSettings();
  if (countries.status !== "success") return null;

  const options = withSelected(countries.data, selected);
  if (options.length === 0) return null;
  const total = options.reduce((sum, country) => sum + country.available, 0);
  const pillClass = (active: boolean) =>
    cn(
      "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric",
      active ? "border-electric bg-electric/15 text-white" : "border-line-strong bg-surface text-fog hover:border-white/30 hover:text-white",
    );

  return (
    <div className="mb-4">
      <h2 id="pais-title" className="text-sm font-semibold text-white">
        De qual país é a conta?
      </h2>
      <div role="group" aria-labelledby="pais-title" className="mt-3 flex flex-wrap gap-2">
        <button type="button" aria-pressed={!selected} onClick={() => onSelect(undefined)} className={pillClass(!selected)}>
          <Globe aria-hidden className="size-4 shrink-0" /> Todos <span className="text-mist tabular-nums">{total}</span>
        </button>
        {options.map(({ code, name, available }) => (
          <button key={code} type="button" aria-pressed={selected === code} onClick={() => onSelect(code)} className={pillClass(selected === code)}>
            <CountryFlag code={code} name={name} /> {name} <span className="text-mist tabular-nums">{available}</span>
          </button>
        ))}
      </div>
      {whatsappUrl && (
        <a
          href={whatsappMessageUrl(whatsappUrl, OTHER_COUNTRY_MESSAGE)}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex min-h-6 items-center gap-1.5 text-sm text-electric-soft underline-offset-4 hover:underline"
        >
          <MessageCircle aria-hidden className="size-4 shrink-0" /> Quer conta de outro país? Pergunte no WhatsApp
        </a>
      )}
    </div>
  );
}
