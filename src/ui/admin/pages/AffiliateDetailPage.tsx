import { ArrowLeft, Copy, Eye, TicketPercent } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import {
  affiliateCouponSchema,
  cancelAffiliateCommission,
  changeAffiliateStatus,
  createAffiliateCoupon,
  linkAffiliatePartner,
  loadAffiliateDetail,
  reviewAffiliateCoupon,
  revealAffiliateDocument,
  type AffiliateDetail,
} from "@/application/affiliate-use-cases";
import { fieldErrorsOf } from "@/application/schemas";
import {
  AFFILIATE_STATUSES,
  AFFILIATE_STATUS_LABEL,
  affiliateCouponLabel,
  affiliateLink,
  type AffiliateCommission,
  type AffiliateCouponEntry,
  type AffiliateStatus,
} from "@/domain/affiliate";
import { formatDocument } from "@/domain/brazil";
import { normalizeCouponCode } from "@/domain/coupon";
import { formatBRL } from "@/domain/money";
import { AffiliateStatusBadge } from "@/ui/components/affiliate/AffiliateBadges";
import { CommissionList } from "@/ui/components/affiliate/CommissionList";
import { Button, ButtonLink } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { RemoveAffiliateSection } from "../affiliates/RemoveAffiliateSection";
import { AffiliateRulesSection, AssignOrderSection, OwnCommissionSection, PayoutSection, ReferralLinksSection } from "../affiliates/AffiliateDetailSections";
import { FormSection, InlineError, LoadingBlock, PageHeader } from "../components/AdminUi";
import { affiliatePreviewPath } from "../affiliates/AffiliatePreviewRoot";
import { partnersTabPath } from "../affiliates/PartnersTabs";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SegmentedField, SelectField, TextAreaField } from "../components/FormControls";
import { Kpi } from "../components/Kpi";
import { useAdminQuery, useMutation } from "../hooks";
import { formatDate } from "../lib/dates";
import { useToast } from "../toast";

const DEFAULT_BACK_PATH = partnersTabPath("afiliados");

const STATUS_HINT: Record<AffiliateStatus, string> = {
  pending: "Ainda não divulga: o link não conta clique nem venda.",
  approved: "Divulga, vê a vitrine e recebe comissão.",
  rejected: "Cadastro recusado. Não entra no painel de afiliado.",
  suspended: "Pausa: o link para de contar venda até você aprovar de novo. Comissões já geradas continuam.",
  blocked: "Fim da parceria: o link para de contar venda.",
};

function ProfileFacts({ detail }: { detail: AffiliateDetail }) {
  const toast = useToast();
  const { affiliate } = detail;
  const [document, setDocument] = useState<string | null>(null);
  const reveal = useMutation((deps, id: string) => revealAffiliateDocument(deps, id));
  const link = affiliateLink(window.location.origin, affiliate.code);

  const showDocument = async () => {
    const value = await reveal.run(affiliate.id);
    setDocument(value ?? "Sem acesso ao CPF");
  };

  const copy = async () => {
    await navigator.clipboard.writeText(link);
    toast.show("Link geral copiado.");
  };

  const facts: [string, string][] = [
    ["E-mail", affiliate.email],
    ["WhatsApp", affiliate.whatsapp ?? "Não informou"],
    ["Chave Pix", affiliate.pixKey ?? "Ainda não cadastrou"],
    ["Cadastro", formatDate(affiliate.createdAt)],
    ["Aceitou os termos", formatDate(affiliate.termsAcceptedAt)],
    ["Aprovado em", affiliate.approvedAt ? formatDate(affiliate.approvedAt) : "Não aprovado"],
  ];

  return (
    <FormSection title="Ficha">
      <dl className="grid gap-3 sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-mist">{label}</dt>
            <dd className="truncate text-sm text-white">{value}</dd>
          </div>
        ))}
        <div className="min-w-0">
          <dt className="text-xs text-mist">CPF</dt>
          <dd className="text-sm text-white">
            {document !== null ? (
              /^\d{11}$/.test(document) ? formatDocument(document) : document
            ) : (
              <button type="button" onClick={() => void showDocument()} disabled={reveal.pending} className="inline-flex items-center gap-1.5 font-medium text-electric hover:text-white">
                <Eye aria-hidden className="size-3.5" /> {reveal.pending ? "Abrindo…" : "Ver CPF"}
              </button>
            )}
          </dd>
        </div>
      </dl>
      <div className="flex min-w-0 items-center gap-2 rounded-xl border border-line bg-ink/60 px-3 py-2.5">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-fog">{link}</span>
        <button type="button" onClick={() => void copy()} aria-label="Copiar link geral" className="grid size-8 shrink-0 place-items-center rounded-full text-mist hover:bg-white/[0.06] hover:text-white">
          <Copy aria-hidden className="size-4" />
        </button>
      </div>
      {reveal.error && <InlineError message={reveal.error.message} />}
    </FormSection>
  );
}

