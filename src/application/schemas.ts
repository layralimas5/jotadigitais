import { FLOW_LIMITS, FLOW_NAME_MAX, flowProblems, type FlowEdge, type FlowNode } from "@/domain/whatsapp-flow";
import { z } from "zod";
import { ACCOUNT_DEVICES } from "@/domain/account-device";
import { DESCRIPTION_KINDS, DESCRIPTION_TEMPLATE_MAX, type DescriptionKind } from "@/domain/account-description";
import { normalizePermissions, STAFF_PERMISSIONS } from "@/domain/admin-user";
import {
  ACCOUNT_STATUSES,
  EMPTY_MOCKUP,
  MAX_ACCOUNT_SPECS,
  MAX_ACCOUNT_TAG_LENGTH,
  MAX_ACCOUNT_TAGS,
  MAX_MOCKUP_POSTS,
  normalizeAccountTags,
  SHOP_TIERS,
} from "@/domain/account";
import { BRAZIL_STATES, OLDEST_BIRTH_DATE, ageOn, isValidDocument } from "@/domain/brazil";
import { COUNTRY_CODE_PATTERN, DEFAULT_COUNTRY } from "@/domain/country";
import { BACKUP_CODE_SLOTS, MAX_BACKUP_CODE_LENGTH } from "@/domain/delivery-login";
import { EXPENSE_CATEGORIES, EXPENSE_PAYMENT_METHODS, REVENUE_CATEGORIES, toLocalIsoDate } from "@/domain/finance";
import { LEAD_SOURCES, LEAD_STAGES } from "@/domain/lead";
import { MAX_TEMPLATE_LENGTH } from "@/domain/message-template";
import { AI_LIMITS } from "@/domain/whatsapp";
import { INTERNATIONAL_WHATSAPP_PATTERN, isInternationalWhatsapp, normalizeWhatsapp } from "@/domain/whatsapp-number";
import { MAX_DELIVERY_MESSAGE_NAME } from "@/domain/delivery-message";
import {
  COUPON_CODE_PATTERN,
  COUPON_KINDS,
  MAX_COUPON_FIXED_CENTS,
  MAX_COUPON_PERCENT,
  MIN_COUPON_FIXED_CENTS,
  normalizeCouponCode,
} from "@/domain/coupon";
import { CONTROLLER_FIELDS, LEGAL_DOCUMENT_SLUGS } from "@/domain/legal/legal-document";
import { LEGAL_LIMITS } from "@/domain/legal/legal-editing";
import { OLD_ACCOUNT_FATES } from "@/domain/outside-sale";
import { MAX_PARTNER_TAGS } from "@/domain/partner";
import { formatBRL, type Cents } from "@/domain/money";
import { BAN_RESOLUTIONS, MAX_REFUND_NOTE_LENGTH, MIN_CREDIT_CENTS, REFUND_METHODS } from "@/domain/order";
import { PAYMENT_PLANS } from "@/domain/payment";
import { PLATFORMS } from "@/domain/platform";
import { PIX_PROVIDERS } from "@/domain/store-settings";
import { REFERRED_BY_MAX_LENGTH } from "@/domain/referral";
import { DATA_REQUEST_KINDS } from "@/domain/privacy";
import {
  SUPPORT_AREAS,
  SUPPORT_KINDS,
  SUPPORT_LABEL_COLORS,
  SUPPORT_LABEL_NAME_MAX,
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
} from "@/domain/support-ticket";
import { CATALOG_CARD_NAME_MAX, CATALOG_CARD_TEXT_MAX, CATALOG_CARDS, FAQ_TOPICS, isPageButtonUrl, MAX_ABOUT_HIGHLIGHTS, MAX_ABOUT_PHOTOS, MAX_PAGE_BUTTONS, MAX_PARTNER_STEPS, MAX_PROOF_POINTS, PAGE_BUTTON_ACTIONS, PROOF_ICONS, type CatalogCard } from "@/domain/site-content";
import { isSiteVideoUrl, NO_SITE_VIDEO } from "@/domain/site-video";
import { HEX_COLOR_PATTERN, MAX_TAG_KEY_LENGTH, TAG_KEY_PATTERN } from "@/domain/tag-color";
import { TAG_MESSAGE_MAX } from "@/domain/tag-message";
import { STOCK_ALERT_CATEGORIES } from "@/domain/stock-alert";
import { FEEDBACK_KINDS, FEEDBACK_MESSAGE_MAX, FEEDBACK_MESSAGE_MIN } from "@/domain/site-feedback";
import { TESTIMONIAL_KINDS } from "@/domain/testimonial";
import { STOCK_CATEGORIES } from "@/domain/stock";
import { MAX_PRICING_MIN_FOLLOWERS, MAX_PRICING_PRICE, MIN_PRICING_PRICE } from "@/domain/account-pricing";
import { STICKER_IDS } from "@/domain/sticker";

const onlyDigits = (value: string) => value.replace(/\D/g, "");

// ---------------------------------------------------------------------------
// Ficha do cliente (checkout e cadastro manual usam as mesmas regras)
// ---------------------------------------------------------------------------

export const personName = z.string().trim().min(2, "Informe o nome.").max(80, "Use no máximo 80 caracteres.");

export const optionalWhatsapp = z
  .string()
  .nullable()
  .transform((value) => onlyDigits(value ?? ""))
  .refine((digits) => digits === "" || (digits.length >= 10 && digits.length <= 13), {
    message: "Número de WhatsApp inválido.",
  })
  .transform((digits) => digits || null);

const optionalInstagram = z
  .string()
  .nullable()
  .transform((value) => value?.trim() ?? "")
  .transform((value) => (value && !value.startsWith("@") ? `@${value}` : value))
  .refine((value) => value === "" || /^@[A-Za-z0-9._]{1,30}$/.test(value), {
    message: "Use só letras, números, ponto e sublinhado.",
  })
  .transform((value) => value || null);

/** Campo de escolha opcional: "" (nada selecionado) vira nulo. */
const optionalChoice = <const T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.enum(values), z.literal(""), z.null()])
    .transform((value): T[number] | null => (value ? value : null));


const requiredEmail = z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido."));

const requiredWhatsapp = z
  .string()
  .transform(onlyDigits)
  .refine((digits) => digits.length >= 10 && digits.length <= 13, { message: "Informe o WhatsApp com DDD." });

/** WhatsApp do checkout: do Brasil com DDD ou, de quem mora fora, com "+" e o código do país. */
const checkoutWhatsapp = z
  .string()
  .transform(normalizeWhatsapp)
  .superRefine((phone, ctx) => {
    if (isInternationalWhatsapp(phone)) {
      if (!INTERNATIONAL_WHATSAPP_PATTERN.test(phone)) {
        ctx.addIssue({ code: "custom", message: "Informe o número completo com o código do país. Ex.: +351 912 345 678." });
      }
    } else if (phone.length < 10 || phone.length > 13) {
      ctx.addIssue({ code: "custom", message: "Informe o WhatsApp com DDD." });
    }
  });

/** Lista de espera de conta nova (site). */
export const stockAlertSchema = z.object({
  name: personName,
  whatsapp: requiredWhatsapp,
  categories: z
    .array(z.enum(STOCK_ALERT_CATEGORIES))
    .min(1, "Escolha pelo menos um tipo de conta.")
    .transform((categories) => [...new Set(categories)]),
});

export type StockAlertInput = z.input<typeof stockAlertSchema>;

const optionalPersonName = z
  .string()
  .nullable()
  .transform((value) => value?.trim() ?? "")
  .refine((value) => value === "" || (value.length >= 2 && value.length <= 80), { message: "Use de 2 a 80 caracteres, ou deixe em branco." })
  .transform((value) => value || null);

