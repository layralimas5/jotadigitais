import type { CourseAdminRepository } from "./course-ports";
import type { AffiliateAdminRepository } from "./affiliate-ports";
import type { RestockAnnouncementRepository } from "./weekly-notice-use-cases";
import type { ErrorAuditRepository } from "./error-reporting";
import type { WhatsAppFlow, WhatsAppFlowDraft } from "@/domain/whatsapp-flow";
import type { Account } from "@/domain/account";
import { isAccountDevice, type AccountDevice } from "@/domain/account-device";
import type { StockAlert } from "@/domain/stock-alert";
import { hasDuplicateTier, sortPricingRules, type AccountPricingRule } from "@/domain/account-pricing";
import { sameEmail, type AdminUser } from "@/domain/admin-user";
import { groupCustomers, withCheckoutDocuments, withLoyalty, withoutHidden, type CustomerRecord, type CustomerSummary } from "@/domain/customer";
import type { Coupon } from "@/domain/coupon";
import { sortCountries, type Country } from "@/domain/country";
import type { DashboardSource } from "@/domain/dashboard";
import { accessOf, type AccountAccess, type EmailAccount, type EmailAccountListItem } from "@/domain/email-account";
import { CannotChangeAccessError, CannotRemoveAdminUserError, InvalidTransitionError, NoReferralPayoutDueError, PartnerNotFoundError, PricingTierTakenError, SiteVideoError } from "@/domain/errors";
import { REFERRAL_PAYOUT_POINTS } from "@/domain/referral";
import type { AccountSwapResult } from "@/domain/outside-sale";
import { ACCOUNT_EXPENSE_CATEGORY, accountBalanceOf, type AccountBalance, type Expense, type Revenue } from "@/domain/finance";
import type { Cents } from "@/domain/money";
import { normalizeStageOrder, type Lead, type LeadStage } from "@/domain/lead";
import type { MessageTemplates } from "@/domain/message-template";
import type {
  AiDraft,
  InboundOutcome,
  SimulatorReply,
  SimulatorTurn,
  WhatsAppAiSettings,
  WhatsAppChatMessage,
  WhatsAppContact,
  WhatsAppContactKind,
  WhatsAppFaq,
  WhatsAppFaqDraft,
  WhatsAppFollowUps,
  WhatsAppHandler,
  WhatsAppMessage,
  WhatsAppReport,
  ReportPeriod,
  WhatsAppSettings,
  FlowTestDraft,
} from "@/domain/whatsapp";
import { AFTER_SALE_DAY_OPTIONS, REMINDER_MINUTE_OPTIONS } from "@/domain/whatsapp";
import { z } from "zod";
import { hasProfileLogin, type DeliveryLogin, type ProfileLogin } from "@/domain/delivery-login";
import { MAX_SAVED_DELIVERY_MESSAGES, type DeliveryMessage } from "@/domain/delivery-message";
import { TooManyDeliveryMessagesError } from "@/domain/errors";
import {
  buyerOrderOf,
  canRefund,
  canReportBan,
  isReservationExpired,
  maxRefundOf,
  needsRefund,
  nextStatusesOf,
  type Order,
  type OrderBanResult,
  type OrderRefundResult,
  type OrderStatus,
} from "@/domain/order";
import { PLATFORM_LABEL } from "@/domain/platform";
import { summarizePartners, type Partner, type PartnerSummary } from "@/domain/partner";
import type { ProfileLookup } from "@/domain/profile-lookup";
import { finalizedSales } from "@/domain/sale";
import type { SiteContent } from "@/domain/site-content";
import { checkSiteVideo, type SiteVideo } from "@/domain/site-video";
import type { StoreSettings } from "@/domain/store-settings";
import type { Testimonial } from "@/domain/testimonial";
import type {
  AdminAccountRepository,
  AdminAccountReleaseRepository,
  AdminCustomerRepository,
  AdminCouponRepository,
  AdminStockAlertRepository,
  AdminSiteFeedbackRepository,
  AdminAccountPricingRepository,
  AdminCountryRepository,
  AdminDeliveryMessageRepository,
  AdminEmailAccountRepository,
  AdminProfileLoginRepository,
  AdminExpenseRepository,
  AdminLeadRepository,
  AdminMessageTemplateRepository,
  AdminWhatsAppRepository,
  AdminOrderRepository,
  AdminPartnerRepository,
  AdminPreferenceRepository,
  AdminRevenueRepository,
  AdminSession,
  AdminSiteContentRepository,
  AdminTagColorRepository,
  AdminTagMessageRepository,
  AdminLegalDocumentRepository,
  AdminStoreSettingsRepository,
  AdminStoreFeatureRepository,
  AdminTestimonialRepository,
  AdminNotificationRepository,
  PushNotificationService,
  AdminPrivacyRepository,
  AdminUserRepository,
  AccessRepository,
  StorageUsageReader,
  MediaTrash,
  AuthService,
  SupportTicketRepository,
  AuthState,
  CalendarService,
  ProfileLookupService,
  ImageStorage,
  MediaFolder,
  MfaEnrollment,
  PreparedImage,
  PreparedVideo,
  ProfileUpdateResult,
  UploadedImage,
  PaymentGateway,
  StaffChatRepository,
  VideoStorage,
} from "./ports";
import {
  accountAccessSchema,
  deliveryMessageSchema,
  profileLoginSchema,
  accountDataSchema,
  couponDataSchemaFor,
  changePasswordSchema,
  passwordResetSchema,
  customerRecordSchema,
  emailAccountDataSchema,
  expenseDataSchema,
  leadDataSchema,
  messageTemplatesSchema,
  orderBanSchema,
  orderRefundSchema,
  accountDeviceSchema,
  mfaCodeSchema,
  adminUserAccessSchema,
  newAdminUserSchema,
  countryNameField,
  parseOrThrow,
  partnerDataSchema,
  profileSchema,
  accountSwapSchema,
  outsideSaleSchema,
  revenueDataSchema,
  signInSchema,
  siteContentSchema,
  tagColorSchema,
  tagMessageSchema,
  accountPricingRuleSchema,
  legalPublishSchema,
  soldTotalSchema,
  storeSettingsSchema,
  testimonialDataSchema,
  ValidationError,
} from "./schemas";

