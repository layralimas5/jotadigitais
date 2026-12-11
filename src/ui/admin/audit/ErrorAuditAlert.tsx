import { AnimatePresence } from "framer-motion";
import { Bug } from "lucide-react";
import { useCallback, useState } from "react";
import { Link, matchPath, useLocation } from "react-router-dom";
import { listErrorEventsSince } from "@/application/error-audit-use-cases";
import { ERROR_SOURCE_LABEL } from "@/domain/error-audit";
import { buttonClasses } from "@/ui/components/Button";
import { useAdminQuery, usePolling } from "../hooks";
import { AUDIT_PATH } from "../navigation";
import { FloatingCard } from "../notices/FloatingCard";
import { auditAlertSince, markAuditAlertDismissed } from "./audit-seen";

const CHECK_EVERY_MS = 5 * 60_000;
/** Primeira vez neste aparelho: conta os erros das últimas 24 horas. */
const FIRST_LOOK_MS = 24 * 60 * 60_000;

/**
 * Pedido da Layra: erro novo no sistema aparece num card no painel dela, com o atalho para a Auditoria.
 * Confere a cada 5 minutos e quando a aba volta a ficar visível. Some dentro da própria Auditoria.
 */
export function ErrorAuditAlert() {
  const location = useLocation();
  const [since, setSince] = useState(() => auditAlertSince() ?? new Date(Date.now() - FIRST_LOOK_MS).toISOString());
  const [round, setRound] = useState(0);
  const events = useAdminQuery((deps) => listErrorEventsSince(deps, since), `audit-alert:${since}:${round}`);
  usePolling(useCallback(() => setRound((value) => value + 1), []), CHECK_EVERY_MS);

  const onAuditPage = matchPath(`${AUDIT_PATH}/*`, location.pathname) !== null;
  const fresh = events.status === "success" ? events.data.filter((event) => event.createdAt > since) : [];
  const latest = fresh[0];

  const close = () => {
    markAuditAlertDismissed();
    setSince(new Date().toISOString());
  };

  return (
    <section aria-label="Erros novos no sistema" className="pointer-events-none fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[65] flex flex-col gap-2 sm:inset-x-auto sm:left-4 sm:w-[22rem] md:bottom-6 md:left-[calc(var(--sidebar-w,15rem)+1.5rem)]">
      <AnimatePresence initial={false}>
        {!onAuditPage && latest && (
          <FloatingCard key="audit" icon={Bug} title={fresh.length === 1 ? "1 erro novo no sistema" : `${fresh.length} erros novos no sistema`} onClose={close}>
            <p className="text-xs text-mist">
              Último: {ERROR_SOURCE_LABEL[latest.source]} · {latest.area}
            </p>
            <p className="mt-1 line-clamp-2 font-mono text-xs text-fog">{latest.message}</p>
            <Link to={AUDIT_PATH} onClick={close} className={buttonClasses({ className: "mt-3 h-9 w-full" })}>
              Abrir auditoria
            </Link>
          </FloatingCard>
        )}
      </AnimatePresence>
    </section>
  );
}
