import type { ComponentType } from "react";
import {
  DESCRIPTION_KINDS,
  DESCRIPTION_KIND_LABEL,
  DESCRIPTION_TEMPLATE_MAX,
  DESCRIPTION_VARIABLES,
  type DescriptionTemplates,
} from "@/domain/account-description";
import { CHECKOUT_SOURCE_ORDER, LEAD_SOURCE_LABEL, orderCheckoutSources, type LeadSource } from "@/domain/lead";
import { PAYMENT_PLANS, PAYMENT_PLAN_LABEL } from "@/domain/payment";
import { PLATFORMS, PLATFORM_LABEL } from "@/domain/platform";
import { CATALOG_CARD_NAME_MAX, CATALOG_CARD_TEXT_MAX, CATALOG_CARDS, FAQ_TOPIC_LABEL, FAQ_TOPICS, isFaqTopic, MAX_ABOUT_HIGHLIGHTS, MAX_ABOUT_PHOTOS, MAX_PARTNER_STEPS, type CatalogCard, type PlatformCard, type SiteContent, type SiteSectionKey, type TextCard } from "@/domain/site-content";
import { hasSiteVideo } from "@/domain/site-video";
import { ABOUT_PATH, CATALOG_PATH, PARTNER_PATH, PREVIEW_ACCOUNT_PATH, PREVIEW_CHECKOUT_PATH, PREVIEW_ORDER_PATH } from "@/ui/lib/site-preview";
import { CATALOG_CARD_LABEL } from "@/ui/sections/catalog/category-view";
import { SelectField, ToggleField } from "../components/FormControls";
import { CopyField, CopyListField, ImageCopyField, Repeater, type FieldErrors } from "./fields";
import { HeroVideoField } from "./HeroVideoField";
import { PageButtonsField } from "./PageButtonsField";
import { ProofPointsField } from "./ProofPointsField";

interface SectionFormProps<K extends SiteSectionKey> {
  value: SiteContent[K];
  /** O rascunho inteiro, para uma seção partir do texto de outra. */
  content: SiteContent;
  onChange: (value: SiteContent[K]) => void;
  errors: FieldErrors;
}

type Form<K extends SiteSectionKey> = ComponentType<SectionFormProps<K>>;

/** Liga cada campo de texto ao seu caminho ("hero.title") e à atualização da seção. */
function copyFieldsFor<K extends SiteSectionKey>(key: K, { value, onChange, errors }: SectionFormProps<K>) {
  return <F extends keyof SiteContent[K] & string>(field: F, label: string, max: number, extra: { multiline?: boolean; hint?: string } = {}) => (
    <CopyField
      label={label}
      path={`${key}.${field}`}
      value={String(value[field] ?? "")}
      max={max}
      errors={errors}
      onChange={(next) => onChange({ ...value, [field]: next })}
      {...extra}
    />
  );
}

const TOKEN_HINT = "Use {dias} para o prazo de garantia e {instagram} para o @ da loja.";

function FourCards({
  path,
  cards,
  onChange,
  errors,
  itemLabel,
}: {
  path: string;
  cards: [TextCard, TextCard, TextCard, TextCard];
  onChange: (cards: [TextCard, TextCard, TextCard, TextCard]) => void;
  errors: FieldErrors;
  itemLabel: string;
}) {
  const update = (index: number, patch: Partial<TextCard>) =>
    onChange(cards.map((card, position) => (position === index ? { ...card, ...patch } : card)) as typeof cards);
  return (
    <div className="space-y-3">
      {cards.map((card, index) => (
        <fieldset key={index} className="space-y-3 rounded-2xl border border-line-strong bg-ink/60 p-3.5">
          <legend className="sr-only">{`${itemLabel} ${index + 1}`}</legend>
          <p aria-hidden className="text-xs font-semibold text-mist">{`${itemLabel} ${index + 1}`}</p>
          <CopyField label="Título" path={`${path}.${index}.title`} value={card.title} max={60} errors={errors} onChange={(title) => update(index, { title })} />
          <CopyField label="Texto" path={`${path}.${index}.text`} value={card.text} max={220} multiline errors={errors} onChange={(text) => update(index, { text })} />
        </fieldset>
      ))}
    </div>
  );
}

const PROFILE_HIDDEN_BY_VIDEO = "Com vídeo, a tela mostra o vídeo: o nome e o @ ficam guardados e voltam se você remover o vídeo.";

const HeroForm: Form<"hero"> = (props) => {
  const copy = copyFieldsFor("hero", props);
  const { value, onChange, errors } = props;
  return (
    <>
      {copy("badge", "Selo acima do título", 60)}
      {copy("title", "Título", 60)}
      {copy("titleHighlight", "Final do título (em degradê)", 40, { hint: "Opcional." })}
      {copy("subtitle", "Texto de apoio", 260, { multiline: true })}
      <div className="grid gap-3">
        {copy("primaryCta", "Botão principal", 32)}
        {copy("secondaryCta", "Botão secundário", 32)}
      </div>
      <ProofPointsField points={value.proofPoints} errors={errors} onChange={(proofPoints) => onChange({ ...value, proofPoints })} />
      <p className="border-t border-line pt-4 text-xs font-semibold text-mist">Celular ilustrativo</p>
      <HeroVideoField video={value.phoneVideo} onChange={(phoneVideo) => onChange({ ...value, phoneVideo })} />
      <div className="grid gap-3">
        {copy("phoneName", "Nome no perfil", 30, hasSiteVideo(value.phoneVideo) ? { hint: PROFILE_HIDDEN_BY_VIDEO } : {})}
        {copy("phoneHandle", "@ no perfil", 30)}
        {copy("chipTitle", "Selo: título", 24)}
        {copy("chipText", "Selo: texto", 32)}
        {copy("statLabel", "Número: legenda", 40)}
        {copy("statValue", "Número em destaque", 10)}
      </div>
    </>
  );
};

