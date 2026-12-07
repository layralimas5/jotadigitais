import { Info } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { getStoreFeatures } from "@/application/store-feature-use-cases";
import { canUseStoreArea } from "@/domain/admin-user";
import { DEFAULT_STORE_FEATURES, type StoreFeatures } from "@/domain/store-features";
import { cn } from "@/ui/lib/cn";
import { useViewAccess } from "../admin-view";
import { useAdminQuery } from "../hooks";
import { SETTINGS_PATH } from "../navigation";

/** Seção "Recursos da loja" em Configurações, onde o Jota liga os parceiros fornecedores. */
export const STORE_FEATURES_ANCHOR = "recursos-da-loja";
export const STORE_FEATURES_PATH = `${SETTINGS_PATH}#${STORE_FEATURES_ANCHOR}`;

export interface StoreFeaturesState {
  /** Falso só enquanto carrega: quem depende do recurso espera para a tela não pular. */
  ready: boolean;
  features: StoreFeatures;
}

/** Recursos opcionais do painel. Se a leitura falhar, valem os padrões (tudo desligado) e o erro fica no console. */
export function useStoreFeatures(): StoreFeaturesState {
  const state = useAdminQuery(getStoreFeatures, "store-features");
  return {
    ready: state.status !== "loading",
    features: state.status === "success" ? state.data : DEFAULT_STORE_FEATURES,
  };
}

/**
 * Estoque e comissão de fornecedor aparecem com o recurso ligado ou quando já existe conta ligada a parceiro:
 * desligar esconde o que não é usado, mas não some com comissão que ainda vale.
 */
export const showsSupplierData = (enabled: boolean, linkedAccounts: number): boolean => enabled || linkedAccounts > 0;

interface NoticeLink {
  to: string;
  label: string;
}

interface SupplierPartnersOffNoticeProps {
  children: ReactNode;
  /** Atalhos depois do texto. O de ligar o recurso entra sozinho no fim, só para o admin. */
  links?: readonly NoticeLink[];
  className?: string;
}

/** Aviso discreto de vínculo de fornecedor salvo com o recurso desligado. */
export function SupplierPartnersOffNotice({ children, links = [], className }: SupplierPartnersOffNoticeProps) {
  const access = useViewAccess();
  const shortcuts = access?.role === "admin" ? [...links, { to: STORE_FEATURES_PATH, label: "Ligar parceiros fornecedores" }] : links;
  return (
    <p role="note" className={cn("flex gap-2.5 rounded-xl border border-line bg-ink/50 px-4 py-3 text-xs leading-relaxed text-mist", className)}>
      <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <span>
        {children}
        {shortcuts.map((link, index) => (
          <Fragment key={link.to}>
            {index === 0 ? " " : " · "}
            <Link to={link.to} className="font-medium whitespace-nowrap text-electric-soft underline-offset-4 hover:underline">
              {link.label}
            </Link>
          </Fragment>
        ))}
      </span>
    </p>
  );
}

/** Ficha da conta com o recurso desligado: a conta continua do parceiro, e o aviso diz isso em vez de esconder. */
export function AccountSupplierNotice({ partnerId }: { partnerId: string }) {
  const access = useViewAccess();
  const canOpenPartner = access !== null && canUseStoreArea(access, "partners");
  return (
    <SupplierPartnersOffNotice links={canOpenPartner ? [{ to: `/admin/parceiros/${partnerId}`, label: "Ver o parceiro" }] : []}>
      Esta conta está ligada a um parceiro fornecedor. O recurso está desligado, mas o vínculo continua salvo e a comissão
      dele segue contando nas vendas finalizadas.
    </SupplierPartnersOffNotice>
  );
}