function StatusSection({ detail, onSaved }: { detail: AffiliateDetail; onSaved: () => void }) {
  const toast = useToast();
  const [status, setStatus] = useState<AffiliateStatus>(detail.affiliate.status);
  const [note, setNote] = useState(detail.affiliate.statusNote ?? "");
  const save = useMutation(async (deps, id: string, raw: unknown) => {
    await changeAffiliateStatus(deps, id, raw);
    return true;
  });
  const changed = status !== detail.affiliate.status || note !== (detail.affiliate.statusNote ?? "");

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const done = await save.run(detail.affiliate.id, { status, statusNote: note });
    if (!done) return;
    toast.show(`Situação: ${AFFILIATE_STATUS_LABEL[status]}.`);
    onSaved();
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      <FormSection title="Situação" description={STATUS_HINT[status]}>
        <SelectField
          label="Situação do afiliado"
          value={status}
          onChange={(event) => setStatus(event.target.value as AffiliateStatus)}
          options={AFFILIATE_STATUSES.map((value) => ({ value, label: AFFILIATE_STATUS_LABEL[value] }))}
        />
        <TextAreaField
          label="Anotação interna (opcional)"
          rows={2}
          maxLength={500}
          placeholder="Ex.: suspenso por divulgar promessa de ganho."
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        {save.error && <InlineError message={save.error.message} />}
        <div className="flex justify-end">
          <Button type="submit" disabled={!changed || save.pending}>
            {save.pending ? "Salvando…" : "Salvar situação"}
          </Button>
        </div>
      </FormSection>
    </form>
  );
}

function PartnerSection({ detail, onSaved }: { detail: AffiliateDetail; onSaved: () => void }) {
  const toast = useToast();
  const link = useMutation(async (deps, id: string, partnerId: string | null) => {
    await linkAffiliatePartner(deps, id, partnerId);
    return true;
  });

  const onChange = async (partnerId: string) => {
    const done = await link.run(detail.affiliate.id, partnerId || null);
    if (!done) return;
    toast.show(partnerId ? "Afiliado ligado ao parceiro." : "Ligação com o parceiro removida.");
    onSaved();
  };

  return (
    <FormSection title="Parceiro" description="Se a pessoa também te fornece contas, ligue ao cadastro de parceiro dela para ver tudo junto.">
      <SelectField
        label="Parceiro ligado"
        value={detail.affiliate.partnerId ?? ""}
        disabled={link.pending}
        onChange={(event) => void onChange(event.target.value)}
        options={[{ value: "", label: "Nenhum" }, ...detail.partners.map((partner) => ({ value: partner.id, label: partner.name }))]}
      />
      {detail.partner && (
        <Link to={`/admin/parceiros/${detail.partner.id}`} className="text-sm font-medium text-electric hover:text-white">
          Abrir o cadastro de {detail.partner.name}
        </Link>
      )}
      {link.error && <InlineError message={link.error.message} />}
    </FormSection>
  );
}

type CouponMode = "referral" | "discount";

const COUPON_MODE_OPTIONS: { value: CouponMode; label: string }[] = [
  { value: "referral", label: "Sem desconto (só indicação)" },
  { value: "discount", label: "Com desconto" },
];

/** Cupom que o afiliado pediu: só vale depois que a loja aprova. */
function PendingCoupon({ coupon, onReviewed }: { coupon: AffiliateCouponEntry; onReviewed: () => void }) {
  const toast = useToast();
  const review = useMutation(async (deps, approve: boolean) => {
    await reviewAffiliateCoupon(deps, coupon.id, approve);
    return true;
  });

  const decide = async (approve: boolean) => {
    const done = await review.run(approve);
    if (!done) return;
    toast.show(approve ? `Cupom ${coupon.code} aprovado. Já está valendo.` : `Cupom ${coupon.code} recusado. O afiliado pode pedir outro nome.`);
    onReviewed();
  };

  return (
    <div className="space-y-3 rounded-xl border border-amber-300/30 bg-amber-300/[0.06] p-4">
      <p className="text-sm text-fog">
        O afiliado pediu o cupom <strong className="font-mono text-white">{coupon.code}</strong> ({affiliateCouponLabel(coupon, formatBRL)}). Ele só vale depois que você aprovar.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={review.pending} onClick={() => void decide(true)}>
          Aprovar cupom
        </Button>
        <Button type="button" variant="secondary" disabled={review.pending} onClick={() => void decide(false)}>
          Recusar
        </Button>
      </div>
      {review.error && <InlineError message={review.error.message} />}
    </div>
  );
}