/** Ouvidoria do site: só o assunto e a mensagem são obrigatórios. */
export const siteFeedbackSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS, { message: "Escolha o assunto." }),
  message: z
    .string()
    .trim()
    .min(FEEDBACK_MESSAGE_MIN, `Escreva um pouco mais (pelo menos ${FEEDBACK_MESSAGE_MIN} caracteres).`)
    .max(FEEDBACK_MESSAGE_MAX, `Use no máximo ${FEEDBACK_MESSAGE_MAX} caracteres.`),
  name: optionalPersonName,
  whatsapp: optionalWhatsapp,
});

export type SiteFeedbackInput = z.input<typeof siteFeedbackSchema>;

/** CPF ou CNPJ com dígito verificador conferido; pontuação é ignorada. */
const requiredDocument = z
  .string()
  .transform(onlyDigits)
  .superRefine((digits, ctx) => {
    if (!digits) ctx.addIssue({ code: "custom", message: "Informe o CPF ou CNPJ." });
    else if (!isValidDocument(digits)) ctx.addIssue({ code: "custom", message: "CPF ou CNPJ inválido. Confira os números." });
  });

/** Data de nascimento real (de 1900 até hoje); com `minAge`, também confere a idade mínima. */
const birthDateField = (minAge = 0) =>
  z.string().superRefine((value, ctx) => {
    const today = toLocalIsoDate(new Date());
    if (!value) ctx.addIssue({ code: "custom", message: "Informe a data de nascimento." });
    else if (!z.iso.date().safeParse(value).success || value < OLDEST_BIRTH_DATE || value > today) {
      ctx.addIssue({ code: "custom", message: "Data de nascimento inválida." });
    } else if (ageOn(value, today) < minAge) {
      ctx.addIssue({ code: "custom", message: `A compra é só para maiores de ${minAge} anos.` });
    }
  });

const cityField = z.string().trim().min(2, "Informe a cidade.").max(60, "Use no máximo 60 caracteres.");

const stateField = z.enum(BRAZIL_STATES, { message: "Escolha o estado." });

const referredByField = z
  .string()
  .nullable()
  .transform((value) => value?.trim().replace(/\s+/g, " ") ?? "")
  .refine((value) => value.length <= REFERRED_BY_MAX_LENGTH, { message: `Use no máximo ${REFERRED_BY_MAX_LENGTH} caracteres.` })
  .transform((value) => value || null);

/** Indicação sem o nome de quem indicou não serve para o parceiro: o campo passa a ser obrigatório. */
const referralNamed = (data: { source: string | null; referredBy: string | null }) =>
  data.source !== "referral" || (data.referredBy !== null && data.referredBy.length >= 2);
const REFERRAL_UNNAMED = { path: ["referredBy"], message: "Informe o nome de quem indicou." };

/** Quem indicou só vale para indicação; em qualquer outra origem é descartado. */
export const referredByFor = (data: { source: string | null; referredBy: string | null }) =>
  data.source === "referral" ? data.referredBy : null;


/** Código do cupom como o cliente digitou: vira maiúsculas e precisa seguir o padrão do banco. */
export const couponCodeField = z
  .string()
  .transform(normalizeCouponCode)
  .pipe(z.string().regex(COUPON_CODE_PATTERN, "Use de 3 a 30 letras, números, - ou _, sem espaços."));

/**
 * Checkout numa tela só, com o mínimo: nome, WhatsApp (entrega e suporte), CPF/CNPJ (garantia e fraude)
 * e como conheceu a loja. A maioridade é declarada junto com o aceite dos Termos.
 */
export const checkoutSchema = z
  .object({
    name: z.string().trim().min(3, "Informe seu nome completo.").max(120, "Nome muito longo."),
    whatsapp: checkoutWhatsapp,
    document: requiredDocument,
    source: z.enum(LEAD_SOURCES, { message: "Conte como você conheceu a Jota Digitais." }),
    referredBy: referredByField,
    paymentMethod: z.enum(PAYMENT_PLANS, { message: "Escolha a forma de pagamento." }),
    /** Só no pagamento dividido. O limite contra o total é conferido no caso de uso, que conhece o preço. */
    firstPartCents: z.number({ message: "Informe quanto vai no primeiro cartão." }).int().positive().nullable(),
    /** Cupom já aplicado na prévia. O desconto em si é calculado de novo no banco. */
    couponCode: couponCodeField.nullable().default(null),
    /** Guardar o saldo de cashback para a próxima compra em vez de abater neste pedido. */
    keepLoyalty: z.boolean().default(false),
    acceptedTerms: z.literal(true, {
      message: "Para continuar, aceite os Termos de Uso e a Política de Privacidade e confirme que tem 18 anos ou mais.",
    }),
  })
  .refine(referralNamed, REFERRAL_UNNAMED);

/**
 * "Deixar meus dados prontos" antes da remessa: os mesmos dados do checkout, sem conta, pagamento nem aceite (que
 * ficam para a hora da compra). Só confere o que vai ser guardado no aparelho.
 */
export const readyCheckoutSchema = z
  .object({
    name: z.string().trim().min(3, "Informe seu nome completo.").max(120, "Nome muito longo."),
    whatsapp: checkoutWhatsapp,
    document: requiredDocument,
    source: z.enum(LEAD_SOURCES).nullable(),
    referredBy: referredByField,
  })
  .refine(referralNamed, REFERRAL_UNNAMED);

export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutData = z.output<typeof checkoutSchema>;

// ---------------------------------------------------------------------------
// Contas (mesmas regras do banco: ver constraints em supabase/migrations)
// ---------------------------------------------------------------------------

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HANDLE_PATTERN = /^@[A-Za-z0-9._-]{1,60}$/;

const count = z
  .number({ message: "Informe um número." })
  .int("Use um número inteiro.")
  .min(0, "Não pode ser negativo.")
  .max(2_000_000_000, "Número alto demais.");

/** URL da imagem enviada. No modo demonstração ela é um data URL, que passa de longe do limite do banco. */
const fitsImageLimit = (value: string) => value.startsWith("data:image/") || value.length <= 500;
const IMAGE_TOO_LONG = "Endereço de imagem longo demais.";

const imageUrl = z.string().min(1, "Envie o print.").refine(fitsImageLimit, IMAGE_TOO_LONG);

const optionalImageUrl = z
  .string()
  .nullable()
  .default(null)
  .transform((value) => value || null)
  .refine((value) => value === null || fitsImageLimit(value), IMAGE_TOO_LONG);

/** Mockup salvo antes de existir um campo fica com o padrão daquele campo. */
export const accountMockupSchema = z
  .object({
    bio: z.string().trim().max(150, "Use no máximo 150 caracteres.").nullable().default(null).transform((value) => value || null),
    coverUrl: optionalImageUrl,
    posts: z.array(imageUrl).max(MAX_MOCKUP_POSTS, `Use no máximo ${MAX_MOCKUP_POSTS} fotos.`).default([]),
  })
  .default(EMPTY_MOCKUP);

/** Ficha técnica escrita na conta; nula = automática. */
export const accountSpecsSchema = z
  .array(
    z.object({
      label: z.string().trim().min(1, "Escreva o nome da linha.").max(40, "Use no máximo 40 caracteres."),
      value: z.string().trim().min(1, "Escreva o valor da linha.").max(120, "Use no máximo 120 caracteres."),
    }),
  )
  .min(1, "Deixe pelo menos uma linha ou volte à ficha automática.")
  .max(MAX_ACCOUNT_SPECS, `Use no máximo ${MAX_ACCOUNT_SPECS} linhas.`)
  .nullable()
  .default(null);

/** Etiquetas da conta; contas de antes delas vêm sem e valem como nenhuma. */
export const accountTagsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "Escreva a etiqueta.")
      .max(MAX_ACCOUNT_TAG_LENGTH, `Cada etiqueta pode ter até ${MAX_ACCOUNT_TAG_LENGTH} caracteres.`),
  )
  .max(MAX_ACCOUNT_TAGS, `Use no máximo ${MAX_ACCOUNT_TAGS} etiquetas.`)
  .default([])
  .transform(normalizeAccountTags);

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .nullable()
    .transform((value) => (value ? value : null));