const ProblemForm: Form<"problem"> = (props) => {
  const copy = copyFieldsFor("problem", props);
  const { value, onChange, errors } = props;
  return (
    <>
      {copy("eyebrow", "Chamada pequena", 40)}
      {copy("title", "Título", 60)}
      {copy("titleMuted", "Continuação do título (em cinza)", 60, { hint: "Opcional." })}
      {copy("description", "Texto de apoio", 240, { multiline: true })}
      <div className="space-y-4 rounded-2xl border border-line-strong p-3.5">
        {copy("fromScratchTitle", "Card da esquerda: título", 50)}
        <ImageCopyField label="Card da esquerda: print" path="problem.fromScratchImage" image={value.fromScratchImage} errors={errors} onChange={(fromScratchImage) => onChange({ ...value, fromScratchImage })} />
        <CopyListField label="Card da esquerda: itens" path="problem.fromScratch" items={value.fromScratch} itemMax={90} min={1} max={6} addLabel="Adicionar item" errors={errors} onChange={(fromScratch) => onChange({ ...value, fromScratch })} />
      </div>
      <div className="space-y-4 rounded-2xl border border-electric/30 p-3.5">
        {copy("withUsTitle", "Card da direita: título", 50)}
        <ImageCopyField label="Card da direita: print" path="problem.withUsImage" image={value.withUsImage} errors={errors} onChange={(withUsImage) => onChange({ ...value, withUsImage })} />
        <CopyListField label="Card da direita: itens" path="problem.withUs" items={value.withUs} itemMax={90} min={1} max={6} addLabel="Adicionar item" errors={errors} onChange={(withUs) => onChange({ ...value, withUs })} />
      </div>
    </>
  );
};

const FeaturedForm: Form<"featured"> = (props) => {
  const copy = copyFieldsFor("featured", props);
  return (
    <>
      {copy("eyebrow", "Chamada pequena", 40)}
      {copy("title", "Título", 90)}
      {copy("description", "Texto de apoio", 240, { multiline: true })}
      {copy("allButton", "Botão para ver todas", 24)}
      <p className="text-xs text-mist">As contas em si vêm do estoque, na aba Contas.</p>
    </>
  );
};

const HowItWorksForm: Form<"howItWorks"> = (props) => {
  const copy = copyFieldsFor("howItWorks", props);
  const { value, onChange, errors } = props;
  return (
    <>
      {copy("eyebrow", "Chamada pequena", 40)}
      {copy("title", "Título", 90)}
      <FourCards path="howItWorks.steps" itemLabel="Passo" cards={value.steps} errors={errors} onChange={(steps) => onChange({ ...value, steps })} />
      <p className="text-xs text-mist">Os passos também aparecem em “Como você recebe”, na página de cada conta, enquanto ela usar os passos daqui.</p>
    </>
  );
};

const ResultsForm: Form<"results"> = (props) => {
  const copy = copyFieldsFor("results", props);
  return (
    <>
      {copy("eyebrow", "Chamada pequena", 40)}
      {copy("title", "Título", 90)}
      {copy("description", "Texto de apoio", 240, { multiline: true })}
      {copy("disclaimer", "Aviso abaixo dos prints", 400, { multiline: true })}
      <p className="text-xs text-mist">Os prints vêm da aba Depoimentos. Sem depoimento publicado, a seção some do site.</p>
    </>
  );
};

const PraiseForm: Form<"praise"> = (props) => {
  const copy = copyFieldsFor("praise", props);
  return (
    <>
      {copy("eyebrow", "Chamada pequena", 40)}
      {copy("title", "Título", 90)}
      {copy("description", "Texto de apoio", 240, { multiline: true })}
      {copy("button", "Botão para a ouvidoria", 32)}
      <p className="text-xs text-mist">
        Os elogios vêm de Pessoas &gt; Ouvidoria: em cada elogio, toque em “Mostrar no site”. Sem elogio no site, a seção some.
      </p>
    </>
  );
};

const GuaranteeForm: Form<"guarantee"> = (props) => {
  const copy = copyFieldsFor("guarantee", props);
  const { value, onChange, errors } = props;
  return (
    <>
      {copy("eyebrow", "Chamada pequena", 40)}
      {copy("title", "Título", 90)}
      {copy("description", "Texto de apoio", 240, { multiline: true })}
      <p className="text-xs text-mist">{TOKEN_HINT}</p>
      <FourCards path="guarantee.items" itemLabel="Card" cards={value.items} errors={errors} onChange={(items) => onChange({ ...value, items })} />
    </>
  );
};

const FaqForm: Form<"faq"> = (props) => {
  const copy = copyFieldsFor("faq", props);
  const { value, onChange, errors } = props;
  return (
    <>
      {copy("eyebrow", "Chamada pequena", 40)}
      {copy("title", "Título", 90)}
      {copy("description", "Texto de apoio", 240, { multiline: true })}
      <p className="text-xs text-mist">
        {TOKEN_HINT} Use {"{seguidores_shop}"} para o mínimo de seguidores do Shop completo.
      </p>
      <Repeater
        legend="Perguntas"
        path="faq.items"
        items={value.items}
        errors={errors}
        min={1}
        max={20}
        addLabel="Adicionar pergunta"
        itemLabel={(index) => `Pergunta ${index + 1}`}
        empty={() => ({ question: "", answer: "", tiktokOnly: false, topic: null })}
        onChange={(items) => onChange({ ...value, items })}
        render={(item, update, itemPath) => (
          <>
            <CopyField label="Pergunta" path={`${itemPath}.question`} value={item.question} max={120} errors={errors} onChange={(question) => update({ question })} />
            <CopyField label="Resposta" path={`${itemPath}.answer`} value={item.answer} max={600} multiline errors={errors} onChange={(answer) => update({ answer })} />
            <ToggleField
              label="Só em contas de TikTok"
              description="Na página de uma conta de outra rede, esta pergunta não aparece."
              checked={item.tiktokOnly}
              onChange={(tiktokOnly) => update({ tiktokOnly })}
            />
            <SelectField
              label="Explica qual selo da conta"
              hint="Na página da conta, o selo escolhido ganha o link “Entenda” que abre esta resposta."
              value={item.topic ?? ""}
              options={[{ value: "", label: "Nenhum" }, ...FAQ_TOPICS.map((topic) => ({ value: topic, label: FAQ_TOPIC_LABEL[topic] }))]}
              onChange={(event) => update({ topic: isFaqTopic(event.target.value) ? event.target.value : null })}
            />
          </>
        )}
      />
    </>
  );
};