const couponEntryLabel = (coupon: AffiliateCouponEntry) => {
  if (coupon.review === "rejected") return "recusado";
  return coupon.active ? affiliateCouponLabel(coupon, formatBRL) : "desativado";
};

function CouponSection({ detail, onSaved }: { detail: AffiliateDetail; onSaved: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<CouponMode>("referral");
  const [code, setCode] = useState(() => normalizeCouponCode(detail.affiliate.code));
  const [value, setValue] = useState("10");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useMutation(async (deps, id: string, raw: unknown) => {
    await createAffiliateCoupon(deps, id, raw);
    return true;
  });
  const approved = detail.affiliate.status === "approved";
  const referral = mode === "referral";
  const pending = detail.coupons.filter((coupon) => coupon.review === "pending");
  const decided = detail.coupons.filter((coupon) => coupon.review !== "pending");

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const raw = { code, kind: "percent", value: referral ? 0 : Number(value.trim()) };
    const result = affiliateCouponSchema.safeParse(raw);
    setErrors(result.success ? {} : fieldErrorsOf(result.error));
    if (!result.success) return;
    const done = await create.run(detail.affiliate.id, raw);
    if (!done) return;
    toast.show(`Cupom ${normalizeCouponCode(code)} criado${referral ? " (sem desconto)" : ""}. Já aparece no painel do afiliado.`);
    setCode("");
    onSaved();
  };

  return (
    <FormSection
      title="Cupom exclusivo"
      description="O cupom vence o link de outro afiliado: a venda é dele. Com desconto, o cliente ainda ganha o desconto; sem desconto, o cupom só marca a indicação. Edite ou pause na aba Cupons."
    >
      {pending.map((coupon) => (
        <PendingCoupon key={coupon.id} coupon={coupon} onReviewed={onSaved} />
      ))}
      {decided.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {decided.map((coupon) => (
            <li key={coupon.id} className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1 font-mono text-sm text-white">
              <TicketPercent aria-hidden className="size-4 text-electric" /> {coupon.code}
              <span className="font-sans text-xs text-mist">{couponEntryLabel(coupon)}</span>
            </li>
          ))}
        </ul>
      )}
      {approved ? (
        <form onSubmit={onSubmit} noValidate className="space-y-3">
          <SegmentedField<CouponMode> legend="Desconto para o cliente" name="couponMode" value={mode} options={COUPON_MODE_OPTIONS} onChange={setMode} />
          <div className={referral ? "grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start" : "grid gap-3 sm:grid-cols-[1fr_8rem_auto] sm:items-start"}>
            <TextField
              label="Código"
              name="code"
              autoComplete="off"
              spellCheck={false}
              maxLength={30}
              placeholder={`Ex.: ${normalizeCouponCode(detail.affiliate.code)}`}
              className="[&_input]:font-mono [&_input]:uppercase"
              value={code}
              onChange={(event) => setCode(normalizeCouponCode(event.target.value).replace(/\s+/g, ""))}
              error={errors.code}
            />
            {!referral && (
              <TextField
                label="Desconto (%)"
                name="value"
                inputMode="numeric"
                value={value}
                onChange={(event) => setValue(event.target.value.replace(/\D/g, ""))}
                error={errors.value}
              />
            )}
            <Button type="submit" className="sm:mt-7" disabled={create.pending}>
              {create.pending ? "Criando…" : "Criar cupom"}
            </Button>
          </div>
          {referral && <p className="text-xs text-mist">O cliente digita o cupom e paga o preço cheio. A venda conta para {detail.affiliate.name.split(" ")[0]}.</p>}
        </form>
      ) : (
        <p className="text-sm text-mist">Aprove o afiliado para criar o cupom dele.</p>
      )}
      {create.error && <InlineError message={create.error.message} />}
    </FormSection>
  );
}

