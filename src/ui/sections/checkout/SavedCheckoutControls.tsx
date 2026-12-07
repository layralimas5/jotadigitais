import { UserCheck } from "lucide-react";

/** Topo do checkout quando os dados já estavam guardados neste aparelho (de uma compra ou de um checkout não finalizado). */
export function PrefilledNotice({ onForget }: { onForget: () => void }) {
  return (
    <div role="status" className="flex flex-col gap-3 rounded-2xl border border-electric/35 bg-electric/[0.07] p-4 sm:flex-row sm:items-center">
      <UserCheck aria-hidden className="size-5 shrink-0 text-electric" />
      <p className="flex-1 text-sm leading-relaxed text-fog">
        <strong className="text-white">Seus dados já estão preenchidos.</strong> Confira, aceite os termos e finalize.
      </p>
      <button
        type="button"
        onClick={onForget}
        className="self-start rounded-lg text-sm font-medium text-electric-soft underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric sm:self-auto"
      >
        Não sou eu, limpar
      </button>
    </div>
  );
}

/** Escolha de guardar os dados (nunca o cartão) para a próxima compra sair mais rápido. */
export function RememberDataField({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm text-fog">
      <input
        type="checkbox"
        name="rememberData"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-electric"
      />
      <span>
        Lembrar meus dados neste aparelho para a próxima vez sair mais rápido.
        <span className="block text-xs text-mist">Nome, WhatsApp, CPF e forma de pagamento. Os dados do cartão nunca ficam salvos.</span>
      </span>
    </label>
  );
}
