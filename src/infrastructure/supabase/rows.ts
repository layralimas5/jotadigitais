import { z } from "zod";
import { accountBaseSchema, accountMockupSchema, accountSpecsSchema, accountTagsSchema, platformStatsSchema, testimonialDataSchema } from "@/application/schemas";
import { isAccountDevice } from "@/domain/account-device";
import { ACCOUNT_STATUSES, effectiveStatus, EMPTY_MOCKUP, type Account, type AccountData } from "@/domain/account";
import { BRAZIL_STATES } from "@/domain/brazil";
import { fallbackCountryName } from "@/domain/country";
import { LEAD_SOURCES } from "@/domain/lead";
import { BAN_RESOLUTIONS, ORDER_STATUSES, PAYMENT_METHODS, type Order } from "@/domain/order";
import { PAYMENT_PART_STATUSES } from "@/domain/payment";
import type { OrderPreorder } from "@/domain/preorder";
import { STOCK_CATEGORIES } from "@/domain/stock";
import { PLATFORMS } from "@/domain/platform";
import { TESTIMONIAL_KINDS, type Testimonial, type TestimonialData } from "@/domain/testimonial";

// Linhas como o PostgREST devolve (snake_case). Tudo que vem do banco passa por aqui antes de virar domínio.

const accountRowSchema = z.object({
  id: z.string(),
  slug: z.string(),
  platform: z.enum(PLATFORMS),
  display_name: z.string(),
  handle: z.string(),
  niche: z.string().nullable(),
  country: z.string().nullish(),
  // Nome do país pela chave estrangeira accounts.country -> countries.code.
  country_info: z.object({ name: z.string() }).nullish(),
  followers: z.number(),
  price_cents: z.number(),
  compare_at_price_cents: z.number().nullish(),
  status: z.enum(ACCOUNT_STATUSES),
  reserved_until: z.string().nullable(),
  description: z.string().nullable(),
  avatar_url: z.string().nullable(),
  images: z.array(z.string()),
  stats: z.unknown(),
  listed_at: z.string(),
  // A vitrine não recebe estas duas: o visitante não tem acesso às colunas (ver PUBLIC_ACCOUNT_COLUMNS).
  partner_id: z.string().nullish(),
  profile_url: z.string().nullable(),
  stats_synced_at: z.string().nullish(),
  mockup: z.unknown(),
  // Contas de antes da ficha técnica própria vêm sem: valem como automática.
  specs: z.unknown().optional(),
  tags: z.array(z.string()).nullish(),
  // Só o painel lê (ACCOUNT_COLUMNS); na vitrine vem sem.
  device: z.string().nullish(),
  created_by_name: z.string().nullish(),
  ban: z.object({ banned_at: z.string(), note: z.string().nullable() }).nullish(),
});

/** O que a chave anon pode ler de uma conta: sem o parceiro que a forneceu. */
export const PUBLIC_ACCOUNT_COLUMNS =
  "id, slug, platform, display_name, handle, niche, country, country_info:countries(name), followers, price_cents, compare_at_price_cents, status, reserved_until, description, avatar_url, images, stats, listed_at, profile_url, mockup, specs, tags";

export const ACCOUNT_COLUMNS = `${PUBLIC_ACCOUNT_COLUMNS}, partner_id, stats_synced_at, device, created_by_name, ban:account_bans(banned_at, note)`;