const FinalCtaForm: Form<"finalCta"> = (props) => {
  const copy = copyFieldsFor("finalCta", props);
  return (
    <>
      {copy("titleLine1", "Título, primeira linha", 50)}
      {copy("titleLine2", "Título, segunda linha", 50, { hint: "Opcional." })}
      {copy("button", "Botão", 32)}
    </>
  );
};

const FooterForm: Form<"footer"> = (props) => {
  const copy = copyFieldsFor("footer", props);
  return (
    <>
      {copy("tagline", "Frase abaixo da logo", 160, { multiline: true })}
      {copy("slogan", "Frase em itálico", 120, { hint: "Opcional." })}
      {copy("disclaimer", "Aviso legal (depois do ©)", 200, { multiline: true })}
    </>
  );
};

const CatalogPageForm: Form<"catalogPage"> = (props) => {
  const copy = copyFieldsFor("catalogPage", props);
  const { value, onChange, errors } = props;
  const updateCardText = (card: CatalogCard, text: string) => onChange({ ...value, cardTexts: { ...value.cardTexts, [card]: text } });
  const updateCardName = (card: CatalogCard, name: string) => onChange({ ...value, cardNames: { ...value.cardNames, [card]: name } });
  return (
    <>
      {copy("eyebrow", "Selo acima do título", 40)}
      {copy("title", "Título", 90, { hint: "Curto fica melhor no celular." })}
      {copy("titleHighlight", "Final do título (em degradê)", 40, { hint: "Opcional." })}
      {copy("description", "Texto de apoio", 240, { multiline: true })}
      {copy("securityTitle", "Card de segurança: título", 60)}
      {copy("securityText", "Card de segurança: texto", 200, { multiline: true, hint: "Use {dias} para o prazo de garantia." })}
      {copy("howItWorksButton", "Botão “Como funciona a compra”", 50, {
        hint: "Abre ali mesmo os quatro passos da compra. Os passos são os de Como funciona, na página inicial: edite lá.",
      })}

      <GroupTitle>Tipos de conta</GroupTitle>
      <p className="text-xs leading-relaxed text-mist">
        Um card por tipo, com quantas contas tem agora e o selo de esgotado quando acaba. Tocar no card mostra só as contas dele. Tipo tirado da vitrine na aba
        Contas some daqui; o Facebook só aparece quando tem conta disponível.
      </p>
      {copy("categoriesTitle", "Título", 60)}
      {copy("categoriesHint", "Texto de apoio", 160, { multiline: true })}
      <fieldset className="space-y-3 rounded-2xl border border-line-strong bg-ink/60 p-3.5">
        <legend className="sr-only">Nome de cada card</legend>
        <p aria-hidden className="text-xs font-semibold text-mist">
          Nome de cada card
        </p>
        <p className="text-xs text-mist">Também vira o título da lista quando o cliente toca no card.</p>
        {CATALOG_CARDS.map((card) => (
          <CopyField
            key={card}
            label={CATALOG_CARD_LABEL[card]}
            path={`catalogPage.cardNames.${card}`}
            value={value.cardNames[card]}
            max={CATALOG_CARD_NAME_MAX}
            errors={errors}
            onChange={(name) => updateCardName(card, name)}
          />
        ))}
      </fieldset>
      <fieldset className="space-y-3 rounded-2xl border border-line-strong bg-ink/60 p-3.5">
        <legend className="sr-only">Frase de cada card</legend>
        <p aria-hidden className="text-xs font-semibold text-mist">
          Frase de cada card
        </p>
        <p className="text-xs text-mist">Fica embaixo do nome do tipo. No celular, até uns 35 caracteres cabem em duas linhas.</p>
        {CATALOG_CARDS.map((card) => (
          <CopyField
            key={card}
            label={CATALOG_CARD_LABEL[card]}
            path={`catalogPage.cardTexts.${card}`}
            value={value.cardTexts[card]}
            max={CATALOG_CARD_TEXT_MAX}
            errors={errors}
            onChange={(text) => updateCardText(card, text)}
          />
        ))}
      </fieldset>

      {copy("soldOutBadge", "Selo do tipo sem conta", 20)}
      {copy("unavailableBadge", "Selo do tipo tirado da vitrine", 30, { hint: "Tipo desligado em Contas > Ajustar vitrine." })}

      <GroupTitle>Lista vazia</GroupTitle>
      {copy("emptyTitle", "Título", 80, { hint: "Aparece quando o filtro escolhido não acha nenhuma conta." })}
      {copy("emptyText", "Texto", 240, { multiline: true })}

      <GroupTitle>Card “O que é cada tipo de TikTok”</GroupTitle>
      {copy("guideButton", "Botão que abre o card", 50, { hint: "Fica ao lado dos tipos de conta. O card também abre sozinho na primeira visita à vitrine." })}
      {copy("guideTitle", "Título", 90)}
      {copy("guideIntro", "Texto de apoio", 200, { multiline: true })}
      {copy("guideFull", "TikTok Shop ativo", 240, { multiline: true })}
      {copy("guidePilot", "TikTok Shop piloto", 240, { multiline: true })}
      {copy("guideMonetized", "Monetizada", 240, { multiline: true })}
      {copy("guideNone", "Sem TikTok Shop", 240, { multiline: true })}
      {copy("guideClose", "Botão que fecha o card", 30)}

      <GroupTitle>Lista de espera (“Me avise quando chegar”)</GroupTitle>
      <ToggleField
        label="Lista de espera ligada"
        description="Desligada, os botões de “Me avise” somem do site. Os tipos fora da vitrine você escolhe na aba Contas."
        checked={value.waitlist}
        onChange={(waitlist) => onChange({ ...value, waitlist })}
      />
      {copy("alertButton", "Botão “Me avise” (nada esgotado)", 60, { hint: "Também é o botão da lista vazia, quando o filtro não acha conta." })}
      {copy("soldOutButton", "Botão “Me avise” (vários tipos esgotados)", 60)}
      {copy("soldOutOneButton", "Botão “Me avise” (um tipo esgotado)", 60, { hint: "Use {tipo} para o nome do tipo esgotado, ex.: Shop ativo." })}

      <GroupTitle>Vitrine desligada</GroupTitle>
      <ToggleField
        label="Vitrine desligada"
        description="Esconde todas as contas do site e mostra o aviso abaixo. Também dá para ligar e desligar na aba Contas."
        checked={value.closed}
        onChange={(closed) => onChange({ ...value, closed })}
      />
      {copy("closedTitle", "Título do aviso", 90)}
      {copy("closedMessage", "Texto do aviso", 400, { multiline: true })}
      {copy("reopenMessage", "Mensagem para a comunidade quando a vitrine volta", 400, {
        multiline: true,
        hint: "Use {link} para o endereço da vitrine.",
      })}
    </>
  );
};

