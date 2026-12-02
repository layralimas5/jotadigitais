import type { Account } from "@/domain/account";
import { catalogPathOf } from "@/domain/account-kind";
import { Modal } from "@/ui/admin/components/Modal";
import { Button, ButtonLink } from "@/ui/components/Button";
import { useSiteContent } from "@/ui/hooks/useSiteContent";

interface MonetizedConfirmDialogProps {
  /** Contas monetizadas sem TikTok Shop do pedido; vazio fecha a janela. */
  accounts: readonly Account[];
  onConfirm: () => void;
  onClose: () => void;
}

/** A pedido do Jota: quem leva TikTok monetizada sem Shop confirma que sabe o que está comprando antes do pedido existir. */
export function MonetizedConfirmDialog({ accounts, onConfirm, onClose }: MonetizedConfirmDialogProps) {
  const { monetizedTitle, monetizedNotice, monetizedConfirm, monetizedShopButton } = useSiteContent().checkoutPage;
  return (
    <Modal open={accounts.length > 0} title={monetizedTitle} onClose={onClose} placement="center" size="compact">
      <p className="text-sm leading-relaxed text-fog">{monetizedNotice}</p>
      <p className="mt-1.5 text-xs break-words text-mist">
        Conta: <span className="font-semibold text-white">{accounts.map((account) => account.handle).join(", ")}</span>
      </p>
      <div className="mt-4 flex flex-col gap-2">
        <Button type="button" className="w-full" onClick={onConfirm}>
          {monetizedConfirm}
        </Button>
        <ButtonLink to={catalogPathOf("tiktok-shop")} variant="secondary" className="w-full">
          {monetizedShopButton}
        </ButtonLink>
      </div>
    </Modal>
  );
}