export interface AdminDeps {
  auth: AuthService;
  releaseLinks: AdminAccountReleaseRepository;
  accounts: AdminAccountRepository;
  testimonials: AdminTestimonialRepository;
  orders: AdminOrderRepository;
  settings: AdminStoreSettingsRepository;
  /** Recursos opcionais do painel que o Jota liga e desliga em Configurações. */
  features: AdminStoreFeatureRepository;
  siteContent: AdminSiteContentRepository;
  tagColors: AdminTagColorRepository;
  tagMessages: AdminTagMessageRepository;
  legal: AdminLegalDocumentRepository;
  leads: AdminLeadRepository;
  customers: AdminCustomerRepository;
  templates: AdminMessageTemplateRepository;
  preferences: AdminPreferenceRepository;
  expenses: AdminExpenseRepository;
  revenues: AdminRevenueRepository;
  partners: AdminPartnerRepository;
  emailAccounts: AdminEmailAccountRepository;
  profileLogins: AdminProfileLoginRepository;
  deliveryMessages: AdminDeliveryMessageRepository;
  whatsapp: AdminWhatsAppRepository;
  coupons: AdminCouponRepository;
  affiliates: AffiliateAdminRepository;
  stockAlerts: AdminStockAlertRepository;
  siteFeedback: AdminSiteFeedbackRepository;
  /** Tabela de preços das contas: sugere o preço na ficha. */
  pricingRules: AdminAccountPricingRepository;
  countries: AdminCountryRepository;
  users: AdminUserRepository;
  profiles: ProfileLookupService;
  notifications: AdminNotificationRepository;
  push: PushNotificationService;
  calendar: CalendarService;
  images: ImageStorage;
  /** Vídeo do celular do topo do site. */
  videos: VideoStorage;
  privacy: AdminPrivacyRepository;
  support: SupportTicketRepository;
  chat: StaffChatRepository;
  access: AccessRepository;
  /** Área do aluno: curso, alunos e progresso. */
  course: CourseAdminRepository;
  /** Um leitor por banco conectado: a aba Armazenamento soma todos. */
  storage: readonly StorageUsageReader[];
  /** Lixeira da aba Armazenamento. */
  mediaTrash: MediaTrash;
  /** Card da segunda no painel do Jota: próxima remessa e abertura do carrinho dos alunos. */
  restock: RestockAnnouncementRepository;
  /** Aba Auditoria: erros do site, do painel e do servidor. Só a desenvolvedora lê. */
  errorAudit: ErrorAuditRepository;
}

export function signIn(deps: AdminDeps, raw: unknown): Promise<AuthState> {
  const { email, password } = parseOrThrow(signInSchema, raw);
  return deps.auth.signIn(email, password);
}

/** Segunda etapa do login: o código do app autenticador. */
export function verifyMfaCode(deps: AdminDeps, raw: unknown): Promise<AdminSession> {
  const { code } = parseOrThrow(mfaCodeSchema, raw);
  return deps.auth.verifyMfa(code);
}

export function listAllAccounts(deps: AdminDeps): Promise<Account[]> {
  return deps.accounts.listAll();
}

export function findAccount(deps: AdminDeps, id: string): Promise<Account | null> {
  return deps.accounts.findById(id);
}

/** Cria quando `id` é nulo, atualiza quando existe. Revalida tudo aqui, independente do formulário. */
export function saveAccount(deps: AdminDeps, id: string | null, raw: unknown): Promise<Account> {
  const data = parseOrThrow(accountDataSchema, raw);
  return id ? deps.accounts.update(id, data) : deps.accounts.create(data);
}

export function sellAccountOutside(deps: AdminDeps, raw: unknown): Promise<void> {
  return deps.accounts.sellOutside(parseOrThrow(outsideSaleSchema, raw));
}

export function swapCustomerAccount(deps: AdminDeps, raw: unknown): Promise<AccountSwapResult> {
  return deps.accounts.swap(parseOrThrow(accountSwapSchema, raw));
}

export function clearAccountBan(deps: AdminDeps, id: string): Promise<void> {
  return deps.accounts.clearBan(id);
}

export function deleteAccount(deps: AdminDeps, id: string): Promise<void> {
  return deps.accounts.remove(id);
}

/** Apaga uma tag criada de todas as contas de uma vez. Devolve quantas contas tinham a tag. */
export function deleteAccountTag(deps: AdminDeps, tag: string): Promise<number> {
  const name = tag.trim();
  if (!name) throw new ValidationError("Escolha a tag.", { tag: "Escolha a tag." });
  return deps.accounts.deleteTag(name);
}

/** Resultado de apagar vários de uma vez: um que falhe não impede os outros. */
export interface BulkDeleteResult {
  removed: number;
  failed: number;
}

/** Apaga em paralelo. Se nenhum sair, repassa o primeiro erro para a tela mostrar. */
async function removeEach(ids: readonly string[], remove: (id: string) => Promise<void>): Promise<BulkDeleteResult> {
  const results = await Promise.allSettled(ids.map((id) => remove(id)));
  const failures = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
  const [firstFailure] = failures;
  if (firstFailure && failures.length === results.length) throw firstFailure.reason;
  for (const failure of failures) console.error(failure.reason);
  return { removed: results.length - failures.length, failed: failures.length };
}

export function deleteAccounts(deps: AdminDeps, ids: readonly string[]): Promise<BulkDeleteResult> {
  return removeEach(ids, (id) => deps.accounts.remove(id));
}