const CheckoutPageForm: Form<"checkoutPage"> = (props) => {
  const copy = copyFieldsFor("checkoutPage", props);
  const { value, onChange, errors } = props;
  const toggle = (source: LeadSource, on: boolean) =>
    onChange({ ...value, sources: orderCheckoutSources(on ? [...value.sources, source] : value.sources.filter((item) => item !== source)) });
  const sourcesError = errors["checkoutPage.sources"];
  return (
    <>
      {copy("sourceQuestion", "Pergunta de origem", 80)}
      <fieldset className="space-y-2">
        <legend className="mb-2 text-xs font-semibold text-mist">Opções que o cliente pode escolher</legend>
        {CHECKOUT_SOURCE_ORDER.map((source) => (
          <ToggleField
            key={source}
            label={LEAD_SOURCE_LABEL[source]}
            description={source === "referral" ? "Pede o nome de quem indicou e liga a venda ao parceiro." : undefined}
            checked={value.sources.includes(source)}
            onChange={(on) => toggle(source, on)}
          />
        ))}
      </fieldset>
      {sourcesError && (
        <p role="alert" className="text-xs text-alert">
          {sourcesError}
        </p>
      )}
      <p className="text-xs text-mist">Com uma opção só, ela já vem marcada para o cliente. Na prévia, o botão de finalizar não registra pedido.</p>
      {copy("abroadTitle", "Aviso para quem mora fora do Brasil: título", 80)}
      {copy("abroadNotice", "Aviso para quem mora fora do Brasil: texto", 400, {
        multiline: true,
        hint: "Aparece quando o cliente marca que mora fora do Brasil e está levando conta do Brasil.",
      })}
      {copy("abroadHelpLabel", "Aviso para quem mora fora do Brasil: link do WhatsApp", 40)}
      {copy("abroadHelpMessage", "Aviso para quem mora fora do Brasil: mensagem pronta do WhatsApp", 300, {
        multiline: true,
        hint: "O cliente toca no link e o seu WhatsApp abre com essa mensagem escrita, pronta para ele enviar.",
      })}
      {copy("foreignTitle", "Aviso de conta de outro país: título", 80, { hint: "Use {pais} para o país da conta." })}
      {copy("foreignNotice", "Aviso de conta de outro país: texto", 400, {
        multiline: true,
        hint: "Aparece em toda compra de conta criada fora do Brasil, inclusive para quem mora no Brasil. Use {pais} para o país da conta.",
      })}
      {copy("monetizedTitle", "Confirmação de conta monetizada sem Shop: título", 90)}
      {copy("monetizedNotice", "Confirmação de conta monetizada sem Shop: explicação", 500, {
        multiline: true,
        hint: "Abre ao finalizar a compra de conta de TikTok monetizada que não tem TikTok Shop. O pedido só é registrado depois que o cliente confirma. Quanto mais curto, menor o card.",
      })}
      {copy("monetizedConfirm", "Confirmação de conta monetizada: botão de confirmar", 50)}
      {copy("monetizedShopButton", "Confirmação de conta monetizada: botão para ver contas com Shop", 50)}
    </>
  );
};

const OrderPageForm: Form<"orderPage"> = (props) => {
  const copy = copyFieldsFor("orderPage", props);
  const { value, onChange, errors } = props;
  const updateStep = (index: number, patch: Partial<TextCard>) =>
    onChange({ ...value, steps: value.steps.map((step, position) => (position === index ? { ...step, ...patch } : step)) as typeof value.steps });
  return (
    <>
      <p className="text-xs text-mist">Use {"{nome}"} para o primeiro nome do cliente e {"{conta}"} para o @ da conta comprada.</p>
      {copy("titleAwaiting", "Título antes de pagar", 60)}
      {copy("titlePaid", "Título com o pagamento confirmado", 60)}
      {copy("reserved", "Frase abaixo do título", 120)}
      <fieldset className="space-y-3 rounded-2xl border border-line-strong bg-ink/60 p-3.5">
        <legend className="sr-only">Card 1</legend>
        <p aria-hidden className="text-xs font-semibold text-mist">Card 1</p>
        {copy("paymentStepTitle", "Título", 60)}
        {PAYMENT_PLANS.map((plan) => (
          <CopyField
            key={plan}
            label={`Texto quando paga com ${PAYMENT_PLAN_LABEL[plan]}`}
            path={`orderPage.paymentStepText.${plan}`}
            value={value.paymentStepText[plan]}
            max={220}
            multiline
            errors={errors}
            onChange={(text) => onChange({ ...value, paymentStepText: { ...value.paymentStepText, [plan]: text } })}
          />
        ))}
      </fieldset>
      <CopyField
        label="Aviso no pagamento com cartão (banco pedindo confirmação)"
        path="orderPage.cardBankConfirmation"
        value={value.cardBankConfirmation}
        max={220}
        multiline
        errors={errors}
        onChange={(cardBankConfirmation) => onChange({ ...value, cardBankConfirmation })}
      />
      {value.steps.map((step, index) => (
        <fieldset key={index} className="space-y-3 rounded-2xl border border-line-strong bg-ink/60 p-3.5">
          <legend className="sr-only">{`Card ${index + 2}`}</legend>
          <p aria-hidden className="text-xs font-semibold text-mist">{`Card ${index + 2}`}</p>
          <CopyField label="Título" path={`orderPage.steps.${index}.title`} value={step.title} max={60} errors={errors} onChange={(title) => updateStep(index, { title })} />
          <CopyField label="Texto" path={`orderPage.steps.${index}.text`} value={step.text} max={220} multiline errors={errors} onChange={(text) => updateStep(index, { text })} />
        </fieldset>
      ))}
      <p className="text-xs text-mist">
        A prévia mostra um pedido de exemplo já pago. O aviso do cartão só aparece enquanto um pagamento no cartão está pendente.
      </p>
    </>
  );
};