// Contas salvas antes da monetização no TikTok e no Instagram chegam sem o campo: valem como não monetizadas.
// O Shop marcado na ficha entrou depois: conta sem o campo segue a regra dos seguidores (ver shopTierOf).
export const tiktokStatsSchema = z.object({
  likes: count,
  following: count,
  monetized: z.boolean().default(false),
  shop: z.enum(SHOP_TIERS).optional(),
});
export const instagramStatsSchema = z.object({
  posts: count,
  following: count,
  professional: z.boolean(),
  monetized: z.boolean().default(false),
  shop: z.boolean().optional(),
});
export const youtubeStatsSchema = z.object({
  views: count,
  videos: count,
  watchHours: count,
  monetized: z.boolean(),
});
export const facebookStatsSchema = z.object({
  kind: z.enum(["page", "profile"]),
  likes: count,
  monetized: z.boolean(),
});

export const platformStatsSchema = z.discriminatedUnion("platform", [
  z.object({ platform: z.literal("tiktok"), stats: tiktokStatsSchema }),
  z.object({ platform: z.literal("instagram"), stats: instagramStatsSchema }),
  z.object({ platform: z.literal("youtube"), stats: youtubeStatsSchema }),
  z.object({ platform: z.literal("facebook"), stats: facebookStatsSchema }),
]);

export const accountBaseSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1, "Informe o endereço da página.")
    .max(80, "Endereço longo demais.")
    .regex(SLUG_PATTERN, "Use só letras minúsculas, números e hífen."),
  displayName: z.string().trim().min(2, "Informe o nome do perfil.").max(80, "Nome longo demais."),
  handle: z
    .string()
    .trim()
    .min(1, "Informe o @ da conta.")
    .transform((value) => (value.startsWith("@") ? value : `@${value}`))
    .pipe(z.string().regex(HANDLE_PATTERN, "Use só letras, números, ponto, hífen e sublinhado.")),
  niche: optionalText(40),
  // Contas de antes do país (e o banco antes da migration) chegam sem: valem como Brasil.
  country: z.string().regex(COUNTRY_CODE_PATTERN, "Escolha o país da conta.").default(DEFAULT_COUNTRY),
  followers: count,
  price: z
    .number({ message: "Informe o preço." })
    .int()
    .min(100, "O preço mínimo é R$ 1,00.")
    .max(100_000_000, "Preço alto demais."),
  // Contas de antes da oferta (e o banco antes da migration) chegam sem: valem como sem oferta.
  compareAtPrice: z.number().int().max(100_000_000, "Preço alto demais.").nullable().default(null),
  status: z.enum(ACCOUNT_STATUSES),
  description: optionalText(2000),
  avatarUrl: optionalImageUrl,
  images: z.array(imageUrl).max(8, "Use no máximo 8 imagens."),
  listedAt: z.iso.date("Data inválida."),
  partnerId: z.string().min(1).nullable().default(null),
  profileUrl: z
    .string()
    .trim()
    .max(300, "Link longo demais.")
    .nullable()
    .default(null)
    .transform((value) => value || null)
    .refine((value) => value === null || /^https:\/\/[^\s]+$/.test(value), "Use o link completo, começando com https://."),
  statsSyncedAt: z.iso.datetime({ offset: true }).nullable().default(null),
  mockup: accountMockupSchema,
  specs: accountSpecsSchema,
  tags: accountTagsSchema,
  // Contas de antes do aparelho (e o banco antes da migration) chegam sem: valem como não informado.
  device: z.enum(ACCOUNT_DEVICES).nullable().default(null),
});

/** Aparelho padrão das contas (WhatsApp > Mensagens). Nulo: sem padrão. */
export const accountDeviceSchema = z.enum(ACCOUNT_DEVICES).nullable();

/** Mesma regra da checagem `accounts_compare_at_price` no banco: o valor riscado é maior que o preço. */
export const accountDataSchema = z
  .intersection(accountBaseSchema, platformStatsSchema)
  .refine((account) => account.compareAtPrice === null || account.compareAtPrice > account.price, {
    path: ["compareAtPrice"],
    message: "O valor com desconto precisa ser menor que o valor da conta.",
  });

/** Nome do país criado na ficha da conta. */
export const countryNameField = z
  .string()
  .trim()
  .min(2, "Escreva o nome do país.")
  .max(40, "Nome longo demais.")
  .refine((name) => /\p{L}/u.test(name), "Escreva o nome do país.");

// ---------------------------------------------------------------------------
// Depoimentos
// ---------------------------------------------------------------------------

export const testimonialDataSchema = z.object({
  kind: z.enum(TESTIMONIAL_KINDS),
  title: z.string().trim().min(2, "Informe o título.").max(60, "Use no máximo 60 caracteres."),
  subtitle: z.string().trim().min(2, "Informe o complemento.").max(60, "Use no máximo 60 caracteres."),
  imageUrl,
  imageAlt: z
    .string()
    .trim()
    .min(10, "Descreva o print com pelo menos 10 caracteres.")
    .max(300, "Use no máximo 300 caracteres."),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  published: z.boolean(),
});

// ---------------------------------------------------------------------------
// CRM (mesmas regras da tabela leads)
// ---------------------------------------------------------------------------


/** Cliente cadastrado à mão: mesma ficha completa do checkout, mais origem e anotações. */
export const customerRecordSchema = z
  .object({
    name: personName,
    document: requiredDocument,
    birthDate: birthDateField(),
    email: requiredEmail,
    whatsapp: requiredWhatsapp,
    instagram: optionalInstagram,
    city: cityField,
    state: stateField,
    source: z.enum(LEAD_SOURCES, { message: "Escolha como o cliente chegou." }),
    referredBy: referredByField,
    interest: optionalChoice(PLATFORMS),
    notes: optionalText(2000),
  })
  .refine(referralNamed, REFERRAL_UNNAMED)
  .transform((data) => ({ ...data, referredBy: referredByFor(data) }));

export const leadDataSchema = z.object({
  name: personName,
  whatsapp: optionalWhatsapp,
  instagram: optionalInstagram,
  source: z.enum(LEAD_SOURCES),
  interest: z.enum(PLATFORMS).nullable(),
  stage: z.enum(LEAD_STAGES),
  budget: z
    .number({ message: "Valor inválido. Ex.: 400 ou 1.250,00." })
    .int()
    .min(0, "Não pode ser negativo.")
    .max(100_000_000, "Valor alto demais.")
    .nullable(),
  nextFollowUp: z.iso.date("Data inválida.").nullable(),
  notes: optionalText(2000),
});

// ---------------------------------------------------------------------------
// Parceiros (mesmas regras da tabela partners)
// ---------------------------------------------------------------------------

export const partnerDataSchema = z.object({
  name: personName,
  whatsapp: optionalWhatsapp,
  instagram: optionalInstagram,
  tags: z
    .array(z.string().trim().min(2, "Cada apelido precisa de pelo menos 2 letras.").max(30, "Apelido longo demais."))
    .max(MAX_PARTNER_TAGS, `Use no máximo ${MAX_PARTNER_TAGS} apelidos.`)
    .default([]),
  pixKey: optionalText(140),
  commissionPercent: z
    .number({ message: "Informe a porcentagem. Ex.: 30." })
    .min(0, "Não pode ser negativa.")
    .max(100, "Use no máximo 100%.")
    .multipleOf(0.01, "Use no máximo duas casas decimais."),
  notes: optionalText(2000),
  active: z.boolean(),
});

// ---------------------------------------------------------------------------
// E-mails das contas (mesmas regras da tabela email_accounts)
// ---------------------------------------------------------------------------