export function listAllTestimonials(deps: AdminDeps): Promise<Testimonial[]> {
  return deps.testimonials.listAll();
}

export function findTestimonial(deps: AdminDeps, id: string): Promise<Testimonial | null> {
  return deps.testimonials.findById(id);
}

export function saveTestimonial(deps: AdminDeps, id: string | null, raw: unknown): Promise<Testimonial> {
  const data = parseOrThrow(testimonialDataSchema, raw);
  return id ? deps.testimonials.update(id, data) : deps.testimonials.create(data);
}

export function deleteTestimonial(deps: AdminDeps, id: string): Promise<void> {
  return deps.testimonials.remove(id);
}

/** Grava a ordem da faixa do site: o primeiro id aparece primeiro. */
export function reorderTestimonials(deps: AdminDeps, ids: readonly string[]): Promise<void> {
  return deps.testimonials.reorder([...ids]);
}

export function listOrders(deps: AdminDeps): Promise<Order[]> {
  return deps.orders.listAll();
}

/** Pedido de quem comprou a conta (ou reservou e ainda vai pagar). Null quando ninguém comprou. */
export async function findAccountBuyer(deps: AdminDeps, accountId: string): Promise<Order | null> {
  return buyerOrderOf(await deps.orders.listAll(), accountId);
}

export async function changeOrderStatus(deps: AdminDeps, order: Order, status: OrderStatus): Promise<void> {
  if (!nextStatusesOf(order).includes(status)) throw new InvalidTransitionError();
  await deps.orders.updateStatus(order.code, status);
}

/** O Jota viu o Pix na conta. Só vale para a parte em Pix ainda aberta de um pedido esperando pagamento. */
export async function confirmPixPayment(deps: AdminDeps, order: Order, paymentId: string): Promise<void> {
  const part = order.payments.find((payment) => payment.id === paymentId);
  if (!part || part.method !== "pix" || part.status !== "pending" || order.status !== "awaiting_payment") {
    throw new InvalidTransitionError();
  }
  await deps.orders.confirmPixPayment(paymentId);
}

/** O Jota devolveu o dinheiro (ou resolveu com o cliente) de um pagamento que caiu em pedido cancelado. */
export async function markOrderRefunded(deps: AdminDeps, order: Order): Promise<void> {
  if (!needsRefund(order)) throw new InvalidTransitionError();
  await deps.orders.markRefunded(order.code);
}

/**
 * "Reembolsar" uma venda paga ou entregue (uma conta por vez; no carrinho, a conta deste pedido). O pedido segue
 * pago/entregue. Em dinheiro, o valor vira despesa "Reembolsos"; em saldo, vira um cupom para a próxima compra e só
 * desconta o lucro quando for usado. Nos dois casos o lucro desconta o valor uma vez só.
 */
export async function refundOrder(deps: AdminDeps, order: Order, raw: unknown): Promise<OrderRefundResult> {
  if (!canRefund(order)) throw new InvalidTransitionError();
  const refund = parseOrThrow(orderRefundSchema(maxRefundOf(order)), raw);
  return deps.orders.refund(order.code, refund);
}

/** "Conta banida" numa venda paga ou entregue: comissão travada e cliente atendido com dinheiro, saldo ou outra conta. */
export async function reportBannedAccount(deps: AdminDeps, order: Order, raw: unknown): Promise<OrderBanResult> {
  if (!canReportBan(order)) throw new InvalidTransitionError();
  return deps.orders.reportBan(order.code, parseOrThrow(orderBanSchema(maxRefundOf(order)), raw));
}

export async function listCustomers(deps: AdminDeps): Promise<CustomerSummary[]> {
  const [orders, records, revenues, hidden, wallets] = await Promise.all([
    deps.orders.listAll(),
    deps.customers.listAll(),
    deps.revenues.listAll(),
    deps.customers.listHidden(),
    deps.customers.listLoyaltyWallets(),
  ]);
  return withLoyalty(withoutHidden(groupCustomers(orders, records, revenues), hidden), wallets);
}

/** Ficha de um cliente: a da lista, com o CPF/CNPJ dos pedidos dele (aberto só aqui, não na lista toda). */
export async function findCustomer(deps: AdminDeps, key: string): Promise<CustomerSummary | null> {
  const customer = (await listCustomers(deps)).find((item) => item.key === key);
  if (!customer || customer.record) return customer ?? null;
  const documents = await deps.orders.documentsOf(customer.orders.map((order) => order.code));
  return withCheckoutDocuments(customer, documents);
}