export function toAccount(raw: unknown): Account {
  const row = accountRowSchema.parse(raw);
  const base = accountBaseSchema.parse({
    slug: row.slug,
    displayName: row.display_name,
    handle: row.handle,
    niche: row.niche,
    country: row.country ?? undefined,
    followers: row.followers,
    price: row.price_cents,
    compareAtPrice: row.compare_at_price_cents ?? null,
    status: effectiveStatus(row.status, row.reserved_until),
    description: row.description,
    avatarUrl: row.avatar_url,
    images: row.images,
    listedAt: row.listed_at,
    partnerId: row.partner_id ?? null,
    profileUrl: row.profile_url,
    statsSyncedAt: row.stats_synced_at ? new Date(row.stats_synced_at).toISOString() : null,
    // Mockup com algum campo fora do formato não derruba a página: volta ao mockup vazio.
    mockup: accountMockupSchema.catch(EMPTY_MOCKUP).parse(row.mockup ?? undefined),
    // Ficha fora do formato não derruba a página: volta à automática.
    specs: accountSpecsSchema.catch(null).parse(row.specs ?? null),
    tags: accountTagsSchema.catch([]).parse(row.tags ?? []),
    device: isAccountDevice(row.device) ? row.device : null,
  });
  const platformStats = platformStatsSchema.parse({ platform: row.platform, stats: row.stats });
  return {
    ...base,
    ...platformStats,
    id: row.id,
    reservedUntil: row.reserved_until,
    countryName: row.country_info?.name ?? fallbackCountryName(base.country),
    announcedBy: row.created_by_name ?? null,
    ban: row.ban ? { bannedAt: row.ban.banned_at, note: row.ban.note } : null,
  };
}

export function toAccountRow(data: AccountData) {
  return {
    slug: data.slug,
    platform: data.platform,
    display_name: data.displayName,
    handle: data.handle,
    niche: data.niche,
    country: data.country,
    followers: data.followers,
    price_cents: data.price,
    compare_at_price_cents: data.compareAtPrice,
    status: data.status,
    description: data.description,
    avatar_url: data.avatarUrl,
    images: data.images,
    stats: data.stats,
    listed_at: data.listedAt,
    partner_id: data.partnerId,
    profile_url: data.profileUrl,
    stats_synced_at: data.statsSyncedAt,
    mockup: data.mockup,
    specs: data.specs,
    tags: data.tags,
    device: data.device,
  };
}

const testimonialRowSchema = z.object({
  id: z.string(),
  kind: z.enum(TESTIMONIAL_KINDS),
  title: z.string(),
  subtitle: z.string(),
  image_url: z.string(),
  image_alt: z.string(),
  width: z.number(),
  height: z.number(),
  position: z.number(),
  published: z.boolean(),
});

export const TESTIMONIAL_COLUMNS = "id, kind, title, subtitle, image_url, image_alt, width, height, position, published";

export function toTestimonial(raw: unknown): Testimonial {
  const row = testimonialRowSchema.parse(raw);
  const data = testimonialDataSchema.parse({
    kind: row.kind,
    title: row.title,
    subtitle: row.subtitle,
    imageUrl: row.image_url,
    imageAlt: row.image_alt,
    width: row.width,
    height: row.height,
    published: row.published,
  });
  return { ...data, id: row.id, position: row.position };
}

export function toTestimonialRow(data: TestimonialData) {
  return {
    kind: data.kind,
    title: data.title,
    subtitle: data.subtitle,
    image_url: data.imageUrl,
    image_alt: data.imageAlt,
    width: data.width,
    height: data.height,
    published: data.published,
  };
}

