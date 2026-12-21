import type { Account } from "@/domain/account";
import { isListedInStore, isPurchasable } from "@/domain/account";
import { matchesAccountKind } from "@/domain/account-kind";
import { stockCategoryOf } from "@/domain/stock";
import { AccountNotFoundError, AccountUnavailableError, OrderNotFoundError } from "@/domain/errors";
import type { CheckoutHold } from "@/domain/checkout-hold";
import type { CouponPreview } from "@/domain/coupon";
import { countriesInStock, type CountryStock } from "./catalog";
import { MAX_CART_ITEMS, type Customer, type Order } from "@/domain/order";
import type { PreorderTier } from "@/domain/preorder";
import { checkSplit, isSplitPlan } from "@/domain/payment";
import type { TagColors } from "@/domain/tag-color";
import type { TagMessages } from "@/domain/tag-message";
import { DEFAULT_SITE_CONTENT, mergeWithDefaults, type SiteContent } from "@/domain/site-content";
import type { PublicPraise } from "@/domain/site-feedback";
import type { StoreSettings } from "@/domain/store-settings";
import type { Testimonial } from "@/domain/testimonial";
import type {
  AccountFilter,
  AccountRepository,
  CardPaymentReturn,
  CouponService,
  OrderRepository,
  PaymentGateway,
  PrivacyService,
  SiteContentRepository,
  SiteFeedbackService,
  StockAlertService,
  TagColorRepository,
  TagMessageRepository,
  LegalDocumentRepository,
  StoreSettingsRepository,
  TestimonialRepository,
  AccountReleaseChecker,
  CheckoutHoldService,
  PreorderService,
} from "./ports";
import { currentLegalConsents } from "./legal-documents";
import { ValidationError, couponCodeField, parseOrThrow, referredByFor, siteContentSchema, siteFeedbackSchema, stockAlertSchema, type CheckoutData } from "./schemas";

export interface UseCaseDeps {
  accounts: AccountRepository;
  testimonials: TestimonialRepository;
  orders: OrderRepository;
  payments: PaymentGateway;
  settings: StoreSettingsRepository;
  siteContent: SiteContentRepository;
  tagColors: TagColorRepository;
  tagMessages: TagMessageRepository;
  legal: LegalDocumentRepository;
  privacy: PrivacyService;
  coupons: CouponService;
  stockAlerts: StockAlertService;
  siteFeedback: SiteFeedbackService;
  accountReleases: AccountReleaseChecker;
  checkoutHolds: CheckoutHoldService;
  preorders: PreorderService;
}

/** "Me avise quando chegar": valida no navegador e o banco confere de novo. */
export function subscribeStockAlert(deps: Pick<UseCaseDeps, "stockAlerts">, raw: unknown): Promise<void> {
  return deps.stockAlerts.subscribe(parseOrThrow(stockAlertSchema, raw));
}

/** Ouvidoria: valida no navegador e o banco confere de novo. */
/** Elogios da ouvidoria que o Jota escolheu mostrar no site. */
export function listPublicPraise(deps: Pick<UseCaseDeps, "siteFeedback">): Promise<PublicPraise[]> {
  return deps.siteFeedback.listPraise();
}

export function submitSiteFeedback(deps: Pick<UseCaseDeps, "siteFeedback">, raw: unknown): Promise<void> {
  return deps.siteFeedback.submit(parseOrThrow(siteFeedbackSchema, raw));
}

/** Cor de fundo de cada tag, como o Jota salvou na ficha da conta. */
export function getTagColors(deps: Pick<UseCaseDeps, "tagColors">): Promise<TagColors> {
  return deps.tagColors.list();
}

/** Mensagem de cada tag para a descrição da conta, como o Jota salvou na ficha da conta. */
export function getTagMessages(deps: Pick<UseCaseDeps, "tagMessages">): Promise<TagMessages> {
  return deps.tagMessages.list();
}