function PlatformCardField({
  path,
  label,
  card,
  onChange,
  errors,
}: {
  path: string;
  label: string;
  card: PlatformCard;
  onChange: (card: PlatformCard) => void;
  errors: FieldErrors;
}) {
  return (
    <fieldset className="space-y-3 rounded-2xl border border-line-strong bg-ink/60 p-3.5">
      <legend className="sr-only">{label}</legend>
      <p aria-hidden className="text-xs font-semibold text-mist">{label}</p>
      <CopyField label="Título" path={`${path}.title`} value={card.title} max={60} errors={errors} onChange={(title) => onChange({ ...card, title })} />
      <CopyField label="Texto em contas de TikTok" path={`${path}.tiktok`} value={card.tiktok} max={220} multiline errors={errors} onChange={(tiktok) => onChange({ ...card, tiktok })} />
      <CopyField label="Texto nas outras redes" path={`${path}.other`} value={card.other} max={220} multiline errors={errors} onChange={(other) => onChange({ ...card, other })} />
    </fieldset>
  );
}

const GroupTitle = ({ children }: { children: string }) => <p className="border-t border-line pt-4 text-xs font-semibold text-mist">{children}</p>;

function DescriptionTemplatesField({
  templates,
  errors,
  onChange,
}: {
  templates: DescriptionTemplates;
  errors: FieldErrors;
  onChange: (templates: DescriptionTemplates) => void;
}) {
  return (
    <fieldset className="space-y-3 rounded-2xl border border-line-strong bg-ink/60 p-3.5">
      <legend className="sr-only">Texto de “Sobre esta conta” por tipo de conta</legend>
      <p aria-hidden className="text-xs font-semibold text-mist">Texto de “Sobre esta conta” por tipo de conta</p>
      <p className="text-xs leading-relaxed text-mist">
        Conta nova já aparece com o texto do tipo dela. Conta em que você escreveu um texto próprio na aba Contas continua com o dela. Em branco, o site
        monta o texto sozinho com os números. Use {DESCRIPTION_VARIABLES.map((key) => `{${key}}`).join(", ")} para os dados de cada conta e deixe uma
        linha em branco entre os parágrafos.
      </p>
      {DESCRIPTION_KINDS.map((kind) => (
        <CopyField
          key={kind}
          label={DESCRIPTION_KIND_LABEL[kind]}
          path={`accountPage.descriptionTemplates.${kind}`}
          value={templates[kind]}
          max={DESCRIPTION_TEMPLATE_MAX}
          multiline
          errors={errors}
          onChange={(text) => onChange({ ...templates, [kind]: text })}
        />
      ))}
    </fieldset>
  );
}

type AccountPageContent = SiteContent["accountPage"];

/** Campos de um grupo do quadro: cada rede guarda os textos numa seção própria. */
const STATUS_GROUPS = [
  {
    legend: "TikTok",
    section: "tiktokStatus",
    fields: [
      ["full", "Shop ativo"],
      ["pilot", "Shop piloto"],
      ["none", "Sem TikTok Shop"],
      ["monetized", "Monetizada"],
      ["notMonetized", "Não monetizada"],
    ],
  },
  {
    legend: "Instagram",
    section: "instagramStatus",
    fields: [
      ["shop", "Instagram Shop ativo"],
      ["monetized", "Monetizada"],
      ["earnings", "Formas de ganhar com a conta (aparece em toda conta de Instagram)"],
    ],
  },
  {
    legend: "YouTube",
    section: "youtubeStatus",
    fields: [
      ["monetized", "Monetizado"],
      ["notMonetized", "Não monetizado"],
    ],
  },
] as const;

function StatusBoxFields({ value, errors, onChange }: { value: AccountPageContent; errors: FieldErrors; onChange: (next: AccountPageContent) => void }) {
  const setText = (section: (typeof STATUS_GROUPS)[number]["section"], field: string, text: string) =>
    onChange({ ...value, [section]: { ...value[section], [field]: text } });
  return (
    <fieldset className="space-y-3 rounded-2xl border border-line-strong bg-ink/60 p-3.5">
      <legend className="sr-only">Quadro “O que esta conta tem”</legend>
      <p aria-hidden className="text-xs font-semibold text-mist">Quadro “O que esta conta tem”</p>
      <p className="text-xs leading-relaxed text-mist">
        Aparece abaixo dos números nas contas de TikTok, Instagram e YouTube e mostra só o que vale para cada uma: o Shop (marcado nas Tags da conta) e a
        monetização.
      </p>
      <CopyField
        label="Título do quadro (todas as redes)"
        path="accountPage.tiktokStatus.title"
        value={value.tiktokStatus.title}
        max={60}
        errors={errors}
        onChange={(title) => onChange({ ...value, tiktokStatus: { ...value.tiktokStatus, title } })}
      />
      {STATUS_GROUPS.map((group) => (
        <div key={group.section} className="space-y-3">
          <GroupTitle>{group.legend}</GroupTitle>
          {group.fields.map(([field, label]) => (
            <CopyField
              key={field}
              label={label}
              path={`accountPage.${group.section}.${field}`}
              value={(value[group.section] as Record<string, string>)[field] ?? ""}
              max={240}
              multiline
              errors={errors}
              onChange={(text) => setText(group.section, field, text)}
            />
          ))}
        </div>
      ))}
    </fieldset>
  );
}

