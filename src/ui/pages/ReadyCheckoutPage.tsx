import { CheckCircle2, ShieldCheck } from "lucide-react";
import { useEffect, useRef } from "react";
import { ButtonLink, Button } from "@/ui/components/Button";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { useReadyCheckoutForm } from "@/ui/hooks/useReadyCheckoutForm";
import { CheckoutProfileFields, useCheckoutSources } from "@/ui/sections/checkout/CheckoutProfileFields";

/** Ao salvar, o formulário some: a confirmação vem para a tela e recebe o foco (leitor de tela anuncia). */
function SavedNotice({ onForget }: { onForget: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div ref={ref} tabIndex={-1} role="status" className="rounded-3xl outline-none border border-electric/40 bg-electric/[0.08] p-6 sm:p-8">
      <CheckCircle2 aria-hidden className="size-8 text-electric" />
      <p className="mt-3 font-display text-xl font-semibold text-white">Pronto! Seus dados estão guardados neste aparelho.</p>
      <p className="mt-2 text-sm leading-relaxed text-fog sm:text-base">
        Quando a remessa sair, é só escolher a conta: o checkout já abre preenchido. Falta só aceitar os termos e pagar.
      </p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <ButtonLink to="/contas">Ver as contas</ButtonLink>
        <Button type="button" variant="ghost" onClick={onForget}>
          Não sou eu, limpar
        </Button>
      </div>
    </div>
  );
}

/** Página pública para o cliente preencher nome, WhatsApp e CPF antes da remessa e comprar mais rápido. */
export default function ReadyCheckoutPage() {
  useDocumentMeta(
    "Deixe seus dados prontos",
    "Preencha seus dados antes da remessa e, na hora da compra, o checkout da Jota Digitais já abre preenchido.",
  );
  const { defaultSource } = useCheckoutSources();
  const { values, errors, setField, setAbroad, handleSubmit, forget, saved, hadSaved } = useReadyCheckoutForm(defaultSource);

  return (
    <div className="pt-28 pb-24 md:pt-36">
      <div className="mx-auto max-w-2xl px-4 sm:px-6">
        <p className="font-display text-xs font-semibold tracking-[0.2em] text-electric uppercase">Compra rápida</p>
        <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-white md:text-5xl">Deixe seus dados prontos</h1>
        <p className="mt-4 text-lg leading-relaxed text-fog">
          Preencha agora e saia na frente na remessa: quando escolher a conta, o checkout já vem preenchido.
        </p>
        <p className="mt-3 flex items-start gap-2 text-sm text-mist">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-electric" />
          Fica guardado só neste aparelho e neste navegador. Dado de cartão nunca é pedido aqui.
        </p>

        <div className="mt-10">
          {saved ? (
            <SavedNotice onForget={forget} />
          ) : (
            <form noValidate onSubmit={handleSubmit} className="space-y-8 rounded-3xl border border-line bg-surface/60 p-5 sm:p-8">
              {hadSaved && (
                <p role="status" className="text-sm text-fog">
                  Você já tinha deixado seus dados neste aparelho. Confira e salve de novo se mudou algo.
                </p>
              )}
              <CheckoutProfileFields accounts={[]} values={values} errors={errors} setField={setField} setAbroad={setAbroad} />
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                {hadSaved ? (
                  <Button type="button" variant="ghost" onClick={forget}>
                    Não sou eu, limpar
                  </Button>
                ) : (
                  <span />
                )}
                <Button type="submit">Salvar meus dados</Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
