import { Check, Tags } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { listPricingRules } from "@/application/admin-use-cases";
import { formatFollowersTier, matchPricingRule, type AccountPricingRule } from "@/domain/account-pricing";
import { formatBRL, formatCentsInput, parseMoneyToCents } from "@/domain/money";
import { AUDIENCE_LABEL } from "@/domain/platform";
import { STOCK_CATEGORY_LABEL } from "@/domain/stock";
import { Button } from "@/ui/components/Button";
import { pricingSubjectOf, type AccountFormValues } from "../forms/account-form";
import { useAdminQuery } from "../hooks";
import { PRICING_PATH } from "../navigation";

type PricedValues = Pick<AccountFormValues, "platform" | "shop" | "monetized" | "followers" | "price" | "salePrice">;

/** O que o cliente paga: o valor com desconto, ou o valor da conta quando não há desconto. */
const paidPriceOf = (values: PricedValues) => (values.salePrice.trim() !== "" ? values.salePrice : values.price);

interface TablePriceOptions {
  values: PricedValues;
  /** Só a conta nova recebe o preço sozinha; numa conta salva o Jota sempre decide. */
  autoFill: boolean;
  /** Grava no "Valor com desconto": a tabela guarda o que o cliente paga; o valor da conta (riscado) é do Jota. */
  setSalePrice: (price: string) => void;
}

/**
 * Procura a faixa da tabela que vale para a ficha. Na conta nova, preenche o valor com desconto enquanto o campo
 * estiver vazio ou ainda com o valor que a própria tabela colocou; o que o Jota digitou nunca é trocado sem ele pedir.
 */
export function useTablePrice({ values, autoFill, setSalePrice }: TablePriceOptions) {
  const rules = useAdminQuery(listPricingRules, "pricing-rules");
  const subject = pricingSubjectOf(values);
  const match = rules.status === "success" && subject ? matchPricingRule(rules.data, subject) : null;
  const suggested = match ? formatCentsInput(match.price) : null;
  const filledByTable = useRef<string | null>(null);

  useEffect(() => {
    if (!autoFill || suggested === null || values.salePrice === suggested) return;
    const untouched = values.salePrice.trim() === "" || values.salePrice === filledByTable.current;
    if (!untouched) return;
    filledByTable.current = suggested;
    setSalePrice(suggested);
  }, [autoFill, suggested, values.salePrice, setSalePrice]);

  return { rules, match };
}

interface TablePriceHintProps {
  values: PricedValues;
  rules: ReturnType<typeof useTablePrice>["rules"];
  match: AccountPricingRule | null;
  onApply: (price: string) => void;
}

const tableLink = (
  <Link to={PRICING_PATH} className="font-medium text-electric-soft underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-electric">
    Abrir tabela de preços
  </Link>
);

/** "Preço da tabela: R$ 520,00", com o botão para usar no valor com desconto. Fica logo abaixo dos valores. */
export function TablePriceHint({ values, rules, match, onApply }: TablePriceHintProps) {
  if (rules.status === "loading") return null;
  return (
    <div aria-live="polite" className="rounded-xl border border-line-strong bg-ink px-4 py-3 text-sm">
      {rules.status === "error" ? (
        <p className="text-xs text-mist">
          Não deu para ler a tabela de preços ({rules.error.message}). {tableLink}
        </p>
      ) : match ? (
        <MatchedPrice values={values} match={match} onApply={onApply} />
      ) : (
        <p className="text-xs text-mist">
          Nenhuma faixa ligada da tabela de preços vale para esta conta. {tableLink}
        </p>
      )}
    </div>
  );
}

function MatchedPrice({ values, match, onApply }: { values: PricedValues; match: AccountPricingRule; onApply: (price: string) => void }) {
  const applied = parseMoneyToCents(paidPriceOf(values)) === match.price;
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <Tags aria-hidden className="mt-0.5 size-4 shrink-0 text-electric" />
        <p className="text-fog">
          Preço da tabela: <strong className="text-white tabular-nums">{formatBRL(match.price)}</strong>
          <span className="block text-xs text-mist">
            {STOCK_CATEGORY_LABEL[match.category]}, a partir de {formatFollowersTier(match.minFollowers)} {AUDIENCE_LABEL[values.platform].toLowerCase()}. {tableLink}
          </span>
        </p>
      </div>
      {applied ? (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
          <Check aria-hidden className="size-3.5" /> É o que o cliente paga
        </span>
      ) : (
        <Button variant="secondary" className="h-9 shrink-0 px-4 text-xs" onClick={() => onApply(formatCentsInput(match.price))}>
          Usar no valor com desconto
        </Button>
      )}
    </div>
  );
}