const optionalEmail = z
  .string()
  .nullable()
  .transform((value) => value?.trim().toLowerCase() ?? "")
  .pipe(z.union([z.literal(""), z.email("Informe um e-mail válido.").max(254, "E-mail longo demais.")]))
  .transform((value) => value || null);

export const emailAccountDataSchema = z.object({
  email: requiredEmail.pipe(z.string().max(254, "E-mail longo demais.")),
  // A senha vai como foi digitada: espaço no começo ou no fim pode fazer parte dela.
  password: z
    .string()
    .max(200, "Use no máximo 200 caracteres.")
    .nullable()
    .transform((value) => (value ? value : null)),
  usedFor: optionalText(120),
  device: optionalText(40),
  recoveryEmail: optionalEmail,
  recoveryPhone: optionalWhatsapp,
  accountId: z
    .string()
    .nullable()
    .transform((value) => value || null),
  notes: optionalText(2000),
});

/** Login da conta preenchido na ficha dela. E-mail vazio quer dizer que ainda não foi anotado. */
export const accountAccessSchema = z.object({
  email: optionalEmail,
  password: emailAccountDataSchema.shape.password,
  device: emailAccountDataSchema.shape.device,
});

export type AccountAccessInput = z.infer<typeof accountAccessSchema>;

/** Login do perfil na ficha da conta. Usuário e senha vazios querem dizer que ainda não foram anotados. */
export const profileLoginSchema = z.object({
  username: z
    .string()
    .trim()
    .max(100, "Use no máximo 100 caracteres.")
    .transform((value) => value || null),
  password: emailAccountDataSchema.shape.password,
  backupCodes: z
    .array(z.string().trim().max(MAX_BACKUP_CODE_LENGTH, `Use no máximo ${MAX_BACKUP_CODE_LENGTH} caracteres.`))
    .max(BACKUP_CODE_SLOTS)
    .transform((codes) => codes.filter(Boolean)),
  referenceEmail: optionalEmail,
});

// ---------------------------------------------------------------------------
// Cupons (mesmas regras da tabela coupons)
// ---------------------------------------------------------------------------

const optionalIsoDate = z
  .string()
  .nullable()
  .refine((value) => value === null || !Number.isNaN(Date.parse(value)), "Data inválida.");

/** `allowReferralOnly`: cupom de afiliado, que aceita 0% (sem desconto, só para a venda contar para ele). */
export const couponDataSchemaFor = (allowReferralOnly: boolean) =>
  z
    .object({
      code: couponCodeField,
      kind: z.enum(COUPON_KINDS, { message: "Escolha o tipo do desconto." }),
      value: z.number({ message: "Informe o desconto." }).int("Informe o desconto."),
      active: z.boolean(),
      startsAt: optionalIsoDate,
      endsAt: optionalIsoDate,
      maxUses: z
        .number({ message: "Informe um número." })
        .int("Use um número inteiro.")
        .min(1, "Use pelo menos 1.")
        .max(100_000, "Use no máximo 100.000.")
        .nullable(),
      notes: optionalText(500),
    })
    .refine((data) => data.kind !== "percent" || (data.value >= (allowReferralOnly ? 0 : 1) && data.value <= MAX_COUPON_PERCENT), {
      path: ["value"],
      message: allowReferralOnly ? `Use de 0% (sem desconto) a ${MAX_COUPON_PERCENT}%.` : `Use de 1% a ${MAX_COUPON_PERCENT}%.`,
    })
    .refine((data) => data.kind !== "fixed" || (data.value >= MIN_COUPON_FIXED_CENTS && data.value <= MAX_COUPON_FIXED_CENTS), {
      path: ["value"],
      message: "Use de R$ 1,00 a R$ 100.000,00.",
    })
    .refine((data) => !data.startsAt || !data.endsAt || Date.parse(data.endsAt) > Date.parse(data.startsAt), {
      path: ["endsAt"],
      message: "O fim precisa ser depois do início.",
    });

export const couponDataSchema = couponDataSchemaFor(false);

// ---------------------------------------------------------------------------
// Usuários do sistema
// ---------------------------------------------------------------------------

/** Mesma regra da Edge Function admin-users e do Supabase (Authentication > Sign In / Providers > Email). */
export const PASSWORD_RULE_HINT = "Use pelo menos 10 caracteres, com letras e números.";

export const newPassword = z
  .string()
  .min(10, "Use pelo menos 10 caracteres.")
  .max(72, "Use no máximo 72 caracteres.")
  .regex(/[A-Za-z]/, "Use pelo menos uma letra.")
  .regex(/\d/, "Use pelo menos um número.");

/** Admin tem tudo; ajudante precisa de pelo menos uma área liberada para ter o que fazer no sistema. */
export const adminUserAccessSchema = z
  .object({
    role: z.enum(["admin", "helper"]),
    permissions: z.array(z.enum(STAFF_PERMISSIONS)),
  })
  .refine((access) => access.role === "admin" || access.permissions.length > 0, {
    path: ["permissions"],
    message: "Libere pelo menos uma área para o ajudante.",
  })
  .transform((access) => ({ role: access.role, permissions: access.role === "helper" ? normalizePermissions(access.permissions) : [] }));

export const newAdminUserSchema = z
  .object({
    name: personName,
    email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
    password: newPassword,
  })
  .and(adminUserAccessSchema);

/** TI: cadastro de um usuário editado pela desenvolvedora. */
export const accessProfileSchema = z.object({
  name: personName,
  email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
  whatsapp: optionalWhatsapp,
});

export const accessPasswordSchema = z.object({ password: newPassword });

// ---------------------------------------------------------------------------
// Automação: modelos de mensagem
// ---------------------------------------------------------------------------

const templateBody = z
  .string()
  .trim()
  .min(1, "Escreva a mensagem.")
  .max(MAX_TEMPLATE_LENGTH, `Use no máximo ${MAX_TEMPLATE_LENGTH} caracteres.`);

export const deliveryMessageSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Dê um nome para achar a mensagem depois.")
    .max(MAX_DELIVERY_MESSAGE_NAME, `Use no máximo ${MAX_DELIVERY_MESSAGE_NAME} caracteres.`),
  body: templateBody,
  accountKind: z.enum(DESCRIPTION_KINDS).nullable().default(null),
});

export const messageTemplatesSchema = z.object({
  order_received: templateBody,
  payment_confirmed: templateBody,
  order_delivered: templateBody,
  crm_follow_up: templateBody,
  customer_hello: templateBody,
  account_offer: templateBody,
  community_post: templateBody,
  device_line: templateBody,
  backup_codes_line: templateBody,
  reference_email_line: templateBody,
  instagram_warranty_line: templateBody,
  loyalty_credit: templateBody,
});

// ---------------------------------------------------------------------------
// Atendimento com IA do WhatsApp (mesmas regras de whatsapp_settings e whatsapp_faq)
// ---------------------------------------------------------------------------

const requiredText = (max: number, empty: string) =>
  z.string().trim().min(1, empty).max(max, `Use no máximo ${max} caracteres.`);

const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use o formato 09:00.");

export const whatsAppAiSettingsSchema = z
  .object({
    enabled: z.boolean(),
    greeting: requiredText(AI_LIMITS.greeting, "Escreva a mensagem de boas-vindas."),
    tone: requiredText(AI_LIMITS.tone, "Descreva o tom de voz da IA."),
    instructions: z.string().trim().max(AI_LIMITS.instructions, `Use no máximo ${AI_LIMITS.instructions} caracteres.`),
    schedule: z.enum(["always", "off_hours"]),
    businessStart: clockTime,
    businessEnd: clockTime,
    businessDays: z.array(z.number().int().min(0).max(6)).min(1, "Marque pelo menos um dia."),
    ignoredNumbers: z.array(z.string().regex(/^\d{10,15}$/, "Número com DDD e DDI, só dígitos. Ex.: 5527999998888.")).max(200),
  })
  .refine((value) => value.businessStart < value.businessEnd, {
    message: "O fim do horário precisa ser depois do início.",
    path: ["businessEnd"],
  });