const AccountPageForm: Form<"accountPage"> = (props) => {
  const copy = copyFieldsFor("accountPage", props);
  const { value, onChange, errors, content } = props;
  const ownSteps = value.deliverySteps !== null;
  return (
    <>
      <p className="text-xs text-mist">Vale para a página de todas as contas. O texto de “Sobre esta conta”, os números e as fotos de cada uma ficam na aba Contas.</p>

      {copy("profileLink", "Botão para ver a conta na rede", 40, {
        hint: "Aparece abaixo do @ quando a conta tem o link cadastrado na aba Contas. Use {rede} para TikTok, Instagram...",
      })}

      <GroupTitle>Caixa de compra</GroupTitle>
      {copy("priceLabel", "Acima do preço", 40)}
      {copy("pixLine", "Linha do Pix", 60)}
      {copy("cardLine", "Linha do cartão", 60, { hint: "Use {parcelas} para o número máximo de parcelas." })}
      {copy("cardNote", "Observação do cartão", 60, { hint: "Opcional." })}
      {copy("available", "Conta disponível", 140, { multiline: true })}
      {copy("reserved", "Conta reservada por outro cliente", 140)}
      {copy("sold", "Conta vendida", 140)}
      <GroupTitle>Botões</GroupTitle>
      {copy("buyButton", "Botão de comprar", 32)}
      {copy("mobileBuyButton", "Botão de comprar na barra do celular", 20, { hint: "A barra fixa que aparece embaixo no celular quando o botão principal sai da tela." })}
      {copy("cartButton", "Botão de adicionar ao carrinho", 32)}
      {copy("inCartButton", "Mesmo botão, com a conta já no carrinho", 40, { hint: "Leva a pessoa até o carrinho." })}
      {copy("questionButton", "Botão de tirar dúvida", 40, { hint: "Use {canal} para WhatsApp ou Instagram, conforme o contato cadastrado." })}
      {copy("questionMessage", "Mensagem que já vai escrita no WhatsApp", 300, { multiline: true, hint: "Use {conta} para o @ da conta." })}
      {copy("otherButton", "Botão quando não está à venda", 32)}
      <fieldset className="space-y-3 rounded-2xl border border-line-strong bg-ink/60 p-3.5">
        <legend className="sr-only">Card de entrega</legend>
        <p aria-hidden className="text-xs font-semibold text-mist">Card de entrega</p>
        <CopyField label="Título" path="accountPage.perkDelivery.title" value={value.perkDelivery.title} max={60} errors={errors} onChange={(title) => onChange({ ...value, perkDelivery: { ...value.perkDelivery, title } })} />
        <CopyField label="Texto" path="accountPage.perkDelivery.text" value={value.perkDelivery.text} max={220} multiline errors={errors} onChange={(text) => onChange({ ...value, perkDelivery: { ...value.perkDelivery, text } })} />
      </fieldset>
      <PlatformCardField path="accountPage.perkGuarantee" label="Card de garantia" card={value.perkGuarantee} errors={errors} onChange={(perkGuarantee) => onChange({ ...value, perkGuarantee })} />
      <PlatformCardField path="accountPage.perkSupport" label="Card de suporte" card={value.perkSupport} errors={errors} onChange={(perkSupport) => onChange({ ...value, perkSupport })} />
      <p className="text-xs text-mist">{TOKEN_HINT}</p>
      {copy("instagramWarranty", "Aviso nas contas do Instagram", 300, {
        multiline: true,
        hint: "Aparece só na página das contas do Instagram, acima do botão de comprar. Use {dias} para o prazo de garantia. Vazio esconde o aviso.",
      })}

      <GroupTitle>Sobre e ficha técnica</GroupTitle>
      {copy("aboutTitle", "Título de “Sobre esta conta”", 60)}
      <DescriptionTemplatesField
        templates={value.descriptionTemplates}
        errors={errors}
        onChange={(descriptionTemplates) => onChange({ ...value, descriptionTemplates })}
      />
      {copy("nicheNote", "Aviso abaixo da descrição (contas com nicho)", 240, { multiline: true, hint: "Opcional." })}
      <StatusBoxFields value={value} errors={errors} onChange={onChange} />
      {copy("specsTitle", "Título da ficha técnica", 60)}
      <p className="text-xs text-mist">
        A ficha técnica de cada conta se edita na própria conta, na aba Contas. Abaixo, as linhas fixas que entram na ficha automática (contas em que a ficha não foi editada), depois dos números.
      </p>
      {PLATFORMS.map((platform) => (
        <Repeater
          key={platform}
          legend={`Linhas fixas em contas de ${PLATFORM_LABEL[platform]}`}
          path={`accountPage.fixedSpecs.${platform}`}
          items={value.fixedSpecs[platform]}
          onChange={(specs) => onChange({ ...value, fixedSpecs: { ...value.fixedSpecs, [platform]: specs } })}
          errors={errors}
          min={0}
          max={8}
          addLabel="Adicionar linha"
          itemLabel={(index) => `Linha ${index + 1}`}
          empty={() => ({ label: "", value: "" })}
          render={(item, update, itemPath) => (
            <div className="space-y-3">
              <CopyField label="Nome" path={`${itemPath}.label`} value={item.label} max={40} errors={errors} onChange={(label) => update({ label })} />
              <CopyField label="Valor" path={`${itemPath}.value`} value={item.value} max={60} errors={errors} onChange={(next) => update({ value: next })} />
            </div>
          )}
        />
      ))}

      <GroupTitle>O que está incluso</GroupTitle>
      {copy("includedTitle", "Título", 60)}
      <p className="text-xs text-mist">
        Monetização ativa, TikTok Shop, conta profissional e o tipo de acesso do Facebook entram sozinhos, pelos dados de cada conta. Abaixo, os itens fixos de cada rede; numa conta de fora do Brasil, &quot;e brasileiros&quot; sai sozinho.
      </p>
      {PLATFORMS.map((platform) => (
        <CopyListField
          key={platform}
          label={`Itens em contas de ${PLATFORM_LABEL[platform]}`}
          path={`accountPage.included.${platform}`}
          items={value.included[platform]}
          itemMax={90}
          min={1}
          max={10}
          addLabel="Adicionar item"
          errors={errors}
          onChange={(items) => onChange({ ...value, included: { ...value.included, [platform]: items } })}
        />
      ))}

      <GroupTitle>Como você recebe</GroupTitle>
      {copy("deliveryTitle", "Título", 60)}
      <ToggleField
        label="Usar os passos de Como funciona"
        description="Ligado, esta parte mostra os mesmos quatro passos da página inicial. Desligue para escrever passos só para a página da conta."
        checked={!ownSteps}
        onChange={(shared) => onChange({ ...value, deliverySteps: shared ? null : structuredClone(content.howItWorks.steps) })}
      />
      {value.deliverySteps && (
        <FourCards
          path="accountPage.deliverySteps"
          itemLabel="Passo"
          cards={value.deliverySteps}
          errors={errors}
          onChange={(deliverySteps) => onChange({ ...value, deliverySteps })}
        />
      )}

      <GroupTitle>Fim da página</GroupTitle>
      {copy("faqTitle", "Título das dúvidas", 60, { hint: "As perguntas são as mesmas da seção Dúvidas." })}
      {copy("relatedTitle", "Título das contas parecidas", 60)}
      <p className="text-xs text-mist">A prévia mostra a primeira conta do estoque.</p>
    </>
  );
};