/** Textos do site: o que foi salvo por cima do padrão. Se algo salvo não passar na validação, vale o texto original. */
export async function getSiteContent(deps: Pick<UseCaseDeps, "siteContent">): Promise<SiteContent> {
  const saved = await deps.siteContent.load();
  if (saved === null || saved === undefined) return DEFAULT_SITE_CONTENT;
  const result = siteContentSchema.safeParse(mergeWithDefaults(saved));
  if (result.success) return result.data;
  console.error("Textos do site salvos com formato inválido; usando o texto original.", result.error);
  return DEFAULT_SITE_CONTENT;
}

export function getStoreSettings(deps: UseCaseDeps): Promise<StoreSettings> {
  return deps.settings.get();
}

export function getSoldTotal(deps: UseCaseDeps): Promise<number> {
  return deps.settings.soldTotal();
}

/** Vitrine pública: catálogo, destaques da home e contas parecidas. */
export async function listAccounts(deps: UseCaseDeps, filter: AccountFilter): Promise<Account[]> {
  const accounts = await deps.accounts.list(filter);
  const { kind, category } = filter;
  return accounts.filter(
    (account) =>
      isListedInStore(account) && (!kind || matchesAccountKind(account, kind)) && (!category || stockCategoryOf(account) === category),
  );
}

/**
 * Países do filtro da vitrine: só os que têm conta anunciada (vendida não conta, porque sai da vitrine).
 * Vem do estoque inteiro, não da lista filtrada, para escolher um país não esconder os outros.
 */
export async function listStockCountries(deps: UseCaseDeps): Promise<CountryStock[]> {
  return countriesInStock(await listAccounts(deps, {}));
}

export async function getAccount(deps: UseCaseDeps, slug: string): Promise<Account> {
  const account = await deps.accounts.findBySlug(slug);
  if (!account) throw new AccountNotFoundError(slug);
  return account;
}

/** Código do link exclusivo: 32 caracteres hexadecimais, como o banco gera. Qualquer outra coisa nem vai ao banco. */
const RELEASE_CODE_PATTERN = /^[0-9a-f]{32}$/;

export function checkAccountRelease(deps: Pick<UseCaseDeps, "accountReleases">, slug: string, code: string): Promise<boolean> {
  return RELEASE_CODE_PATTERN.test(code) ? deps.accountReleases.isValid(slug, code) : Promise.resolve(false);
}

export function listTestimonials(deps: UseCaseDeps): Promise<Testimonial[]> {
  return deps.testimonials.listPublished();
}

export interface PlacedOrder {
  order: Order;
}

/** Contas do carrinho guardado no navegador. As que saíram do estoque (apagadas) somem; vendidas e reservadas voltam para o aviso. */
export async function getCartAccounts(deps: Pick<UseCaseDeps, "accounts">, ids: readonly string[]): Promise<Account[]> {
  const found = await Promise.all(ids.map((id) => deps.accounts.findById(id)));
  return found.filter((account): account is Account => account !== null);
}

function checkCartSize(accountIds: readonly string[]): void {
  const distinct = new Set(accountIds).size;
  if (distinct === 0 || distinct !== accountIds.length || distinct > MAX_CART_ITEMS) {
    const message = `O carrinho aceita de 1 a ${MAX_CART_ITEMS} contas diferentes.`;
    throw new ValidationError(message, { cart: message });
  }
}

/** Ao entrar no checkout: guarda as contas para esta pessoa enquanto ela preenche os dados (pré-reserva). */
export async function startCheckoutHold(deps: Pick<UseCaseDeps, "checkoutHolds">, accountIds: readonly string[]): Promise<CheckoutHold> {
  checkCartSize(accountIds);
  return deps.checkoutHolds.start(accountIds);
}

/** Ao sair do checkout sem finalizar: as contas voltam para a vitrine na hora, sem esperar o prazo. */
export async function releaseCheckoutHold(deps: Pick<UseCaseDeps, "checkoutHolds">, accountIds: readonly string[]): Promise<void> {
  checkCartSize(accountIds);
  await deps.checkoutHolds.release(accountIds);
}

/** Desconto do cupom sobre as contas, conferido no banco. A prévia é só para mostrar: o pedido confere de novo. */
export function previewCoupon(deps: Pick<UseCaseDeps, "coupons">, rawCode: string, accountIds: string[]): Promise<CouponPreview> {
  checkCartSize(accountIds);
  const code = parseOrThrow(couponCodeField, rawCode);
  return deps.coupons.preview(code, accountIds);
}