function AffiliateDetailView({ detail, reload, backPath }: { detail: AffiliateDetail; reload: () => void; backPath: string }) {
  const toast = useToast();
  const { affiliate, totals } = detail;
  const [canceling, setCanceling] = useState<AffiliateCommission | null>(null);
  const cancel = useMutation(async (deps, id: string) => {
    await cancelAffiliateCommission(deps, id);
    return true;
  });

  const confirmCancel = async () => {
    if (!canceling) return;
    const done = await cancel.run(canceling.id);
    if (!done) return;
    toast.show(`Comissão do pedido ${canceling.orderCode} cancelada.`);
    setCanceling(null);
    reload();
  };

  return (
    <>
      <Link to={backPath} className="inline-flex items-center gap-2 text-sm text-mist hover:text-white">
        <ArrowLeft aria-hidden className="size-4" /> Voltar para os afiliados
      </Link>
      <div className="mt-4">
        <PageHeader
          title={affiliate.name}
          action={
            <ButtonLink to={affiliatePreviewPath(affiliate.id)} variant="secondary">
              <Eye aria-hidden className="size-4" /> Ver como {affiliate.name.split(" ")[0]}
            </ButtonLink>
          }
          description={
            <span className="flex flex-wrap items-center gap-2">
              <AffiliateStatusBadge status={affiliate.status} /> <span className="font-mono text-xs">?ref={affiliate.code}</span>
            </span>
          }
        />
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Cliques" value={String(detail.clicks)} />
        <Kpi label="Vendas" value={String(totals.sales)} hint={detail.conversion === null ? "Sem cliques ainda" : `${detail.conversion.toLocaleString("pt-BR")}% dos cliques`} />
        <Kpi label="Pendente" value={formatBRL(totals.pending)} hint="Garantia correndo" />
        <Kpi label="Liberado" value={formatBRL(totals.balance)} hint={totals.reserved > 0 ? `+ ${formatBRL(totals.reserved)} em código de saldo` : "Pronto para pagar"} />
        <Kpi label="Pago" value={formatBRL(totals.paid)} />
      </dl>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <ProfileFacts detail={detail} />
          <PayoutSection detail={detail} onPaid={reload} />
          <ReferralLinksSection detail={detail} onSaved={reload} />
          <PartnerSection detail={detail} onSaved={reload} />
        </div>
        <div className="space-y-6">
          <StatusSection key={`${affiliate.status}:${affiliate.statusNote ?? ""}`} detail={detail} onSaved={reload} />
          <OwnCommissionSection key={JSON.stringify(affiliate.commission)} detail={detail} onSaved={reload} />
          <AffiliateRulesSection detail={detail} onChanged={reload} />
          <CouponSection detail={detail} onSaved={reload} />
          <AssignOrderSection detail={detail} onAssigned={reload} />
          <RemoveAffiliateSection detail={detail} backPath={backPath} />
        </div>
      </div>

      <section aria-labelledby="commissions-title" className="mt-8 space-y-4">
        <h2 id="commissions-title" className="font-display text-lg font-semibold text-white">
          Comissões
        </h2>
        {cancel.error && <InlineError message={cancel.error.message} />}
        {detail.commissions.length === 0 ? (
          <EmptyState title="Nenhuma venda ainda" description="Quando alguém pagar um pedido pelo link ou cupom deste afiliado, a comissão aparece aqui." />
        ) : (
          <CommissionList commissions={detail.commissions} onCancel={setCanceling} />
        )}
      </section>

      <ConfirmDialog
        open={canceling !== null}
        title="Cancelar esta comissão?"
        description={
          canceling ? (
            <>
              A comissão de <strong className="text-white">{formatBRL(canceling.amount)}</strong> do pedido {canceling.orderCode} sai do saldo do afiliado.
              Use quando a venda for devolvida ou houver fraude. Não dá para desfazer.
            </>
          ) : null
        }
        confirmLabel="Cancelar comissão"
        pending={cancel.pending}
        onConfirm={() => void confirmCancel()}
        onClose={() => setCanceling(null)}
      />
    </>
  );
}

/** `backPath`: a aba Afiliados do Jota (padrão) ou a aba Afiliados do painel da desenvolvedora. */
export default function AffiliateDetailPage({ backPath = DEFAULT_BACK_PATH }: { backPath?: string }) {
  const { id = "" } = useParams();
  const detail = useAdminQuery((deps) => loadAffiliateDetail(deps, id), `affiliate:${id}`);

  if (detail.status === "loading") return <LoadingBlock />;
  if (detail.status === "error") return <ErrorState message={detail.error.message} onRetry={detail.reload} />;
  if (!detail.data) {
    return (
      <EmptyState
        title="Afiliado não encontrado"
        description="Ele pode ter sido apagado. Volte para a lista de afiliados."
        action={
          <Link to={backPath} className="text-sm font-medium text-electric hover:text-white">
            Voltar para os afiliados
          </Link>
        }
      />
    );
  }
  return <AffiliateDetailView detail={detail.data} reload={detail.reload} backPath={backPath} />;
}
