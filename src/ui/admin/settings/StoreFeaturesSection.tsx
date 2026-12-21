import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { getStoreFeatures, saveStoreFeatures } from "@/application/store-feature-use-cases";
import type { StoreFeatures } from "@/domain/store-features";
import { Button } from "@/ui/components/Button";
import { FormSection, InlineError } from "../components/AdminUi";
import { ToggleField } from "../components/FormControls";
import { useAdminQuery, useMutation } from "../hooks";
import { STORE_FEATURES_ANCHOR } from "../navigation";
import { useToast } from "../toast";

const SUPPLIER_PARTNERS_HINT =
  "Para quem te entrega contas para vender e ganha uma parte das vendas finalizadas. Ligado, aparecem o campo Parceiro na ficha da conta e o estoque e a comissão de cada parceiro. Desligar não apaga nada.";

const PREORDERS_HINT =
  "Tipo esgotado mostra Garantir a próxima no site. O cliente paga o preço da tabela de preços da faixa e recebe a primeira conta que chegar. Prazo de 20 dias, no máximo 2 encomendas por tipo. Desligar só tira a oferta do site: quem já pagou continua na fila.";

function FeatureSwitches({ initial }: { initial: StoreFeatures }) {
  const toast = useToast();
  const [features, setFeatures] = useState(initial);
  const save = useMutation(saveStoreFeatures);

  const update = async (next: StoreFeatures, message: string) => {
    if (save.pending) return;
    const previous = features;
    setFeatures(next);
    const saved = await save.run(next);
    if (!saved) {
      setFeatures(previous);
      toast.show("Não deu para salvar. Tente de novo.", "error");
      return;
    }
    setFeatures(saved);
    toast.show(message);
  };

  return (
    <div aria-busy={save.pending} className="space-y-4">
      <ToggleField
        label="Parceiros fornecedores"
        description={SUPPLIER_PARTNERS_HINT}
        checked={features.supplierPartners}
        onChange={(supplierPartners) =>
          void update(
            { ...features, supplierPartners },
            supplierPartners
              ? "Parceiros fornecedores ligados: o campo Parceiro voltou para a ficha da conta."
              : "Parceiros fornecedores desligados. Nada foi apagado.",
          )
        }
      />
      <ToggleField
        label="Encomenda"
        description={PREORDERS_HINT}
        checked={features.preorders}
        onChange={(preorders) =>
          void update(
            { ...features, preorders },
            preorders ? "Encomenda ligada: os tipos esgotados mostram Garantir a próxima." : "Encomenda desligada. Quem já pagou continua na fila.",
          )
        }
      />
      {save.error && <InlineError message={save.error.message} />}
    </div>
  );
}

/** Recursos que o Jota liga só se usar. Quem chega pelo atalho de um aviso (#recursos-da-loja) cai direto aqui. */
export function StoreFeaturesSection() {
  const features = useAdminQuery(getStoreFeatures, "store-features");
  const { hash } = useLocation();
  const anchor = useRef<HTMLDivElement>(null);
  const loaded = features.status !== "loading";

  useEffect(() => {
    if (loaded && hash === `#${STORE_FEATURES_ANCHOR}`) anchor.current?.scrollIntoView({ block: "start" });
  }, [loaded, hash]);

  return (
    <div id={STORE_FEATURES_ANCHOR} ref={anchor} className="scroll-mt-24">
      <FormSection title="Recursos da loja" description="Partes do painel que você liga só se usar.">
        {features.status === "loading" && (
          <p role="status" className="text-sm text-mist">
            Carregando…
          </p>
        )}
        {features.status === "error" && (
          <div className="space-y-3">
            <InlineError message={features.error.message} />
            <Button variant="secondary" onClick={features.reload}>
              Tentar de novo
            </Button>
          </div>
        )}
        {features.status === "success" && <FeatureSwitches initial={features.data} />}
      </FormSection>
    </div>
  );
}