export const whatsAppFaqSchema = z
  .array(
    z.object({
      id: z.string().optional(),
      question: requiredText(AI_LIMITS.question, "Escreva a pergunta.").refine((value) => value.length >= 3, "Pergunta curta demais."),
      answer: requiredText(AI_LIMITS.answer, "Escreva a resposta."),
    }),
  )
  .max(AI_LIMITS.faq, `No máximo ${AI_LIMITS.faq} perguntas.`);

/** Fluxo salvo: nome, limites da Meta nos textos e opções, e um início só. Ligado exige o fluxo completo. */
export const whatsAppFlowSchema = z
  .object({
    name: requiredText(FLOW_NAME_MAX, "Dê um nome ao fluxo."),
    enabled: z.boolean(),
    graph: z.object({
      nodes: z.array(z.custom<FlowNode>()).max(FLOW_LIMITS.nodes, `No máximo ${FLOW_LIMITS.nodes} blocos.`),
      edges: z.array(z.custom<FlowEdge>()),
    }),
  })
  .superRefine((flow, ctx) => {
    for (const node of flow.graph.nodes) {
      if ((node.type === "message" || node.type === "question") && node.data.text.length > FLOW_LIMITS.text)
        ctx.addIssue({ code: "custom", path: ["graph"], message: `Texto com mais de ${FLOW_LIMITS.text} caracteres.` });
      if (node.type === "question") {
        if (node.data.options.length > FLOW_LIMITS.options)
          ctx.addIssue({ code: "custom", path: ["graph"], message: `Uma pergunta tem mais de ${FLOW_LIMITS.options} opções.` });
        if (node.data.options.some((option) => option.label.length > FLOW_LIMITS.optionLabel))
          ctx.addIssue({ code: "custom", path: ["graph"], message: `Opção com mais de ${FLOW_LIMITS.optionLabel} caracteres (limite do WhatsApp).` });
      }
      if (node.type === "handoff" && node.data.note.length > FLOW_LIMITS.note)
        ctx.addIssue({ code: "custom", path: ["graph"], message: `Recado com mais de ${FLOW_LIMITS.note} caracteres.` });
      if (node.type === "customer" && node.data.text.length > FLOW_LIMITS.customer)
        ctx.addIssue({ code: "custom", path: ["graph"], message: `Mensagem do cliente com mais de ${FLOW_LIMITS.customer} caracteres.` });
    }
    if (flow.enabled) for (const problem of flowProblems(flow.graph)) ctx.addIssue({ code: "custom", path: ["graph"], message: problem });
  });

// ---------------------------------------------------------------------------
// Financeiro (mesmas regras da tabela expenses)
// ---------------------------------------------------------------------------

const moneyAmount = z
  .number({ message: "Informe o valor. Ex.: 150 ou 1.250,00." })
  .int()
  .min(1, "O valor precisa ser maior que zero.")
  .max(100_000_000, "Valor alto demais.");

/** Seleção opcional de um cadastro (conta, cliente): "" vira nulo. */
const optionalId = z
  .string()
  .nullable()
  .transform((value) => value || null);

export const expenseDataSchema = z.object({
  description: z.string().trim().min(2, "Descreva a despesa.").max(120, "Use no máximo 120 caracteres."),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: moneyAmount,
  date: z.iso.date("Data inválida."),
  supplier: optionalText(80),
  paymentMethod: optionalChoice(EXPENSE_PAYMENT_METHODS),
  accountId: optionalId,
  notes: optionalText(1000),
});

/** "Reembolsar" no pedido. O teto vem do pedido (`maxRefundOf`), como na função `refund_order` do banco. */
export const orderRefundSchema = (maxAmount: Cents) =>
  z
    .object({
      method: z.enum(REFUND_METHODS),
      amount: moneyAmount.max(maxAmount, `O reembolso vai até ${formatBRL(maxAmount)}, o que foi cobrado neste pedido.`),
      restock: z.boolean(),
      note: optionalText(MAX_REFUND_NOTE_LENGTH),
    })
    .refine((refund) => refund.method !== "credit" || refund.amount >= MIN_CREDIT_CENTS, {
      path: ["amount"],
      message: `O saldo precisa ser de pelo menos ${formatBRL(MIN_CREDIT_CENTS)}.`,
    });

/** "Conta banida" no pedido. Dinheiro e saldo pedem o valor (teto do pedido); outra conta pede a conta do estoque. */
export const orderBanSchema = (maxAmount: Cents) =>
  z
    .object({
      resolution: z.enum(BAN_RESOLUTIONS),
      amount: z.number().int().nullable(),
      newAccountId: z.string().nullable(),
      note: optionalText(MAX_REFUND_NOTE_LENGTH),
    })
    .superRefine((ban, ctx) => {
      if (ban.resolution === "replacement") {
        if (!ban.newAccountId) ctx.addIssue({ code: "custom", path: ["newAccountId"], message: "Escolha a conta que o cliente vai receber." });
        return;
      }
      const amount = moneyAmount
        .max(maxAmount, `O valor vai até ${formatBRL(maxAmount)}, o que foi cobrado neste pedido.`)
        .min(ban.resolution === "credit" ? MIN_CREDIT_CENTS : 1, `O saldo precisa ser de pelo menos ${formatBRL(MIN_CREDIT_CENTS)}.`)
        .safeParse(ban.amount);
      if (!amount.success) ctx.addIssue({ code: "custom", path: ["amount"], message: amount.error.issues[0]?.message ?? "Valor inválido." });
    })
    .transform((ban) => ({
      resolution: ban.resolution,
      amount: ban.resolution === "replacement" ? null : ban.amount,
      newAccountId: ban.resolution === "replacement" ? ban.newAccountId : null,
      note: ban.note,
    }));

/** Mesmas regras da tabela revenues. */
export const revenueDataSchema = z.object({
  description: z.string().trim().min(2, "Descreva a receita.").max(120, "Use no máximo 120 caracteres."),
  category: z.enum(REVENUE_CATEGORIES),
  amount: moneyAmount,
  date: z.iso.date("Data inválida."),
  paymentMethod: optionalChoice(EXPENSE_PAYMENT_METHODS),
  customerId: optionalId,
  accountId: optionalId,
  notes: optionalText(1000),
});

/** Venda por fora do site, lançada na lista de contas. */
export const outsideSaleSchema = z.object({
  accountId: z.string().min(1),
  customerName: personName,
  customerWhatsapp: requiredWhatsapp,
  amount: moneyAmount,
  paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS),
});

export const accountSwapSchema = z
  .object({
    oldAccountId: z.string().min(1, "Escolha a conta que o cliente vai devolver."),
    newAccountId: z.string().min(1),
    fate: z.enum(OLD_ACCOUNT_FATES),
    note: optionalText(MAX_REFUND_NOTE_LENGTH),
  })
  .refine((swap) => swap.oldAccountId !== swap.newAccountId, { path: ["oldAccountId"], message: "Escolha uma conta diferente." })
  .transform((swap) => ({ ...swap, note: swap.fate === "banned" ? swap.note : null }));

// ---------------------------------------------------------------------------
// Login do painel
// ---------------------------------------------------------------------------

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
  password: z.string().min(6, "A senha tem pelo menos 6 caracteres."),
});

/** Código de 6 números do app autenticador. Espaço no meio (como alguns apps mostram) é ignorado. */
export const mfaCodeSchema = z.object({
  code: z
    .string()
    .transform((value) => value.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, "Digite os 6 números do app autenticador.")),
});

export type MfaCodeInput = z.input<typeof mfaCodeSchema>;

export const passwordResetSchema = signInSchema.pick({ email: true });

export type PasswordResetInput = z.input<typeof passwordResetSchema>;