const PartnerPageForm: Form<"partnerPage"> = (props) => {
  const copy = copyFieldsFor("partnerPage", props);
  const { value, onChange, errors } = props;
  return (
    <>
      {copy("eyebrow", "Chamada pequena", 40)}
      {copy("title", "Título", 90)}
      {copy("description", "Texto de apoio", 240, { multiline: true })}
      <PageButtonsField path="partnerPage.buttons" buttons={value.buttons} errors={errors} onChange={(buttons) => onChange({ ...value, buttons })} />
      <p className="text-xs text-mist">Os mesmos botões aparecem no topo e no fim da página. Arraste para mudar a ordem.</p>

      <GroupTitle>Como funciona</GroupTitle>
      <Repeater
        legend="Passos"
        path="partnerPage.steps"
        items={value.steps}
        onChange={(steps) => onChange({ ...value, steps })}
        errors={errors}
        min={1}
        max={MAX_PARTNER_STEPS}
        addLabel="Adicionar passo"
        itemLabel={(index) => `Passo ${index + 1}`}
        empty={() => ({ title: "", text: "" })}
        render={(step, update, itemPath) => (
          <>
            <CopyField label="Título" path={`${itemPath}.title`} value={step.title} max={60} errors={errors} onChange={(title) => update({ title })} />
            <CopyField label="Texto" path={`${itemPath}.text`} value={step.text} max={220} multiline errors={errors} onChange={(text) => update({ text })} />
          </>
        )}
      />

      <GroupTitle>Vantagens</GroupTitle>
      {copy("perksTitle", "Título", 60)}
      <CopyListField
        label="Itens"
        path="partnerPage.perks"
        items={value.perks}
        itemMax={90}
        min={1}
        max={6}
        addLabel="Adicionar vantagem"
        errors={errors}
        onChange={(perks) => onChange({ ...value, perks })}
      />

      <GroupTitle>Chamada no fim da página</GroupTitle>
      {copy("ctaTitle", "Título", 60)}
      {copy("ctaText", "Texto", 220, { multiline: true })}
    </>
  );
};

const AboutPageForm: Form<"aboutPage"> = (props) => {
  const copy = copyFieldsFor("aboutPage", props);
  const { value, onChange, errors } = props;
  return (
    <>
      {copy("eyebrow", "Chamada pequena (também é o nome da aba do navegador)", 40)}
      {copy("title", "Título", 90)}
      {copy("description", "Texto de apoio", 240, { multiline: true })}
      <PageButtonsField path="aboutPage.buttons" buttons={value.buttons} errors={errors} onChange={(buttons) => onChange({ ...value, buttons })} />
      <p className="text-xs text-mist">Os mesmos botões aparecem no topo e no fim da página. Arraste para mudar a ordem.</p>

      <GroupTitle>Foto principal</GroupTitle>
      <ImageCopyField label="Sua foto" path="aboutPage.photo" image={value.photo} errors={errors} onChange={(photo) => onChange({ ...value, photo })} />
      {value.photo.url && (
        <button
          type="button"
          onClick={() => onChange({ ...value, photo: { ...value.photo, url: "" } })}
          className="text-xs text-mist underline-offset-4 hover:text-white hover:underline"
        >
          Tirar a foto (a página mostra um ícone no lugar)
        </button>
      )}

      <GroupTitle>História</GroupTitle>
      {copy("storyTitle", "Título", 60)}
      {copy("story", "Texto", 3000, { multiline: true, hint: "Deixe uma linha em branco para começar outro parágrafo." })}

      <GroupTitle>Destaques</GroupTitle>
      {copy("highlightsTitle", "Título", 60)}
      <Repeater
        legend="Cards"
        path="aboutPage.highlights"
        items={value.highlights}
        onChange={(highlights) => onChange({ ...value, highlights })}
        errors={errors}
        min={0}
        max={MAX_ABOUT_HIGHLIGHTS}
        addLabel="Adicionar destaque"
        itemLabel={(index) => `Destaque ${index + 1}`}
        empty={() => ({ title: "", text: "" })}
        render={(highlight, update, itemPath) => (
          <>
            <CopyField label="Título" path={`${itemPath}.title`} value={highlight.title} max={60} errors={errors} onChange={(title) => update({ title })} />
            <CopyField label="Texto" path={`${itemPath}.text`} value={highlight.text} max={220} multiline errors={errors} onChange={(text) => update({ text })} />
          </>
        )}
      />
      <p className="text-xs text-mist">Sem nenhum destaque, essa parte some da página.</p>

      <GroupTitle>Fotos</GroupTitle>
      <Repeater
        legend="Galeria"
        path="aboutPage.gallery"
        items={value.gallery}
        onChange={(gallery) => onChange({ ...value, gallery })}
        errors={errors}
        min={0}
        max={MAX_ABOUT_PHOTOS}
        addLabel="Adicionar foto"
        itemLabel={(index) => `Foto ${index + 1}`}
        empty={() => ({ url: "", alt: "" })}
        render={(photo, update, itemPath) => <ImageCopyField label="Foto" path={itemPath} image={photo} errors={errors} onChange={(next) => update(next)} />}
      />
      <p className="text-xs text-mist">Até {MAX_ABOUT_PHOTOS} fotos, numa grade. Sem nenhuma, essa parte some da página.</p>
    </>
  );
};

