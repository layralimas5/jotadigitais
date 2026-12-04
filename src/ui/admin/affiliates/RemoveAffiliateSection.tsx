import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { removeAffiliate, type AffiliateDetail } from "@/application/affiliate-use-cases";
import { formatBRL } from "@/domain/money";
import { Button } from "@/ui/components/Button";
import { FormSection, InlineError } from "../components/AdminUi";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useMutation } from "../hooks";
import { useToast } from "../toast";

/** Saldo que ainda não foi pago: some junto com o afiliado. */
const unpaidOf = ({ totals }: AffiliateDetail) => totals.pending + totals.balance + totals.reserved;

/** Tira o afiliado do programa de vez: apaga o cadastro, as comissões e os links. Os pedidos continuam na loja. */
export function RemoveAffiliateSection({ detail, backPath }: { detail: AffiliateDetail; backPath: string }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { affiliate } = detail;
  const [asking, setAsking] = useState(false);
  const remove = useMutation(async (deps, id: string) => {
    await removeAffiliate(deps, id);
    return true;
  });
  const unpaid = unpaidOf(detail);

  const confirm = async () => {
    const done = await remove.run(affiliate.id);
    if (!done) return;
    toast.show(`${affiliate.name} removido dos afiliados.`);
    navigate(backPath);
  };

  return (
    <FormSection
      title="Remover afiliado"
      description="Apaga o cadastro de vez. Para só pausar ou encerrar a parceria sem perder o histórico, use Situação acima."
    >
      {remove.error && <InlineError message={remove.error.message} />}
      <div className="flex justify-end">
        <Button variant="secondary" onClick={() => setAsking(true)} className="text-alert hover:text-white">
          <Trash2 aria-hidden className="size-4" /> Remover afiliado
        </Button>
      </div>
      <ConfirmDialog
        open={asking}
        title={`Remover ${affiliate.name}?`}
        description={
          <>
            O link e o cupom dele param de valer e somem as comissões, os pagamentos e os brindes dele. Os pedidos continuam na loja, só sem o afiliado.
            {unpaid > 0 && (
              <>
                {" "}
                Ele ainda tem <strong className="text-white">{formatBRL(unpaid)}</strong> sem pagar.
              </>
            )}{" "}
            Não dá para desfazer.
          </>
        }
        confirmLabel="Remover afiliado"
        pending={remove.pending}
        onConfirm={() => void confirm()}
        onClose={() => setAsking(false)}
      />
    </FormSection>
  );
}