export const changePasswordSchema = z
  .object({
    /** Vazia só quando a pessoa entrou pelo link de redefinição. */
    currentPassword: z.string().default(""),
    password: newPassword,
    confirmation: z.string(),
  })
  .refine((data) => data.password === data.confirmation, {
    path: ["confirmation"],
    message: "As senhas não conferem.",
  })
  .refine((data) => data.password !== data.currentPassword, {
    path: ["password"],
    message: "A nova senha precisa ser diferente da atual.",
  });

export type ChangePasswordInput = z.input<typeof changePasswordSchema>;

export const profileSchema = z.object({
  name: personName,
  email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
});

export type ProfileInput = z.input<typeof profileSchema>;

// ---------------------------------------------------------------------------
// Configurações da loja (mesmas regras da tabela store_settings)
// ---------------------------------------------------------------------------

export const storeSettingsSchema = z.object({
  // Aceita null para que o dado já validado pela tela passe de novo pelo caso de uso.
  whatsappNumber: z
    .string()
    .nullable()
    .transform((value) => onlyDigits(value ?? ""))
    .refine((digits) => digits === "" || (digits.length >= 12 && digits.length <= 13), {
      message: "Use DDI + DDD + número, ex.: 55 11 91234-5678.",
    })
    .transform((digits) => digits || null),
  instagramHandle: z
    .string()
    .trim()
    .min(1, "Informe o @ do Instagram.")
    .transform((value) => (value.startsWith("@") ? value : `@${value}`))
    .pipe(z.string().regex(/^@[A-Za-z0-9._]{1,30}$/, "Use só letras, números, ponto e sublinhado.")),
  guaranteeDays: z
    .number({ message: "Informe um número de dias." })
    .int("Use um número inteiro.")
    .min(1, "A garantia precisa ter pelo menos 1 dia.")
    .max(90, "Use no máximo 90 dias."),
  pixProvider: z.enum(PIX_PROVIDERS).default("c6"),
  pixKey: optionalText(77),
  pixReceiverName: z
    .string()
    .trim()
    .max(25, "O Pix aceita no máximo 25 caracteres no nome.")
    .nullable()
    .transform((value) => value || null),
  pixReceiverCity: z
    .string()
    .trim()
    .max(15, "O Pix aceita no máximo 15 caracteres na cidade.")
    .nullable()
    .transform((value) => value || null),
});

export type StoreSettingsInput = z.input<typeof storeSettingsSchema>;

/** Recursos opcionais do painel (colunas *_enabled de store_settings). */
export const storeFeaturesSchema = z.object({
  supplierPartners: z.boolean(),
  preorders: z.boolean(),
});

/** Mesmo limite da função set_sold_accounts_total no banco. */
export const MAX_SOLD_TOTAL = 10_000_000;

export const soldTotalSchema = z
  .number({ message: "Informe quantas contas já foram vendidas." })
  .int("Use um número inteiro.")
  .min(0, "O total não pode ser negativo.")
  .max(MAX_SOLD_TOTAL, "Número alto demais.");

// ---------------------------------------------------------------------------
// Textos do site (aba Site do painel)
// ---------------------------------------------------------------------------

/** Texto obrigatório do site: sem espaço sobrando nas pontas e com limite para não quebrar o layout. */
const copy = (max: number) =>
  z.string().trim().min(1, "Não deixe em branco.").max(max, `Use no máximo ${max} caracteres.`);

const copyList = (min: number, max: number, itemMax: number) =>
  z
    .array(copy(itemMax))
    .min(min, `Mantenha pelo menos ${min}.`)
    .max(max, `Use no máximo ${max}.`);

const textCard = z.object({ title: copy(60), text: copy(220) });
const platformCard = z.object({ title: copy(60), tiktok: copy(220), other: copy(220) });

/** Botão de WhatsApp precisa da mensagem; botão de link, de um endereço que abra. */
const pageButton = z
  .object({
    label: copy(32),
    action: z.enum(PAGE_BUTTON_ACTIONS),
    message: z.string().trim().max(300, "Use no máximo 300 caracteres."),
    url: z.string().trim().max(300, "Use no máximo 300 caracteres."),
  })
  .superRefine((button, ctx) => {
    if (button.action === "whatsapp" && !button.message) {
      ctx.addIssue({ code: "custom", path: ["message"], message: "Escreva a mensagem que já vai pronta." });
    }
    if (button.action === "link" && !isPageButtonUrl(button.url)) {
      ctx.addIssue({ code: "custom", path: ["url"], message: "Use uma página do site (/catalogo) ou um endereço que comece com https://." });
    }
  });

const siteImage = z.object({
  url: z.string().min(1, "Envie a imagem.").refine(fitsImageLimit, IMAGE_TOO_LONG),
  alt: copy(240),
});

/**
 * Vídeo do celular do topo. Vem só do envio (nada digitado), então valor estragado vira "sem vídeo"
 * em vez de derrubar o texto do site inteiro para o original.
 */
const siteVideo = z
  .object({
    url: z.string().refine((url) => url === "" || isSiteVideoUrl(url)),
    posterUrl: z.string().refine((url) => url === "" || fitsImageLimit(url)),
  })
  .transform((video) => (video.url ? video : NO_SITE_VIDEO))
  .catch(NO_SITE_VIDEO);

const descriptionTemplatesSchema = z.object(
  Object.fromEntries(
    DESCRIPTION_KINDS.map((kind) => [kind, z.string().trim().max(DESCRIPTION_TEMPLATE_MAX, `Use no máximo ${DESCRIPTION_TEMPLATE_MAX} caracteres.`)]),
  ) as Record<DescriptionKind, z.ZodString>,
);
const fixedSpecList = z.array(z.object({ label: copy(40), value: copy(60) })).max(8, "Use no máximo 8 linhas.");
const titleBlock = { eyebrow: copy(40), title: copy(90), description: copy(240) };

/** Frase curta de cada card da vitrine (todas as contas e cada tipo de estoque). */
const catalogCardTexts = z.object(Object.fromEntries(CATALOG_CARDS.map((card) => [card, copy(CATALOG_CARD_TEXT_MAX)])) as Record<CatalogCard, ReturnType<typeof copy>>);
const catalogCardNames = z.object(Object.fromEntries(CATALOG_CARDS.map((card) => [card, copy(CATALOG_CARD_NAME_MAX)])) as Record<CatalogCard, ReturnType<typeof copy>>);

/** Prova salva antes de existir a escolha de ícone era só o texto: vira texto com ícone automático. */
const proofPoint = z.preprocess(
  (value) => (typeof value === "string" ? { text: value, icon: "auto" } : value),
  z.object({ text: copy(40), icon: z.enum(PROOF_ICONS).catch("auto") }),
);

const tagKeyField = z.string().trim().toLowerCase().max(MAX_TAG_KEY_LENGTH).regex(TAG_KEY_PATTERN, "Tag inválida.");

export const tagColorSchema = z.object({
  key: tagKeyField,
  color: z.string().trim().toLowerCase().regex(HEX_COLOR_PATTERN, "Escolha uma cor válida.").nullable(),
});

/** Mensagem em branco vira nula: tira a mensagem da tag. */
export const tagMessageSchema = z.object({
  key: tagKeyField,
  message: z
    .string()
    .trim()
    .max(TAG_MESSAGE_MAX, `Use no máximo ${TAG_MESSAGE_MAX} caracteres.`)
    .nullable()
    .transform((value) => (value ? value : null)),
});

