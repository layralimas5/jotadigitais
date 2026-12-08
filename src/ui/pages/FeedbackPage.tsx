import { WhatsAppGlyph } from "@/ui/components/whatsapp/WhatsAppGlyph";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { useStoreSettings } from "@/ui/hooks/useStoreSettings";
import { FeedbackForm } from "@/ui/sections/feedback/FeedbackForm";

/** Pedido, pagamento e entrega não esperam a ouvidoria: vão direto para o WhatsApp de suporte. */
function UrgentHelp() {
  const { whatsappUrl } = useStoreSettings();
  if (!whatsappUrl) return null;
  return (
    <p className="flex items-start gap-3 rounded-2xl border border-line bg-surface/60 p-4 text-sm leading-relaxed text-fog">
      <WhatsAppGlyph className="mt-0.5 size-4 shrink-0 text-[#25d366]" />
      <span>
        Problema com pedido, pagamento ou entrega?{" "}
        <a href={whatsappUrl} target="_blank" rel="noreferrer" className="font-semibold text-white underline underline-offset-4 hover:text-electric-soft">
          Chame no WhatsApp de suporte<span className="sr-only"> (abre o WhatsApp)</span>
        </a>
        , que é mais rápido.
      </span>
    </p>
  );
}

export default function FeedbackPage() {
  useDocumentMeta(
    "Ouvidoria",
    "Mande sua ideia, um problema que encontrou, um elogio ou uma reclamação sobre a Jota Digitais. O Jota lê todas as mensagens.",
  );

  return (
    <div className="pt-28 pb-24 md:pt-36">
      <div className="mx-auto max-w-2xl px-4 sm:px-6">
        <p className="font-display text-xs font-semibold tracking-[0.2em] text-electric uppercase">Ouvidoria</p>
        <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-white md:text-5xl">Fala com a gente</h1>
        <p className="mt-4 text-lg leading-relaxed text-fog">
          Teve uma ideia para o site, achou algo que não funciona ou quer elogiar ou reclamar? Escreve aqui. O Jota lê todas as mensagens e leva as
          melhores ideias para o site.
        </p>
        <div className="mt-6">
          <UrgentHelp />
        </div>
        <div className="mt-8 rounded-3xl border border-line bg-surface/60 p-5 sm:p-7">
          <FeedbackForm />
        </div>
      </div>
    </div>
  );
}