const SeoForm: Form<"seo"> = (props) => {
  const copy = copyFieldsFor("seo", props);
  return (
    <>
      {copy("title", "Título na aba do navegador e no Google", 70)}
      {copy("description", "Descrição no Google", 170, { multiline: true, hint: "Entre 120 e 160 caracteres funciona melhor." })}
    </>
  );
};

export interface SiteSectionDefinition<K extends SiteSectionKey = SiteSectionKey> {
  key: K;
  title: string;
  description: string;
  /** Página e elemento que a prévia mostra quando a seção abre. */
  path: "/" | typeof CATALOG_PATH | typeof PREVIEW_ORDER_PATH | typeof PREVIEW_ACCOUNT_PATH | typeof PREVIEW_CHECKOUT_PATH | typeof PARTNER_PATH | typeof ABOUT_PATH;
  anchor: string;
  Form: Form<K>;
}

const define = <K extends SiteSectionKey>(definition: SiteSectionDefinition<K>) => definition as unknown as SiteSectionDefinition;

/** Seções na ordem em que aparecem no site. */
export const SITE_SECTIONS: readonly SiteSectionDefinition[] = [
  define({ key: "hero", title: "Topo", description: "Título, texto e botões da primeira tela", path: "/", anchor: "hero-title", Form: HeroForm }),
  define({ key: "problem", title: "Por que comprar pronta", description: "Comparação com os dois prints", path: "/", anchor: "problema-title", Form: ProblemForm }),
  define({ key: "featured", title: "Contas em destaque", description: "Textos acima das contas da vitrine", path: "/", anchor: "destaques-title", Form: FeaturedForm }),
  define({ key: "howItWorks", title: "Como funciona", description: "Os quatro passos da compra", path: "/", anchor: "como-funciona-title", Form: HowItWorksForm }),
  define({ key: "results", title: "Resultados", description: "Textos da faixa de prints", path: "/", anchor: "resultados-title", Form: ResultsForm }),
  define({ key: "praise", title: "Elogios", description: "Textos da seção de elogios da ouvidoria", path: "/", anchor: "elogios-title", Form: PraiseForm }),
  define({ key: "guarantee", title: "Garantia", description: "Os quatro cards de segurança", path: "/", anchor: "garantia-title", Form: GuaranteeForm }),
  define({ key: "faq", title: "Dúvidas", description: "Perguntas frequentes da home e das contas", path: "/", anchor: "duvidas-title", Form: FaqForm }),
  define({ key: "finalCta", title: "Chamada final", description: "O bloco antes do rodapé", path: "/", anchor: "cta-title", Form: FinalCtaForm }),
  define({ key: "footer", title: "Rodapé", description: "Frases e aviso legal", path: "/", anchor: "rodape", Form: FooterForm }),
  define({
    key: "catalogPage",
    title: "Vitrine",
    description: "Topo da página de contas, card de segurança, tipos de conta e botões do “Me avise”",
    path: CATALOG_PATH,
    anchor: "vitrine-title",
    Form: CatalogPageForm,
  }),
  define({
    key: "accountPage",
    title: "Página da conta",
    description: "Caixa de compra, o que está incluso e como você recebe",
    path: PREVIEW_ACCOUNT_PATH,
    anchor: "incluso-title",
    Form: AccountPageForm,
  }),
  define({
    key: "checkoutPage",
    title: "Checkout",
    description: "De onde o cliente veio e avisos de país (proxy e emulador)",
    path: PREVIEW_CHECKOUT_PATH,
    anchor: "checkout-origem",
    Form: CheckoutPageForm,
  }),
  define({
    key: "orderPage",
    title: "Página do pedido",
    description: "Pedido recebido e pagamento confirmado",
    path: PREVIEW_ORDER_PATH,
    anchor: "pedido-title",
    Form: OrderPageForm,
  }),
  define({
    key: "partnerPage",
    title: "Seja parceiro",
    description: "Explicação da parceria, passos e botões (WhatsApp ou link)",
    path: PARTNER_PATH,
    anchor: "parceiro-title",
    Form: PartnerPageForm,
  }),
  define({
    key: "aboutPage",
    title: "Quem sou eu",
    description: "Sua foto, história, destaques, fotos e botões",
    path: ABOUT_PATH,
    anchor: "sobre-title",
    Form: AboutPageForm,
  }),
  define({ key: "seo", title: "Google e aba do navegador", description: "Título e descrição da página inicial", path: "/", anchor: "hero-title", Form: SeoForm }),
];