const orderRowSchema = z.object({
  code: z.string(),
  account_id: z.string().nullable(),
  account_handle: z.string(),
  account_name: z.string(),
  account_platform: z.enum(PLATFORMS),
  customer_name: z.string(),
  customer_email: z.string().nullable(),
  customer_whatsapp: z.string().nullable(),
  // Ficha do checkout: só o painel lê; a página pública do pedido e os pedidos antigos vêm sem ela.
  customer_document: z.string().nullish(),
  customer_birth_date: z.string().nullish(),
  customer_instagram: z.string().nullish(),
  customer_city: z.string().nullish(),
  customer_state: z.enum(BRAZIL_STATES).nullish(),
  customer_source: z.enum(LEAD_SOURCES).nullish(),
  customer_referred_by: z.string().nullish(),
  payment_method: z.enum(PAYMENT_METHODS),
  total_cents: z.number(),
  // Pedidos de antes dos cupons e a página pública antiga vêm sem estes.
  coupon_code: z.string().nullish(),
  discount_cents: z.number().nullish(),
  // Pedidos de antes do cashback (e a página pública antiga) vêm sem este.
  loyalty_credit_cents: z.number().nullish(),
  status: z.enum(ORDER_STATUSES),
  expires_at: z.string(),
  created_at: z.string(),
  // A página pública do pedido (`get_order`) não devolve a data de entrega.
  delivered_at: z.string().nullish(),
  refunded_at: z.string().nullish(),
  refund_amount_cents: z.number().int().nullish(),
  refund_note: z.string().nullish(),
  refund_credit_code: z.string().nullish(),
  banned_at: z.string().nullish(),
  banned_account_handle: z.string().nullish(),
  ban_resolution: z.enum(BAN_RESOLUTIONS).nullish(),
  ban_note: z.string().nullish(),
  // Pedidos de antes do carrinho vêm sem estes; cart_items só vem na página pública do pedido principal.
  cart_code: z.string().nullish(),
  cart_items: z
    .array(
      z.object({
        code: z.string(),
        account_handle: z.string(),
        account_name: z.string(),
        account_platform: z.enum(PLATFORMS),
        total_cents: z.number(),
        discount_cents: z.number(),
        loyalty_credit_cents: z.number().nullish(),
        status: z.enum(ORDER_STATUSES),
      }),
    )
    .nullish(),
  // Encomenda: o painel lê as colunas; a página pública (public_order_json) devolve o objeto `preorder`.
  preorder_category: z.enum(STOCK_CATEGORIES).nullish(),
  preorder_min_followers: z.number().int().nullish(),
  preorder_max_followers: z.number().int().nullish(),
  preorder_deadline_at: z.string().nullish(),
  preorder_assigned_at: z.string().nullish(),
  preorder: z
    .object({
      category: z.enum(STOCK_CATEGORIES),
      min_followers: z.number().int(),
      max_followers: z.number().int().nullable(),
      deadline_at: z.string().nullable(),
      assigned_at: z.string().nullable(),
    })
    .nullish(),
  // Pedidos de antes do pagamento dividido não têm cobranças.
  payments: z
    .array(
      z.object({
        id: z.string(),
        position: z.number(),
        method: z.enum(["pix", "card"]),
        amount_cents: z.number(),
        status: z.enum(PAYMENT_PART_STATUSES),
        checkout_url: z.string().nullable(),
        paid_at: z.string().nullable(),
        requested_installments: z.number().nullish(),
        pix_code: z.string().nullish(),
        // Só o painel lê estes: a página pública do pedido (public_order_json) não devolve.
        transaction_nsu: z.string().nullish(),
        installments: z.number().nullish(),
        paid_amount_cents: z.number().nullish(),
        receipt_url: z.string().nullish(),
        pix_end_to_end_id: z.string().nullish(),
      }),
    )
    .nullish(),
});

const ORDER_PAYMENT_COLUMNS =
  "id, position, method, amount_cents, status, checkout_url, paid_at, requested_installments, transaction_nsu, installments, paid_amount_cents, receipt_url, pix_code:pix_copy_paste, pix_end_to_end_id";

export const ORDER_COLUMNS =
  // Sem o CPF/CNPJ: abrir o documento cifrado (cofre + pgp_sym_decrypt) custava ~1 ms por pedido em toda lista do
  // painel. A ficha do cliente pede o dele à parte (ORDER_DOCUMENT_COLUMNS).
  "code, account_id, account_handle, account_name, account_platform, customer_name, customer_email, customer_whatsapp, customer_birth_date, customer_instagram, customer_city, customer_state, customer_source, customer_referred_by, payment_method, total_cents, coupon_code, discount_cents, loyalty_credit_cents, status, expires_at, created_at, delivered_at, refunded_at, refund_amount_cents, refund_note, refund_credit_code, banned_at, banned_account_handle, ban_resolution, ban_note, cart_code, preorder_category, preorder_min_followers, preorder_max_followers, preorder_deadline_at, preorder_assigned_at, " +
  `payments:order_payments(${ORDER_PAYMENT_COLUMNS})`;