async function purchasableAccounts(deps: Pick<UseCaseDeps, "accounts">, accountIds: readonly string[]): Promise<Account[]> {
  checkCartSize(accountIds);
  return Promise.all(
    accountIds.map(async (id) => {
      const account = await deps.accounts.findById(id);
      if (!account) throw new AccountNotFoundError(id);
      if (!isPurchasable(account)) throw new AccountUnavailableError(account.handle);
      return account;
    }),
  );
}

/** O checkout pede só nome, WhatsApp, CPF e como conheceu a loja. */
function customerOf(data: CheckoutData): Customer {
  return {
    name: data.name,
    email: null,
    whatsapp: data.whatsapp,
    document: data.document,
    birthDate: null,
    instagram: null,
    city: null,
    state: null,
    source: data.source,
    referredBy: referredByFor(data),
  };
}

/** Faixas que aceitam encomenda agora (tipo esgotado com vaga). */
export function listPreorderOptions(deps: Pick<UseCaseDeps, "preorders">): Promise<PreorderTier[]> {
  return deps.preorders.listOptions();
}

/** Encomenda: paga a faixa agora e recebe a primeira conta que chegar. Sem cupom e sem cashback. */
export async function placePreorder(deps: Pick<UseCaseDeps, "preorders" | "legal">, tier: PreorderTier, data: CheckoutData): Promise<PlacedOrder> {
  const split = isSplitPlan(data.paymentMethod);
  if (split) {
    const check = checkSplit(tier.price, data.firstPartCents);
    if (!check.ok) throw new ValidationError(check.message, { firstPartCents: check.message });
  }
  const order = await deps.preorders.place({
    tier: { category: tier.category, minFollowers: tier.minFollowers },
    customer: customerOf(data),
    paymentMethod: data.paymentMethod,
    firstPartCents: split ? data.firstPartCents : null,
    consents: await currentLegalConsents(deps),
  });
  return { order };
}

/** Uma conta é o checkout normal; várias são o carrinho, com um pagamento só para todas. */
export async function placeOrder(deps: UseCaseDeps, accountIds: string[], data: CheckoutData): Promise<PlacedOrder> {
  const accounts = await purchasableAccounts(deps, accountIds);
  const subtotal = accounts.reduce((sum, account) => sum + account.price, 0);
  const total = data.couponCode ? (await deps.coupons.preview(data.couponCode, accountIds)).total : subtotal;
  const split = isSplitPlan(data.paymentMethod);
  if (split) {
    const check = checkSplit(total, data.firstPartCents);
    if (!check.ok) throw new ValidationError(check.message, { firstPartCents: check.message });
  }

  const order = await deps.orders.place({
    accountIds,
    customer: customerOf(data),
    paymentMethod: data.paymentMethod,
    firstPartCents: split ? data.firstPartCents : null,
    couponCode: data.couponCode,
    keepLoyalty: data.keepLoyalty,
    consents: await currentLegalConsents(deps),
  });
  return { order };
}

/** Leva o cliente ao checkout de cartão daquela parte do pedido. */
export function startCardPayment(deps: UseCaseDeps, orderCode: string, paymentId: string): Promise<string> {
  return deps.payments.cardCheckoutUrl(orderCode, paymentId);
}

export function confirmCardReturn(deps: UseCaseDeps, payment: CardPaymentReturn): Promise<boolean> {
  return deps.payments.confirmCardReturn(payment);
}

export function startPixPayment(deps: UseCaseDeps, orderCode: string, paymentId: string): Promise<string | null> {
  return deps.payments.pixChargeCode(orderCode, paymentId);
}

export function checkPixPayment(deps: UseCaseDeps, orderCode: string, paymentId: string): Promise<boolean> {
  return deps.payments.checkPixPayment(orderCode, paymentId);
}

export async function getOrder(deps: UseCaseDeps, code: string): Promise<Order> {
  const order = await deps.orders.findByCode(code);
  if (!order) throw new OrderNotFoundError(code);
  return order;
}