export const siteContentSchema = z.object({
  seo: z.object({ title: copy(70), description: copy(170) }),
  hero: z.object({
    badge: copy(60),
    title: copy(60),
    titleHighlight: z.string().trim().max(40, "Use no máximo 40 caracteres."),
    subtitle: copy(260),
    primaryCta: copy(32),
    secondaryCta: copy(32),
    proofPoints: z.array(proofPoint).min(1, "Deixe pelo menos uma prova.").max(MAX_PROOF_POINTS),
    phoneName: copy(30),
    phoneHandle: copy(30),
    chipTitle: copy(24),
    chipText: copy(32),
    statLabel: copy(40),
    statValue: copy(10),
    phoneVideo: siteVideo,
  }),
  problem: z.object({
    eyebrow: copy(40),
    title: copy(60),
    titleMuted: z.string().trim().max(60, "Use no máximo 60 caracteres."),
    description: copy(240),
    fromScratchTitle: copy(50),
    fromScratch: copyList(1, 6, 90),
    fromScratchImage: siteImage,
    withUsTitle: copy(50),
    withUs: copyList(1, 6, 90),
    withUsImage: siteImage,
  }),
  featured: z.object({ ...titleBlock, allButton: copy(24) }),
  howItWorks: z.object({ eyebrow: copy(40), title: copy(90), steps: z.tuple([textCard, textCard, textCard, textCard]) }),
  results: z.object({ ...titleBlock, disclaimer: copy(400) }),
  praise: z.object({ ...titleBlock, button: copy(32) }),
  guarantee: z.object({ ...titleBlock, items: z.tuple([textCard, textCard, textCard, textCard]) }),
  faq: z.object({
    ...titleBlock,
    items: z
      .array(
        z.object({
          question: copy(120),
          answer: copy(600),
          tiktokOnly: z.boolean(),
          // Perguntas salvas antes do campo existir chegam sem ele.
          topic: z.enum(FAQ_TOPICS).nullable().default(null),
        }),
      )
      .min(1, "Mantenha pelo menos uma pergunta.")
      .max(20, "Use no máximo 20 perguntas."),
  }),
  finalCta: z.object({ titleLine1: copy(50), titleLine2: z.string().trim().max(50, "Use no máximo 50 caracteres."), button: copy(32) }),
  footer: z.object({ tagline: copy(160), slogan: z.string().trim().max(120, "Use no máximo 120 caracteres."), disclaimer: copy(200) }),
  orderPage: z.object({
    titleAwaiting: copy(60),
    titlePaid: copy(60),
    reserved: copy(120),
    paymentStepTitle: copy(60),
    paymentStepText: z.object({ pix: copy(220), card: copy(220), two_cards: copy(220), card_pix: copy(220) }),
    cardBankConfirmation: copy(220),
    steps: z.tuple([textCard, textCard]),
  }),
  catalogPage: z.object({
    ...titleBlock,
    titleHighlight: z.string().trim().max(40, "Use no máximo 40 caracteres."),
    securityTitle: copy(60),
    securityText: copy(200),
    howItWorksButton: copy(50),
    categoriesTitle: copy(60),
    categoriesHint: copy(160),
    cardTexts: catalogCardTexts,
    cardNames: catalogCardNames,
    soldOutBadge: copy(20),
    unavailableBadge: copy(30),
    emptyTitle: copy(80),
    emptyText: copy(240),
    alertButton: copy(60),
    soldOutButton: copy(60),
    soldOutOneButton: copy(60),
    guideTitle: copy(90),
    guideIntro: copy(200),
    guideFull: copy(240),
    guidePilot: copy(240),
    guideMonetized: copy(240),
    guideNone: copy(240),
    guideButton: copy(50),
    guideClose: copy(30),
    closed: z.boolean(),
    hiddenCategories: z.array(z.enum(STOCK_CATEGORIES)),
    categoryOrder: z
      .array(z.enum(STOCK_CATEGORIES))
      .max(STOCK_CATEGORIES.length)
      .refine((order) => new Set(order).size === order.length, "Tipo repetido."),
    waitlist: z.boolean(),
    closedTitle: copy(90),
    closedMessage: copy(400),
    reopenMessage: copy(400),
  }),
  checkoutPage: z.object({
    sourceQuestion: copy(80),
    abroadTitle: copy(80),
    abroadNotice: copy(400),
    abroadHelpLabel: copy(40),
    abroadHelpMessage: copy(300),
    foreignTitle: copy(80),
    foreignNotice: copy(400),
    monetizedTitle: copy(90),
    monetizedNotice: copy(500),
    monetizedConfirm: copy(50),
    monetizedShopButton: copy(50),
    sources: z
      .array(z.enum(LEAD_SOURCES))
      .min(1, "Deixe pelo menos uma opção ligada.")
      .refine((sources) => new Set(sources).size === sources.length, "Opção repetida."),
  }),
  partnerPage: z.object({
    ...titleBlock,
    steps: z.array(textCard).min(1, "Mantenha pelo menos um passo.").max(MAX_PARTNER_STEPS, `Use no máximo ${MAX_PARTNER_STEPS} passos.`),
    perksTitle: copy(60),
    perks: copyList(1, 6, 90),
    ctaTitle: copy(60),
    ctaText: copy(220),
    buttons: z.array(pageButton).min(1, "Mantenha pelo menos um botão.").max(MAX_PAGE_BUTTONS, `Use no máximo ${MAX_PAGE_BUTTONS} botões.`),
  }),
  aboutPage: z.object({
    ...titleBlock,
    photo: z.object({ url: z.string().refine(fitsImageLimit, IMAGE_TOO_LONG), alt: copy(240) }),
    storyTitle: copy(60),
    story: copy(3000),
    highlightsTitle: copy(60),
    highlights: z.array(textCard).max(MAX_ABOUT_HIGHLIGHTS, `Use no máximo ${MAX_ABOUT_HIGHLIGHTS} destaques.`),
    gallery: z.array(siteImage).max(MAX_ABOUT_PHOTOS, `Use no máximo ${MAX_ABOUT_PHOTOS} fotos.`),
    buttons: z.array(pageButton).min(1, "Mantenha pelo menos um botão.").max(MAX_PAGE_BUTTONS, `Use no máximo ${MAX_PAGE_BUTTONS} botões.`),
  }),
  accountPage: z.object({
    profileLink: copy(40),
    priceLabel: copy(40),
    pixLine: copy(60),
    cardLine: copy(60),
    cardNote: z.string().trim().max(60, "Use no máximo 60 caracteres."),
    available: copy(140),
    reserved: copy(140),
    sold: copy(140),
    buyButton: copy(32),
    mobileBuyButton: copy(20),
    cartButton: copy(32),
    inCartButton: copy(40),
    questionButton: copy(40),
    questionMessage: copy(300),
    otherButton: copy(32),
    perkDelivery: textCard,
    perkGuarantee: platformCard,
    perkSupport: platformCard,
    instagramWarranty: z.string().trim().max(300, "Use no máximo 300 caracteres."),
    aboutTitle: copy(60),
    descriptionTemplates: descriptionTemplatesSchema,
    nicheNote: z.string().trim().max(240, "Use no máximo 240 caracteres."),
    tiktokStatus: z.object({ title: copy(60), full: copy(240), pilot: copy(240), none: copy(240), monetized: copy(240), notMonetized: copy(240) }),
    instagramStatus: z.object({ shop: copy(240), noShop: copy(240), monetized: copy(240), notMonetized: copy(240), earnings: copy(300) }),
    youtubeStatus: z.object({ monetized: copy(240), notMonetized: copy(240) }),
    specsTitle: copy(60),
    fixedSpecs: z.object({
      tiktok: fixedSpecList,
      instagram: fixedSpecList,
      youtube: fixedSpecList,
      facebook: fixedSpecList,
    }),
    includedTitle: copy(60),
    included: z.object({
      tiktok: copyList(1, 10, 90),
      instagram: copyList(1, 10, 90),
      youtube: copyList(1, 10, 90),
      facebook: copyList(1, 10, 90),
    }),
    deliveryTitle: copy(60),
    deliverySteps: z.tuple([textCard, textCard, textCard, textCard]).nullable(),
    faqTitle: copy(60),
    relatedTitle: copy(60),
  }),
});