// customer_document_plain devolve o número aberto só para administrador.
export const ORDER_DOCUMENT_COLUMNS = "code, document:customer_document_plain";
export const orderDocumentRowSchema = z.object({ code: z.string(), document: z.string().nullable() });

type OrderRow = z.infer<typeof orderRowSchema>;

function preorderOf(row: OrderRow): OrderPreorder | null {
  if (row.preorder) {
    return {
      category: row.preorder.category,
      minFollowers: row.preorder.min_followers,
      maxFollowers: row.preorder.max_followers,
      deadlineAt: row.preorder.deadline_at,
      assignedAt: row.preorder.assigned_at,
    };
  }
  if (!row.preorder_category) return null;
  return {
    category: row.preorder_category,
    minFollowers: row.preorder_min_followers ?? 0,
    maxFollowers: row.preorder_max_followers ?? null,
    deadlineAt: row.preorder_deadline_at ?? null,
    assignedAt: row.preorder_assigned_at ?? null,
  };
}

export function toOrder(raw: unknown): Order {
  const row = orderRowSchema.parse(raw);
  return {
    code: row.code,
    accountId: row.account_id,
    accountHandle: row.account_handle,
    accountName: row.account_name,
    accountPlatform: row.account_platform,
    customer: {
      name: row.customer_name,
      email: row.customer_email,
      whatsapp: row.customer_whatsapp,
      document: row.customer_document ?? null,
      birthDate: row.customer_birth_date ?? null,
      instagram: row.customer_instagram ?? null,
      city: row.customer_city ?? null,
      state: row.customer_state ?? null,
      source: row.customer_source ?? null,
      referredBy: row.customer_referred_by ?? null,
    },
    paymentMethod: row.payment_method,
    total: row.total_cents,
    couponCode: row.coupon_code ?? null,
    discount: row.discount_cents ?? 0,
    loyaltyCredit: row.loyalty_credit_cents ?? 0,
    status: row.status,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    deliveredAt: row.delivered_at ?? null,
    refundedAt: row.refunded_at ?? null,
    refundAmount: row.refund_amount_cents ?? null,
    refundNote: row.refund_note ?? null,
    refundCreditCode: row.refund_credit_code ?? null,
    bannedAt: row.banned_at ?? null,
    bannedAccountHandle: row.banned_account_handle ?? null,
    banResolution: row.ban_resolution ?? null,
    banNote: row.ban_note ?? null,
    cartCode: row.cart_code ?? null,
    preorder: preorderOf(row),
    cartItems: (row.cart_items ?? []).map((item) => ({
      code: item.code,
      accountHandle: item.account_handle,
      accountName: item.account_name,
      accountPlatform: item.account_platform,
      total: item.total_cents,
      discount: item.discount_cents,
      loyaltyCredit: item.loyalty_credit_cents ?? 0,
      status: item.status,
    })),
    payments: (row.payments ?? [])
      .map((payment) => ({
        id: payment.id,
        position: payment.position,
        method: payment.method,
        amount: payment.amount_cents,
        status: payment.status,
        checkoutUrl: payment.checkout_url,
        paidAt: payment.paid_at,
        requestedInstallments: payment.requested_installments ?? null,
        card: payment.transaction_nsu
          ? {
              transactionNsu: payment.transaction_nsu,
              installments: payment.installments ?? null,
              paidAmount: payment.paid_amount_cents ?? null,
              receiptUrl: payment.receipt_url ?? null,
            }
          : null,
        pixCode: payment.status === "pending" ? (payment.pix_code ?? null) : null,
        pix: payment.pix_end_to_end_id
          ? { endToEndId: payment.pix_end_to_end_id, paidAmount: payment.paid_amount_cents ?? null }
          : null,
      }))
      .sort((a, b) => a.position - b.position),
  };
}