/** Só os cadastros feitos à mão, em ordem de nome (para escolher numa lista). */
export async function listCustomerRecords(deps: AdminDeps): Promise<CustomerRecord[]> {
  const records = await deps.customers.listAll();
  return [...records].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export function findCustomerRecord(deps: AdminDeps, id: string): Promise<CustomerRecord | null> {
  return deps.customers.findById(id);
}

export function saveCustomerRecord(deps: AdminDeps, id: string | null, raw: unknown): Promise<CustomerRecord> {
  const data = parseOrThrow(customerRecordSchema, raw);
  return id ? deps.customers.update(id, data) : deps.customers.create(data);
}

export function deleteCustomerRecord(deps: AdminDeps, id: string): Promise<void> {
  return deps.customers.remove(id);
}

/**
 * Apaga a ficha dos clientes escolhidos: o cadastro manual é apagado e quem tem pedido sai da lista
 * (os pedidos ficam, porque o Financeiro e a garantia dependem deles).
 */
export async function deleteCustomers(deps: AdminDeps, customers: readonly CustomerSummary[]): Promise<BulkDeleteResult> {
  const withOrders = customers.filter((customer) => customer.orders.length > 0).map((customer) => customer.key);
  if (withOrders.length > 0) await deps.customers.hide(withOrders);
  const recordIds = customers.flatMap((customer) => (customer.record ? [customer.record.id] : []));
  if (recordIds.length === 0) return { removed: customers.length, failed: 0 };
  const records = await removeEach(recordIds, (id) => deps.customers.remove(id));
  return { removed: customers.length - records.failed, failed: records.failed };
}

export function listLeads(deps: AdminDeps): Promise<Lead[]> {
  return deps.leads.listAll();
}

export function findLead(deps: AdminDeps, id: string): Promise<Lead | null> {
  return deps.leads.findById(id);
}

export function saveLead(deps: AdminDeps, id: string | null, raw: unknown): Promise<Lead> {
  const data = parseOrThrow(leadDataSchema, raw);
  return id ? deps.leads.update(id, data) : deps.leads.create(data);
}

export function moveLead(deps: AdminDeps, id: string, stage: LeadStage): Promise<void> {
  return deps.leads.moveToStage(id, stage);
}

export function findAccountReleaseCode(deps: AdminDeps, accountId: string): Promise<string | null> {
  return deps.releaseLinks.find(accountId);
}

export function renewAccountReleaseCode(deps: AdminDeps, accountId: string): Promise<string> {
  return deps.releaseLinks.renew(accountId);
}

export function revokeAccountReleaseCode(deps: AdminDeps, accountId: string): Promise<void> {
  return deps.releaseLinks.revoke(accountId);
}

export async function getCrmStageOrder(deps: AdminDeps): Promise<LeadStage[]> {
  const saved = await deps.preferences.get("crm_stage_order");
  return normalizeStageOrder(Array.isArray(saved) ? saved : null);
}

export async function saveCrmStageOrder(deps: AdminDeps, order: readonly LeadStage[]): Promise<LeadStage[]> {
  const normalized = normalizeStageOrder(order);
  await deps.preferences.set("crm_stage_order", normalized);
  return normalized;
}

/** Aparelho usado na entrega quando a ficha da conta não tem um marcado. Nulo: a linha do aparelho sai da mensagem. */
export async function getDefaultAccountDevice(deps: AdminDeps): Promise<AccountDevice | null> {
  const saved = await deps.preferences.get("default_account_device");
  return isAccountDevice(saved) ? saved : null;
}

export async function saveDefaultAccountDevice(deps: AdminDeps, device: AccountDevice | null): Promise<AccountDevice | null> {
  const parsed = parseOrThrow(accountDeviceSchema, device);
  await deps.preferences.set("default_account_device", parsed);
  return parsed;
}

export function deleteLead(deps: AdminDeps, id: string): Promise<void> {
  return deps.leads.remove(id);
}

export function getMessageTemplates(deps: AdminDeps): Promise<MessageTemplates> {
  return deps.templates.getAll();
}

export function saveMessageTemplates(deps: AdminDeps, raw: unknown): Promise<MessageTemplates> {
  return deps.templates.save(parseOrThrow(messageTemplatesSchema, raw));
}

/** Troca só a mensagem padrão de entrega ("Conta entregue"), mantendo as outras como estão. */
export async function saveDefaultDeliveryMessage(deps: AdminDeps, body: unknown): Promise<MessageTemplates> {
  const current = await deps.templates.getAll();
  return saveMessageTemplates(deps, { ...current, order_delivered: body });
}

export function getWhatsAppSettings(deps: AdminDeps): Promise<WhatsAppSettings> {
  return deps.whatsapp.getSettings();
}

export function setWhatsAppAutoDelivery(deps: AdminDeps, enabled: boolean): Promise<WhatsAppSettings> {
  return deps.whatsapp.setAutoDelivery(enabled);
}

const followUpsSchema = z.object({
  paymentReminder: z.boolean(),
  reminderMinutes: z.union(REMINDER_MINUTE_OPTIONS.map((value) => z.literal(value))),
  afterSale: z.boolean(),
  afterSaleDays: z.union(AFTER_SALE_DAY_OPTIONS.map((value) => z.literal(value))),
});

export function saveWhatsAppFollowUps(deps: AdminDeps, followUps: WhatsAppFollowUps): Promise<WhatsAppSettings> {
  return deps.whatsapp.saveFollowUps(followUpsSchema.parse(followUps));
}

export const getWhatsAppReport = (deps: AdminDeps, days: ReportPeriod): Promise<WhatsAppReport> => deps.whatsapp.getReport(days);

export const WHATSAPP_LOG_LIMIT = 40;

export function listWhatsAppMessages(deps: AdminDeps): Promise<WhatsAppMessage[]> {
  return deps.whatsapp.listMessages(WHATSAPP_LOG_LIMIT);
}

export const getWhatsAppAi = (deps: AdminDeps): Promise<WhatsAppAiSettings> => deps.whatsapp.getAiSettings();

export const saveWhatsAppAi = (deps: AdminDeps, settings: WhatsAppAiSettings): Promise<WhatsAppAiSettings> =>
  deps.whatsapp.saveAiSettings(settings);

export const setWhatsAppAiEnabled = (deps: AdminDeps, enabled: boolean): Promise<WhatsAppAiSettings> => deps.whatsapp.setAiEnabled(enabled);

export const listWhatsAppFlows = (deps: AdminDeps): Promise<WhatsAppFlow[]> => deps.whatsapp.listFlows();

export const saveWhatsAppFlow = (deps: AdminDeps, flow: WhatsAppFlowDraft): Promise<WhatsAppFlow> => deps.whatsapp.saveFlow(flow);

export const deleteWhatsAppFlow = (deps: AdminDeps, id: string): Promise<void> => deps.whatsapp.deleteFlow(id);

export const listWhatsAppFaq = (deps: AdminDeps): Promise<WhatsAppFaq[]> => deps.whatsapp.listFaq();

export const saveWhatsAppFaq = (deps: AdminDeps, items: readonly WhatsAppFaqDraft[]): Promise<WhatsAppFaq[]> => deps.whatsapp.saveFaq(items);

/** Configuração e perguntas salvas juntas: a IA lê as duas. */
export async function saveWhatsAppAiSetup(
  deps: AdminDeps,
  settings: WhatsAppAiSettings,
  faq: readonly WhatsAppFaqDraft[],
): Promise<{ settings: WhatsAppAiSettings; faq: WhatsAppFaq[] }> {
  const saved = await deps.whatsapp.saveAiSettings(settings);
  return { settings: saved, faq: await deps.whatsapp.saveFaq(faq) };
}

export const simulateWhatsAppAi = (
  deps: AdminDeps,
  history: readonly SimulatorTurn[],
  draft: AiDraft | null,
  flowTest?: FlowTestDraft,
): Promise<SimulatorReply> => deps.whatsapp.simulate(history, draft, flowTest);

export const listWhatsAppContacts = (deps: AdminDeps): Promise<WhatsAppContact[]> => deps.whatsapp.listContacts();

export const listWhatsAppChat = (deps: AdminDeps, contactId: string): Promise<WhatsAppChatMessage[]> => deps.whatsapp.listChat(contactId);

export const setWhatsAppHandler = (deps: AdminDeps, contactId: string, handler: WhatsAppHandler): Promise<void> =>
  deps.whatsapp.setHandler(contactId, handler);

export const setWhatsAppContactKind = (deps: AdminDeps, contactId: string, kind: WhatsAppContactKind): Promise<void> =>
  deps.whatsapp.setContactKind(contactId, kind);

export const markWhatsAppRead = (deps: AdminDeps, contactId: string): Promise<void> => deps.whatsapp.markRead(contactId);

export const sendWhatsAppReply = (deps: AdminDeps, contactId: string, text: string): Promise<void> => deps.whatsapp.sendReply(contactId, text);

export const simulateWhatsAppInbound = (
  deps: AdminDeps,
  phone: string,
  name: string | null,
  text: string,
): Promise<{ contactId: string; outcome: InboundOutcome }> => deps.whatsapp.simulateInbound(phone, name, text);

export function listDeliveryMessages(deps: AdminDeps): Promise<DeliveryMessage[]> {
  return deps.deliveryMessages.listAll();
}

/** Nova mensagem salva, ou troca o texto de uma que já existe (com `id`). */
export async function saveDeliveryMessage(deps: AdminDeps, id: string | null, raw: unknown): Promise<DeliveryMessage> {
  const data = parseOrThrow(deliveryMessageSchema, raw);
  if (id) return deps.deliveryMessages.update(id, data);
  const saved = await deps.deliveryMessages.listAll();
  if (saved.length >= MAX_SAVED_DELIVERY_MESSAGES) throw new TooManyDeliveryMessagesError(MAX_SAVED_DELIVERY_MESSAGES);
  return deps.deliveryMessages.create(data);
}

export function deleteDeliveryMessage(deps: AdminDeps, id: string): Promise<void> {
  return deps.deliveryMessages.remove(id);
}

export interface FinanceData {
  orders: Order[];
  revenues: Revenue[];
  expenses: Expense[];
}

/** Tudo que o Financeiro precisa; o recorte por período é feito na tela, sem buscar de novo. */
export async function loadFinance(deps: AdminDeps): Promise<FinanceData> {
  const [orders, revenues, expenses] = await Promise.all([
    deps.orders.listAll(),
    deps.revenues.listAll(),
    deps.expenses.listAll(),
  ]);
  return { orders, revenues, expenses };
}

/** Gastos e ganhos de uma conta, para a seção da ficha dela. */
export async function loadAccountBalance(deps: AdminDeps, accountId: string): Promise<AccountBalance> {
  return accountBalanceOf(accountId, await loadFinance(deps));
}

export function findRevenue(deps: AdminDeps, id: string): Promise<Revenue | null> {
  return deps.revenues.findById(id);
}

export function saveRevenue(deps: AdminDeps, id: string | null, raw: unknown): Promise<Revenue> {
  const data = parseOrThrow(revenueDataSchema, raw);
  return id ? deps.revenues.update(id, data) : deps.revenues.create(data);
}

export function deleteRevenue(deps: AdminDeps, id: string): Promise<void> {
  return deps.revenues.remove(id);
}

export function findExpense(deps: AdminDeps, id: string): Promise<Expense | null> {
  return deps.expenses.findById(id);
}

export function saveExpense(deps: AdminDeps, id: string | null, raw: unknown): Promise<Expense> {
  const data = parseOrThrow(expenseDataSchema, raw);
  return id ? deps.expenses.update(id, data) : deps.expenses.create(data);
}

/** Gasto lançado pela ficha da conta: só o valor e o dia; vira despesa ligada à conta. */
export function logAccountExpense(deps: AdminDeps, account: Pick<Account, "id" | "handle">, amount: Cents, date: string): Promise<Expense> {
  return saveExpense(deps, null, {
    description: `Gasto da conta ${account.handle}`,
    category: ACCOUNT_EXPENSE_CATEGORY,
    amount,
    date,
    supplier: null,
    paymentMethod: null,
    accountId: account.id,
    notes: null,
  });
}

export function deleteExpense(deps: AdminDeps, id: string): Promise<void> {
  return deps.expenses.remove(id);
}

/** Tudo o que o dashboard precisa, carregado uma vez: o filtro de período recalcula sem buscar de novo. */
export async function loadDashboardSource(deps: AdminDeps): Promise<DashboardSource> {
  const [orders, expenses, revenues, accounts, leads, partners, customers, stockAlerts] = await Promise.all([
    deps.orders.listAll(),
    deps.expenses.listAll(),
    deps.revenues.listAll(),
    deps.accounts.listAll(),
    deps.leads.listAll(),
    deps.partners.listAll(),
    deps.customers.listAll(),
    deps.stockAlerts.listAll(),
  ]);
  return { orders, expenses, revenues, accounts, leads, partners, customers, stockAlerts };
}

export interface FinalizedSalesData {
  sales: Order[];
  guaranteeDays: number;
}

/** Pedidos entregues e o prazo de garantia atual, para mostrar quem ainda está coberto. */
export interface OrdersBoardData {
  orders: Order[];
  /** Separa entregue (garantia valendo) de finalizado (garantia encerrada). */
  guaranteeDays: number;
}

export async function loadOrdersBoard(deps: AdminDeps): Promise<OrdersBoardData> {
  const [orders, settings] = await Promise.all([listOrders(deps), deps.settings.get()]);
  return { orders, guaranteeDays: settings.guaranteeDays };
}

export async function loadFinalizedSales(deps: AdminDeps): Promise<FinalizedSalesData> {
  const [orders, settings] = await Promise.all([deps.orders.listAll(), deps.settings.get()]);
  return { sales: finalizedSales(orders), guaranteeDays: settings.guaranteeDays };
}

export function listPartners(deps: AdminDeps): Promise<Partner[]> {
  return deps.partners.listAll();
}

export async function listPartnerSummaries(deps: AdminDeps): Promise<PartnerSummary[]> {
  const [partners, accounts, orders, records, revenues] = await Promise.all([
    deps.partners.listAll(),
    deps.accounts.listAll(),
    deps.orders.listAll(),
    deps.customers.listAll(),
    deps.revenues.listAll(),
  ]);
  return summarizePartners(partners, accounts, orders, groupCustomers(orders, records, revenues));
}

/** Parceiro com as contas, vendas e indicações dele; nulo quando não existe. */
export async function findPartnerSummary(deps: AdminDeps, id: string): Promise<PartnerSummary | null> {
  // A indicação é ligada comparando o nome com todos os parceiros, então o resumo sai da lista inteira.
  const summaries = await listPartnerSummaries(deps);
  return summaries.find((summary) => summary.partner.id === id) ?? null;
}

export function savePartner(deps: AdminDeps, id: string | null, raw: unknown): Promise<Partner> {
  const data = parseOrThrow(partnerDataSchema, raw);
  return id ? deps.partners.update(id, data) : deps.partners.create(data);
}

/** "Já paguei": registra um pagamento de indicação, só se o parceiro tiver um completo esperando. */
export async function markReferralPayoutPaid(deps: AdminDeps, id: string): Promise<Partner> {
  const summary = await findPartnerSummary(deps, id);
  if (!summary) throw new PartnerNotFoundError();
  if (summary.payoutsDue === 0) throw new NoReferralPayoutDueError();
  return deps.partners.addPaidReferralPoints(id, REFERRAL_PAYOUT_POINTS);
}

export function deletePartner(deps: AdminDeps, id: string): Promise<void> {
  return deps.partners.remove(id);
}

export function deletePartners(deps: AdminDeps, ids: readonly string[]): Promise<BulkDeleteResult> {
  return removeEach(ids, (id) => deps.partners.remove(id));
}

export function listEmailAccounts(deps: AdminDeps): Promise<EmailAccountListItem[]> {
  return deps.emailAccounts.listAll();
}

export function findEmailAccount(deps: AdminDeps, id: string): Promise<EmailAccount | null> {
  return deps.emailAccounts.findById(id);
}

export function saveEmailAccount(deps: AdminDeps, id: string | null, raw: unknown): Promise<EmailAccount> {
  const data = parseOrThrow(emailAccountDataSchema, raw);
  return id ? deps.emailAccounts.update(id, data) : deps.emailAccounts.create(data);
}

export interface CouponSummary {
  coupon: Coupon;
  /** Desconto dado nos pedidos não cancelados com o cupom. */
  discountGiven: number;
}

/**
 * Pix do C6 que ninguém conferiu: o cliente pagou pelo QR e fechou a página antes da conferência, e o aviso do C6
 * não chegou. Pergunta ao C6 por cada parte Pix ainda pendente com cobrança criada e devolve os pedidos que ficaram pagos.
 */
export async function reconcilePendingPix(deps: AdminDeps, payments: Pick<PaymentGateway, "checkPixPayment">, now: Date = new Date()): Promise<string[]> {
  const orders = await deps.orders.listAll();
  const pending = orders
    .filter((order) => order.status === "awaiting_payment" && !isReservationExpired(order, now))
    .flatMap((order) =>
      order.payments.filter((part) => part.method === "pix" && part.status === "pending" && part.pixCode).map((part) => ({ code: order.code, paymentId: part.id })),
    );
  const results = await Promise.all(pending.map(async ({ code, paymentId }) => ((await payments.checkPixPayment(code, paymentId)) ? code : null)));
  return [...new Set(results.filter((code): code is string => code !== null))];
}

export interface StockAlertsBoard {
  alerts: StockAlert[];
  accounts: Account[];
}

/** Lista de espera com o estoque, para mostrar quem já pode ser avisado. */
export async function loadStockAlertsBoard(deps: AdminDeps): Promise<StockAlertsBoard> {
  const [alerts, accounts] = await Promise.all([deps.stockAlerts.listAll(), deps.accounts.listAll()]);
  return { alerts, accounts };
}

export function setStockAlertNotified(deps: AdminDeps, id: string, notified: boolean): Promise<void> {
  return deps.stockAlerts.setNotified(id, notified);
}

export function removeStockAlert(deps: AdminDeps, id: string): Promise<void> {
  return deps.stockAlerts.remove(id);
}

/** Cupons com o quanto cada um já tirou dos pedidos (cancelados não contam). */
export async function listCouponSummaries(deps: AdminDeps): Promise<CouponSummary[]> {
  const [coupons, orders] = await Promise.all([deps.coupons.listAll(), deps.orders.listAll()]);
  const given = new Map<string, number>();
  for (const order of orders) {
    if (!order.couponCode || order.status === "canceled") continue;
    given.set(order.couponCode, (given.get(order.couponCode) ?? 0) + order.discount);
  }
  return coupons.map((coupon) => ({ coupon, discountGiven: given.get(coupon.code) ?? 0 }));
}

export async function listAccountCountries(deps: AdminDeps): Promise<Country[]> {
  return sortCountries(await deps.countries.list());
}

/** País novo criado direto na ficha da conta. */
export function createCountry(deps: AdminDeps, rawName: unknown): Promise<Country> {
  return deps.countries.create(parseOrThrow(countryNameField, rawName));
}

export function findCoupon(deps: AdminDeps, id: string): Promise<Coupon | null> {
  return deps.coupons.findById(id);
}

/** `affiliateCoupon`: cupom de afiliado, que aceita 0% (o banco confere de novo). */
export function saveCoupon(deps: AdminDeps, id: string | null, raw: unknown, affiliateCoupon = false): Promise<Coupon> {
  const data = parseOrThrow(couponDataSchemaFor(affiliateCoupon), raw);
  return id ? deps.coupons.update(id, data) : deps.coupons.create(data);
}

export function deleteCoupon(deps: AdminDeps, id: string): Promise<void> {
  return deps.coupons.remove(id);
}

/** Login da conta (e-mail e senha), guardado na aba E-mails e ligado a ela. */
export async function findAccountAccess(deps: AdminDeps, accountId: string): Promise<AccountAccess | null> {
  return accessOf(await deps.emailAccounts.findByAccountId(accountId));
}

/** Usuário e senha do perfil na rede. */
export function findProfileLogin(deps: AdminDeps, accountId: string): Promise<ProfileLogin | null> {
  return deps.profileLogins.findByAccountId(accountId);
}

/** Usuário, senha e códigos reserva do perfil na ficha da conta. Tudo vazio apaga o que estava anotado. */
export async function saveProfileLogin(deps: AdminDeps, accountId: string, raw: unknown): Promise<ProfileLogin | null> {
  const login = parseOrThrow(profileLoginSchema, raw);
  if (!hasProfileLogin(login)) {
    await deps.profileLogins.remove(accountId);
    return null;
  }
  return deps.profileLogins.save(accountId, login);
}

/** Tudo que vai na mensagem de entrega: e-mail da conta com a senha dele e o login do perfil. */
export async function findDeliveryLogin(deps: AdminDeps, accountId: string): Promise<DeliveryLogin> {
  const [email, profile] = await Promise.all([findAccountAccess(deps, accountId), findProfileLogin(deps, accountId)]);
  return { email, profile };
}

/**
 * Salva o login preenchido na ficha da conta como um e-mail da aba E-mails, ligado à conta.
 * Já ligado: troca e-mail e senha. Já salvo sem ligação: liga. Novo: cria, com "Onde usa" apontando para a conta.
 * E-mail vazio desliga o que estava ligado, sem apagar da aba E-mails.
 */
export async function saveAccountAccess(deps: AdminDeps, account: Pick<Account, "id" | "handle" | "platform">, raw: unknown): Promise<AccountAccess | null> {
  const { email, password, device } = parseOrThrow(accountAccessSchema, raw);
  const linked = await deps.emailAccounts.findByAccountId(account.id);
  if (!email) {
    if (linked) await deps.emailAccounts.update(linked.id, { ...withoutMeta(linked), accountId: null });
    return null;
  }
  if (linked) return accessOf(await deps.emailAccounts.update(linked.id, { ...withoutMeta(linked), email, password, device }));
  const existing = await deps.emailAccounts.findByEmail(email);
  if (existing) return accessOf(await deps.emailAccounts.update(existing.id, { ...withoutMeta(existing), accountId: account.id, password, device }));
  return accessOf(
    await deps.emailAccounts.create({
      email,
      password,
      usedFor: `${PLATFORM_LABEL[account.platform]} ${account.handle}`,
      device,
      recoveryEmail: null,
      recoveryPhone: null,
      accountId: account.id,
      notes: null,
    }),
  );
}

const withoutMeta = ({ id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...data }: EmailAccount) => data;

export function deleteEmailAccount(deps: AdminDeps, id: string): Promise<void> {
  return deps.emailAccounts.remove(id);
}

export function listAdminUsers(deps: AdminDeps): Promise<AdminUser[]> {
  return deps.users.listAll();
}

export function createAdminUser(deps: AdminDeps, raw: unknown): Promise<AdminUser> {
  return deps.users.create(parseOrThrow(newAdminUserSchema, raw));
}

/** Ninguém muda o próprio acesso pelo painel; o banco confere de novo e também impede ficar sem admin. */
export function setAdminUserAccess(deps: AdminDeps, user: AdminUser, currentEmail: string, raw: unknown): Promise<void> {
  if (sameEmail(user.email, currentEmail)) throw new CannotChangeAccessError("self");
  if (user.role === "developer") throw new CannotChangeAccessError("developer");
  return deps.users.setAccess(user.id, parseOrThrow(adminUserAccessSchema, raw));
}

/** Ninguém tira o próprio acesso e o sistema nunca fica sem admin (ajudante sai sempre). O servidor confere de novo. */
export async function removeAdminUser(deps: AdminDeps, user: AdminUser, currentEmail: string): Promise<void> {
  if (sameEmail(user.email, currentEmail)) throw new CannotRemoveAdminUserError("self");
  const users = await deps.users.listAll();
  if (user.role === "admin" && users.filter((item) => item.role === "admin").length <= 1) throw new CannotRemoveAdminUserError("last");
  await deps.users.remove(user.id);
}

export function lookupAccountProfile(deps: AdminDeps, url: string): Promise<ProfileLookup> {
  return deps.profiles.lookup(url.trim());
}

/** Fora do link de redefinição, a troca pede a senha atual: um aparelho esquecido logado não basta. */
export async function changePassword(deps: AdminDeps, raw: unknown, session: AdminSession): Promise<void> {
  const { currentPassword, password } = parseOrThrow(changePasswordSchema, raw);
  if (!session.recoveringPassword) {
    if (!currentPassword) {
      throw new ValidationError("Informe a senha atual.", { currentPassword: "Informe a senha atual." });
    }
    await deps.auth.verifyPassword(session.email, currentPassword);
  }
  await deps.auth.changePassword(password);
}

export function updateProfile(deps: AdminDeps, raw: unknown, emailRedirectTo: string): Promise<ProfileUpdateResult> {
  return deps.auth.updateProfile(parseOrThrow(profileSchema, raw), emailRedirectTo);
}

/** Troca a própria foto de perfil; nulo tira a foto. */
export function updateAvatar(deps: AdminDeps, image: PreparedImage | null): Promise<void> {
  return deps.auth.updateAvatar(image);
}

export function getMfaFactorId(deps: AdminDeps): Promise<string | null> {
  return deps.auth.getMfaFactorId();
}

export function startMfaEnrollment(deps: AdminDeps): Promise<MfaEnrollment> {
  return deps.auth.startMfaEnrollment();
}

export function confirmMfaEnrollment(deps: AdminDeps, factorId: string, raw: unknown): Promise<void> {
  const { code } = parseOrThrow(mfaCodeSchema, raw);
  return deps.auth.confirmMfaEnrollment(factorId, code);
}

export function disableMfa(deps: AdminDeps, factorId: string): Promise<void> {
  return deps.auth.disableMfa(factorId);
}

/** O link do e-mail entra logado em Configurações, onde a senha nova é definida. */
export function requestPasswordReset(deps: AdminDeps, raw: unknown, redirectTo: string): Promise<void> {
  const { email } = parseOrThrow(passwordResetSchema, raw);
  return deps.auth.requestPasswordReset(email, redirectTo);
}

export function getStoreSettings(deps: AdminDeps): Promise<StoreSettings> {
  return deps.settings.get();
}

export function saveStoreSettings(deps: AdminDeps, raw: unknown): Promise<StoreSettings> {
  return deps.settings.save(parseOrThrow(storeSettingsSchema, raw));
}

export function getSoldTotal(deps: AdminDeps): Promise<number> {
  return deps.settings.soldTotal();
}

export function setSoldTotal(deps: AdminDeps, raw: unknown): Promise<number> {
  return deps.settings.setSoldTotal(parseOrThrow(soldTotalSchema, raw));
}

export { getSiteContent, getTagColors, getTagMessages } from "./use-cases";

/** Salva (ou tira, com cor nula) a cor de uma tag. Vale na hora para todas as contas que usam a tag. */
export async function saveTagColor(deps: AdminDeps, raw: unknown): Promise<void> {
  const { key, color } = parseOrThrow(tagColorSchema, raw);
  await deps.tagColors.set(key, color);
}

/** Salva (ou tira, com mensagem vazia) a mensagem de uma tag na descrição. Vale para todas as contas com a tag. */
export async function saveTagMessage(deps: AdminDeps, raw: unknown): Promise<string | null> {
  const { key, message } = parseOrThrow(tagMessageSchema, raw);
  await deps.tagMessages.set(key, message);
  return message;
}

export async function saveSiteContent(deps: AdminDeps, raw: unknown): Promise<SiteContent> {
  const content = parseOrThrow(siteContentSchema, raw);
  await deps.siteContent.save(content);
  return content;
}

export { loadLegalLibrary as getLegalLibrary } from "./legal-documents";

/** Publica os Termos e a Política: só o documento que mudou ganha versão nova. */
export async function publishLegalDocuments(deps: AdminDeps, raw: unknown): Promise<void> {
  await deps.legal.publish(parseOrThrow(legalPublishSchema, raw));
}

export function uploadImage(deps: AdminDeps, image: PreparedImage, folder: MediaFolder): Promise<UploadedImage> {
  return deps.images.upload(image, folder);
}

/** Vídeo do celular do topo: confere o arquivo, sobe o vídeo e depois a capa, que vai junto com as imagens do site. */
export async function uploadSiteVideo(deps: AdminDeps, video: PreparedVideo): Promise<SiteVideo> {
  const check = checkSiteVideo(video.file);
  if (!check.ok) throw new SiteVideoError(check.problem);
  const { url } = await deps.videos.upload(video.file, check.type);
  const poster = video.poster ? await deps.images.upload(video.poster, "site") : null;
  return { url, posterUrl: poster?.url ?? "" };
}

export function listPricingRules(deps: AdminDeps): Promise<AccountPricingRule[]> {
  return deps.pricingRules.listAll().then(sortPricingRules);
}

/** Cria (id nulo) ou altera uma faixa da tabela de preços. Recusa faixa repetida (mesmo tipo e mesmo mínimo). */
export async function savePricingRule(deps: AdminDeps, id: string | null, raw: unknown): Promise<AccountPricingRule> {
  const data = parseOrThrow(accountPricingRuleSchema, raw);
  const current = await deps.pricingRules.listAll();
  if (hasDuplicateTier(current, data, id)) {
    const { message } = new PricingTierTakenError();
    throw new ValidationError(message, { minFollowers: message });
  }
  return id ? deps.pricingRules.update(id, data) : deps.pricingRules.create(data);
}

/** Liga ou desliga uma faixa sem mexer no resto. */
export function setPricingRuleActive(deps: AdminDeps, rule: AccountPricingRule, active: boolean): Promise<AccountPricingRule> {
  const { category, minFollowers, price } = rule;
  return deps.pricingRules.update(rule.id, { category, minFollowers, price, active });
}

export function removePricingRule(deps: AdminDeps, id: string): Promise<void> {
  return deps.pricingRules.remove(id);
}