// ---------------------------------------------------------------------------
// Suporte: chamados do Jota para a desenvolvedora (mesmos limites da tabela support_tickets)
// ---------------------------------------------------------------------------

export const SUPPORT_TITLE_MAX = 120;
export const SUPPORT_TEXT_MAX = 4000;

export const supportTicketDataSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Escreva um título curto. Ex.: Botão de pagar não abre.")
    .max(SUPPORT_TITLE_MAX, `Use no máximo ${SUPPORT_TITLE_MAX} caracteres.`),
  description: z
    .string()
    .trim()
    .min(10, "Conte o que aconteceu, onde e o que você esperava.")
    .max(SUPPORT_TEXT_MAX, `Use no máximo ${SUPPORT_TEXT_MAX} caracteres.`),
  kind: z.enum(SUPPORT_KINDS, { message: "Escolha o tipo do chamado." }),
  area: z.enum(SUPPORT_AREAS, { message: "Escolha onde está o ajuste." }),
  priority: z.enum(SUPPORT_PRIORITIES, { message: "Escolha a prioridade." }),
  internal: z.boolean().default(false),
});

export const supportReplySchema = z.object({
  body: z.string().trim().min(1, "Escreva a resposta.").max(SUPPORT_TEXT_MAX, `Use no máximo ${SUPPORT_TEXT_MAX} caracteres.`),
  /** Mensagem que está sendo respondida, quando a resposta cita uma. */
  replyToId: z.string().min(1).max(64).nullable().default(null),
  sticker: z.enum(STICKER_IDS).nullable().default(null),
});

export const supportStatusSchema = z.enum(SUPPORT_STATUSES);
export const supportPrioritySchema = z.enum(SUPPORT_PRIORITIES, { message: "Escolha a prioridade." });

export const supportLabelSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Dê um nome curto. Ex.: Falta testar.")
    .max(SUPPORT_LABEL_NAME_MAX, `Use no máximo ${SUPPORT_LABEL_NAME_MAX} caracteres.`),
  color: z.enum(SUPPORT_LABEL_COLORS, { message: "Escolha uma cor." }),
});

// ---------------------------------------------------------------------------
// LGPD: documentos legais, Meus dados e respostas do painel
// ---------------------------------------------------------------------------

const legalText = z.string().min(1);

const legalBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("p"), text: legalText }),
  z.object({ type: z.literal("note"), text: legalText }),
  z.object({ type: z.literal("list"), items: z.array(legalText).min(1) }),
  z.object({ type: z.literal("defs"), items: z.array(z.object({ term: legalText, text: legalText })).min(1) }),
]);

export const legalDocumentSchema = z.object({
  slug: z.enum(LEGAL_DOCUMENT_SLUGS),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  effectiveDate: z.iso.date(),
  title: legalText,
  summary: legalText,
  sections: z.array(z.object({ id: legalText, title: legalText, blocks: z.array(legalBlockSchema).min(1) })).min(1),
  history: z.array(z.object({ version: legalText, date: z.iso.date(), summary: legalText })).min(1),
});

export const legalControllerSchema = z.object(
  Object.fromEntries(CONTROLLER_FIELDS.map((field) => [field, z.string().min(1).nullable()])) as Record<
    (typeof CONTROLLER_FIELDS)[number],
    z.ZodNullable<z.ZodString>
  >,
);

/** Mesmos limites que publish_legal_documents confere no banco. */
const legalContentSchema = z.object({
  title: legalText.max(LEGAL_LIMITS.title),
  summary: legalText.max(LEGAL_LIMITS.summary),
  sections: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]{1,60}$/),
        title: legalText.max(LEGAL_LIMITS.sectionTitle),
        blocks: z.array(legalBlockSchema).min(1).max(60),
      }),
    )
    .min(1)
    .max(LEGAL_LIMITS.sections),
});

const controllerValue = z
  .string()
  .trim()
  .max(LEGAL_LIMITS.controllerField)
  .nullable()
  .transform((value) => value || null);

export const legalPublishSchema = z.object({
  documents: z.object({ terms: legalContentSchema, privacy: legalContentSchema }),
  controller: z.object(
    Object.fromEntries(CONTROLLER_FIELDS.map((field) => [field, controllerValue])) as Record<
      (typeof CONTROLLER_FIELDS)[number],
      typeof controllerValue
    >,
  ),
  note: z
    .string()
    .trim()
    .min(LEGAL_LIMITS.noteMin, "Conte em poucas palavras o que mudou.")
    .max(LEGAL_LIMITS.note, `Use no máximo ${LEGAL_LIMITS.note} caracteres.`),
});

/** Linha de legal_documents como current_legal_documents devolve. */
export const legalDocumentRowSchema = z.object({
  slug: z.enum(LEGAL_DOCUMENT_SLUGS),
  version: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  content: z.unknown().nullable().default(null),
  controller: z.unknown().nullable().default(null),
});

const orderCodeField = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^JD-[A-Z0-9]{6}$/, "Use o código do pedido no formato JD-XXXXXX.");

/** E-mail (pedidos antigos) ou WhatsApp da compra, já no formato que o banco compara. */
export const contactField = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => (value.includes("@") ? value : value.replace(/\D/g, "")))
  .refine((value) => (value.includes("@") ? z.email().safeParse(value).success : /^\d{10,13}$/.test(value)), {
    message: "Informe o WhatsApp ou o e-mail usado na compra.",
  });

/** Quem entra em Meus dados prova que é dono de um pedido. */
export const privacyAccessSchema = z.object({ contact: contactField, orderCode: orderCodeField });
export type PrivacyAccess = z.output<typeof privacyAccessSchema>;

export const dataRequestSchema = z
  .object({
    kind: z.enum(DATA_REQUEST_KINDS, { message: "Escolha o que você quer pedir." }),
    details: z
      .string()
      .trim()
      .max(2000, "Use no máximo 2000 caracteres.")
      .transform((value) => value || null),
  })
  .refine((data) => data.kind !== "correction" || data.details !== null, {
    path: ["details"],
    message: "Conte qual dado está errado e qual é o correto.",
  });
export type DataRequestInput = z.output<typeof dataRequestSchema>;

export const dataRequestAnswerSchema = z
  .object({
    status: z.enum(["done", "rejected"]),
    response: z
      .string()
      .trim()
      .max(2000, "Use no máximo 2000 caracteres.")
      .transform((value) => value || null),
  })
  .refine((data) => data.status !== "rejected" || data.response !== null, {
    path: ["response"],
    message: "Explique o motivo da recusa: o titular vai ler.",
  });

/** Uma faixa da tabela de preços. Mesmas regras das checagens de `account_pricing_rules` no banco. */
export const accountPricingRuleSchema = z.object({
  category: z.enum(STOCK_CATEGORIES, { message: "Escolha o tipo de conta." }),
  minFollowers: z
    .number({ message: "Informe a partir de quantos seguidores." })
    .int("Use um número inteiro.")
    .min(0, "Use zero ou mais.")
    .max(MAX_PRICING_MIN_FOLLOWERS, "Número alto demais."),
  price: z
    .number({ message: "Informe o preço." })
    .int()
    .min(MIN_PRICING_PRICE, "O preço mínimo é R$ 1,00.")
    .max(MAX_PRICING_PRICE, "Preço alto demais."),
  active: z.boolean(),
});

export class ValidationError extends Error {
  constructor(
    message: string,
    readonly fieldErrors: Record<string, string>,
  ) {
    super(message);
    this.name = "ValidationError";
  }
}

/** Erros do zod viram um mapa `campo -> mensagem`, com o caminho em pontos (ex.: `stats.views`). */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}

export function parseOrThrow<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const fieldErrors = fieldErrorsOf(result.error);
  throw new ValidationError(Object.values(fieldErrors)[0] ?? "Dados inválidos.", fieldErrors);
}
