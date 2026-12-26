import type { ReactionEmoji } from "@/domain/reaction";
import type { Coupon, CouponData, CouponPreview } from "@/domain/coupon";
import type { WhatsAppFlow, WhatsAppFlowDraft } from "@/domain/whatsapp-flow";
import type { Country } from "@/domain/country";
import type { Account, AccountData } from "@/domain/account";
import type { CheckoutHold } from "@/domain/checkout-hold";
import type { AccessProfileUpdate, AccessUser } from "@/domain/access-user";
import type { AdminRole, AdminUser, AdminUserAccess, NewAdminUser, StaffPermission } from "@/domain/admin-user";
import type { CalendarConnection, CalendarEvent, CalendarEventDraft, UpsertResult } from "@/domain/calendar";
import type { CustomerRecord, CustomerRecordData, HiddenCustomer } from "@/domain/customer";
import type { LoyaltyWallet } from "@/domain/loyalty";
import type { LegalConsent } from "@/domain/legal/legal-document";
import type { LegalPublishInput } from "@/domain/legal/legal-editing";
import type { AccountSwap, AccountSwapResult, OutsideSale } from "@/domain/outside-sale";
import type { Expense, ExpenseData, Revenue, RevenueData } from "@/domain/finance";
import type { Lead, LeadData, LeadStage } from "@/domain/lead";
import type { AccountKind } from "@/domain/account-kind";
import type { StockCategory } from "@/domain/stock";
import type { StockAlert, StockAlertData } from "@/domain/stock-alert";
import type { DeveloperShelf, FeedbackStatus, PublicPraise, SiteFeedback, SiteFeedbackData } from "@/domain/site-feedback";
import type { AccountPricingRule, AccountPricingRuleData } from "@/domain/account-pricing";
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
import type { DeliveryMessage, DeliveryMessageData } from "@/domain/delivery-message";
import type { ProfileLogin } from "@/domain/delivery-login";
import type { StoredNotification } from "@/domain/notification";
import type { PushDeviceStatus, PushKind } from "@/domain/push";
import type { Customer, Order, OrderBan, OrderBanResult, OrderRefund, OrderRefundResult, OrderStatus, PaymentMethod } from "@/domain/order";
import type { EmailAccount, EmailAccountData, EmailAccountListItem } from "@/domain/email-account";
import type { Partner, PartnerData } from "@/domain/partner";
import type { Platform } from "@/domain/platform";
import type {
  AnonymizationResult,
  DataRequest,
  DataRequestAnswer,
  DataRequestKind,
  OpenedDataRequest,
  RetentionResult,
  SubjectData,
} from "@/domain/privacy";
import type { SiteContent } from "@/domain/site-content";
import type { SiteVideoType } from "@/domain/site-video";
import type { ProfileLookup } from "@/domain/profile-lookup";
import type { DatabaseUsage, UnusedFile } from "@/domain/storage";
import type { StoreFeatures } from "@/domain/store-features";
import type { StoreSettings } from "@/domain/store-settings";
import type { TagColors } from "@/domain/tag-color";
import type { TagMessages } from "@/domain/tag-message";
import type {
  SupportCannedReply,
  SupportCannedReplyData,
  SupportLabel,
  SupportLabelData,
  SupportNotifyEvent,
  SupportReply,
  SupportStatus,
  SupportPriority,
  SupportSubmitResult,
  SupportTicket,
  SupportTicketData,
  SupportUpload,
} from "@/domain/support-ticket";
import type { Testimonial, TestimonialData } from "@/domain/testimonial";
import type { StickerId } from "@/domain/sticker";
import type { ChatPresence, ChatReads, ChatRole, StaffChatMessage } from "@/domain/staff-chat";
import type { PreorderTier, PreorderTierKey } from "@/domain/preorder";

// ---------------------------------------------------------------------------
// Loja (site público)
// ---------------------------------------------------------------------------

/** "featured" é a ordem da vitrine pedida pelo Jota: Shop ativo, Shop piloto, TikTok monetizado e depois as outras redes. */
export type AccountSort = "featured" | "recent" | "price-asc" | "followers-desc";

export interface AccountFilter {
  query?: string;
  platform?: Platform;
  country?: string;
  minFollowers?: number;
  maxFollowers?: number;
  sort?: AccountSort;
  onlyAvailable?: boolean;
  /** Recorte pelo que a conta tem (Shop, monetização). */
  kind?: AccountKind;
  /** Tipo de estoque escolhido nos cards da vitrine (ex.: só Shop piloto). */
  category?: StockCategory;
}

/** Países que as contas podem ter. A vitrine lê; o painel também cria. */
export interface CountryRepository {
  list(): Promise<Country[]>;
}

export interface AdminCountryRepository extends CountryRepository {
  /** Falha com `CountryTakenError` se o nome (ou o código que sai dele) já existir. */
  create(name: string): Promise<Country>;
}

export interface AccountRepository {
  list(filter: AccountFilter): Promise<Account[]>;
  findBySlug(slug: string): Promise<Account | null>;
  findById(id: string): Promise<Account | null>;
}

/** Link exclusivo de uma conta: o site só pergunta se o código vale para ela. */
export interface AccountReleaseChecker {
  isValid(slug: string, code: string): Promise<boolean>;
}

/** Links exclusivos no painel: um por conta; gerar de novo troca o código. */
export interface AdminAccountReleaseRepository {
  find(accountId: string): Promise<string | null>;
  renew(accountId: string): Promise<string>;
  revoke(accountId: string): Promise<void>;
}

export interface TestimonialRepository {
  listPublished(): Promise<Testimonial[]>;
}

export interface NewOrder {
  /** Uma conta (checkout normal) ou várias (carrinho, um pagamento só). */
  accountIds: string[];
  customer: Customer;
  paymentMethod: PaymentMethod;
  /** Valor do primeiro cartão quando o pagamento é dividido; o resto vai na segunda parte. */
  firstPartCents: number | null;
  /** Cupom digitado; o banco confere e calcula o desconto de novo. */
  couponCode: string | null;
  /** O cliente escolheu guardar o saldo de cashback: o banco não abate nada neste pedido. */
  keepLoyalty: boolean;
  /** Termos de Uso e Política de Privacidade aceitos no checkout; o banco grava como prova. */
  consents: LegalConsent[];
}

/** Encomenda: uma faixa da tabela de preços paga antes de a conta chegar. O banco confere preço, estoque e vagas. */
export interface NewPreorder {
  tier: PreorderTierKey;
  customer: Customer;
  paymentMethod: PaymentMethod;
  firstPartCents: number | null;
  consents: LegalConsent[];
}

export interface PreorderService {
  /** Faixas sem conta no estoque que aceitam encomenda agora; vazio com a encomenda desligada. */
  listOptions(): Promise<PreorderTier[]>;
  place(input: NewPreorder): Promise<Order>;
}

/** Prévia do cupom no checkout: o banco confere e devolve o desconto sobre a soma das contas. */
export interface CouponService {
  preview(code: string, accountIds: string[]): Promise<CouponPreview>;
}

/** Inscrição do site na lista de espera de conta nova. */
export interface StockAlertService {
  subscribe(data: StockAlertData): Promise<void>;
}

export interface AdminStockAlertRepository {
  listAll(): Promise<StockAlert[]>;
  /** Marca como avisado (true) ou devolve para "aguardando" (false). */
  setNotified(id: string, notified: boolean): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Envio da ouvidoria pelo site. */
export interface SiteFeedbackService {
  submit(data: SiteFeedbackData): Promise<void>;
  /** Elogios que o Jota pôs no site, do mais recente para o mais antigo. */
  listPraise(): Promise<PublicPraise[]>;
}

/** Ouvidoria no painel (Pessoas > Ouvidoria). */
export interface AdminSiteFeedbackRepository {
  listAll(): Promise<SiteFeedback[]>;
  setStatus(id: string, status: FeedbackStatus): Promise<void>;
  /** Encaminha a mensagem para a desenvolvedora (true) ou desfaz (false). */
  setForwarded(id: string, forwarded: boolean): Promise<void>;
  /** Põe o elogio no site (true) ou tira (false). */
  setPublished(id: string, published: boolean): Promise<void>;
  /** Liga a mensagem ao chamado que a desenvolvedora abriu. A situação na caixa do Jota (nova, lida, arquivada) não muda. */
  linkTicket(id: string, ticketId: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Arquiva, exclui ou devolve a mensagem só na Ouvidoria da desenvolvedora. */
  setDeveloperShelf(id: string, shelf: DeveloperShelf): Promise<void>;
}

/** Tabela de preços das contas (aba Contas > Tabela de preços). Só o painel lê e grava. */
export interface AdminAccountPricingRepository {
  listAll(): Promise<AccountPricingRule[]>;
  create(data: AccountPricingRuleData): Promise<AccountPricingRule>;
  update(id: string, data: AccountPricingRuleData): Promise<AccountPricingRule>;
  remove(id: string): Promise<void>;
}

export interface AdminCouponRepository {
  listAll(): Promise<Coupon[]>;
  findById(id: string): Promise<Coupon | null>;
  create(data: CouponData): Promise<Coupon>;
  update(id: string, data: CouponData): Promise<Coupon>;
  remove(id: string): Promise<void>;
}

export interface OrderRepository {
  /**
   * Cria o pedido e reserva as contas numa operação só. Falha se alguma já estiver reservada ou vendida, e com
   * `AccountHeldError` se estiver guardada para outra pessoa no checkout. A pré-reserva da própria pessoa vira o pedido.
   * Com várias contas, devolve o pedido principal do carrinho.
   */
  place(input: NewOrder): Promise<Order>;
  findByCode(code: string): Promise<Order | null>;
}

/**
 * Pré-reserva do checkout: as contas ficam guardadas para quem está preenchendo os dados. A pessoa é este navegador
 * (token anônimo), e o prazo, as regras e os limites são do banco.
 */
export interface CheckoutHoldService {
  /** Guarda as contas para esta pessoa, ou devolve o prazo que ela já tinha (não renova). */
  start(accountIds: readonly string[]): Promise<CheckoutHold>;
  /** A pessoa saiu do checkout destas contas: elas ficam livres na hora. */
  release(accountIds: readonly string[]): Promise<void>;
}

/**
 * Meus dados: o titular prova que é dono de um pedido (e-mail ou WhatsApp + código).
 * Os dois métodos devolvem nulo quando contato e código não batem, e falham com
 * `TooManyPrivacyAttemptsError` quando há tentativas demais.
 */
export interface PrivacyService {
  lookup(contact: string, orderCode: string): Promise<SubjectData | null>;
  request(contact: string, orderCode: string, kind: DataRequestKind, details: string | null): Promise<OpenedDataRequest | null>;
}

/** Parâmetros que a InfinitePay põe no endereço de volta, depois do pagamento no cartão. */
export interface CardPaymentReturn {
  /** O id da parte do pedido (mandamos como order_nsu). */
  orderNsu: string;
  transactionNsu: string;
  slug: string;
  receiptUrl: string | null;
}

/** Cobrança no cartão (InfinitePay) e no Pix (C6 Bank). */
export interface PaymentGateway {
  /** Link do checkout de cartão para uma parte do pedido; reaproveita o link já criado. */
  cardCheckoutUrl(orderCode: string, paymentId: string): Promise<string>;
  /** Volta do checkout: confere na InfinitePay e marca a parte como paga. Devolve se ficou paga. */
  confirmCardReturn(payment: CardPaymentReturn): Promise<boolean>;
  /**
   * Copia e cola da cobrança Pix no C6 (reaproveita a já criada). Null quando o C6 não está disponível:
   * aí o site mostra o QR Code estático da chave e o Jota confirma à mão.
   */
  pixChargeCode(orderCode: string, paymentId: string): Promise<string | null>;
  /** Consulta a cobrança Pix no C6 e marca a parte como paga se o Pix caiu. Devolve se ficou paga. */
  checkPixPayment(orderCode: string, paymentId: string): Promise<boolean>;
}

export interface StoreSettingsRepository {
  get(): Promise<StoreSettings>;
  /** Contas vendidas para a home: o total que o Jota informou mais cada venda paga depois disso. */
  soldTotal(): Promise<number>;
}

/** Textos do site como foram salvos (ou nulo, se nunca foram editados). Quem lê junta com o padrão e valida. */
export interface SiteContentRepository {
  load(): Promise<unknown>;
}

/** Cor de fundo de cada tag das contas, pela chave da tag. Tag sem cor salva não aparece. */
export interface TagColorRepository {
  list(): Promise<TagColors>;
}

/** Mensagem de cada tag na descrição da conta, pela chave da tag. Tag sem mensagem salva não aparece. */
export interface TagMessageRepository {
  list(): Promise<TagMessages>;
}

/** Versão mais recente de cada documento legal, como está no banco. Quem lê valida e cai no texto original se precisar. */
export interface LegalDocumentRepository {
  listCurrent(): Promise<unknown[]>;
}

// ---------------------------------------------------------------------------
// Painel administrativo
// ---------------------------------------------------------------------------

export interface AdminSession {
  email: string;
  name: string | null;
  /** Foto de perfil escolhida em Configurações; sem ela, o painel mostra as iniciais. */
  avatarUrl: string | null;
  role: AdminRole;
  /** Áreas liberadas, só no ajudante. */
  permissions: StaffPermission[];
  /** Entrou pelo link de "esqueci a senha": cria a senha nova sem informar a atual. */
  recoveringPassword: boolean;
}

export interface ProfileUpdate {
  name: string;
  email: string;
}

export interface ProfileUpdateResult {
  /** O e-mail novo só vale depois que a pessoa clica no link de confirmação. */
  emailConfirmationPending: boolean;
}

export type AuthState =
  | { status: "signed-out" }
  /** Senha conferida; falta o código do app autenticador (verificação em duas etapas). */
  | { status: "mfa-required" }
  | { status: "signed-in"; session: AdminSession };

export interface MfaEnrollment {
  factorId: string;
  /** QR code (data URL) para ler no app autenticador. Nulo no modo demonstração. */
  qrCode: string | null;
  /** A mesma chave do QR, para digitar à mão. */
  secret: string;
}

export interface AuthService {
  getState(): Promise<AuthState>;
  /** Devolve "mfa-required" quando a pessoa ligou a verificação em duas etapas. */
  signIn(email: string, password: string): Promise<AuthState>;
  /** Confere o código do app autenticador depois da senha. Falha com `InvalidMfaCodeError`. */
  verifyMfa(code: string): Promise<AdminSession>;
  signOut(): Promise<void>;
  /** Fator do app autenticador já confirmado, ou nulo com a verificação em duas etapas desligada. */
  getMfaFactorId(): Promise<string | null>;
  startMfaEnrollment(): Promise<MfaEnrollment>;
  /** Confirma o cadastro com o primeiro código do app. Falha com `InvalidMfaCodeError`. */
  confirmMfaEnrollment(factorId: string, code: string): Promise<void>;
  disableMfa(factorId: string): Promise<void>;
  /** Confere a senha atual. Falha com `WrongCurrentPasswordError`. */
  verifyPassword(email: string, password: string): Promise<void>;
  changePassword(newPassword: string): Promise<void>;
  requestPasswordReset(email: string, redirectTo: string): Promise<void>;
  updateProfile(update: ProfileUpdate, emailRedirectTo: string): Promise<ProfileUpdateResult>;
  /** Troca a própria foto de perfil; nulo tira a foto e volta para as iniciais. */
  updateAvatar(image: PreparedImage | null): Promise<void>;
  onChange(listener: (state: AuthState) => void): () => void;
}

export interface AdminSiteContentRepository extends SiteContentRepository {
  save(content: SiteContent): Promise<void>;
}

export interface AdminTagColorRepository extends TagColorRepository {
  /** Nula tira a cor: a tag volta ao visual padrão. */
  set(key: string, color: string | null): Promise<void>;
}

export interface AdminTagMessageRepository extends TagMessageRepository {
  /** Nula tira a mensagem: a descrição das contas com a tag volta a ser só a normal. */
  set(key: string, message: string | null): Promise<void>;
}

export interface AdminLegalDocumentRepository extends LegalDocumentRepository {
  /** Publica versão nova de quem mudou. O banco numera, data e guarda o histórico. */
  publish(input: LegalPublishInput): Promise<void>;
}

export interface AdminStoreSettingsRepository extends StoreSettingsRepository {
  save(settings: StoreSettings): Promise<StoreSettings>;
  /** Corrige o contador da home: o total passa a ser este número, e as próximas vendas somam em cima. */
  setSoldTotal(total: number): Promise<number>;
}

/** Recursos opcionais do painel (ver domain/store-features). O site não usa. */
export interface AdminStoreFeatureRepository {
  get(): Promise<StoreFeatures>;
  save(features: StoreFeatures): Promise<StoreFeatures>;
}

export interface AdminAccountRepository {
  listAll(): Promise<Account[]>;
  findById(id: string): Promise<Account | null>;
  create(data: AccountData): Promise<Account>;
  update(id: string, data: AccountData): Promise<Account>;
  remove(id: string): Promise<void>;
  /** Tira a tag criada de todas as contas (e apaga a cor e a mensagem dela). Devolve quantas contas mudaram. */
  deleteTag(tag: string): Promise<number>;
  /** Venda fechada fora do site: a conta vira vendida, o cliente entra na lista e o valor entra no financeiro. */
  sellOutside(sale: OutsideSale): Promise<void>;
  /** Troca a conta de um cliente por outra, sem lançar receita de novo. Devolve quem recebe a conta nova. */
  swap(swap: AccountSwap): Promise<AccountSwapResult>;
  /** Tira a conta banida da observação. Ela continua como vendida. */
  clearBan(id: string): Promise<void>;
}

export interface AdminTestimonialRepository {
  listAll(): Promise<Testimonial[]>;
  findById(id: string): Promise<Testimonial | null>;
  create(data: TestimonialData): Promise<Testimonial>;
  update(id: string, data: TestimonialData): Promise<Testimonial>;
  remove(id: string): Promise<void>;
  /** Grava a ordem de exibição: o primeiro id aparece primeiro no site. */
  reorder(ids: string[]): Promise<void>;
}

export interface AdminOrderRepository {
  /** Sem o CPF/CNPJ (`customer.document` vem nulo): abrir o documento cifrado custa caro em cada pedido. */
  listAll(): Promise<Order[]>;
  /** CPF/CNPJ aberto destes pedidos, só para administrador. Pedido sem documento fica fora do mapa. */
  documentsOf(codes: readonly string[]): Promise<ReadonlyMap<string, string>>;
  updateStatus(code: string, status: OrderStatus): Promise<void>;
  /** O Jota viu o Pix cair na conta. Com todas as partes pagas, o pedido vira "pago". */
  confirmPixPayment(paymentId: string): Promise<void>;
  /** O Jota devolveu o dinheiro de quem pagou depois do cancelamento. */
  markRefunded(code: string): Promise<void>;
  /**
   * Reembolso de venda paga ou entregue: marca o pedido e, com `restock`, devolve a conta para a vitrine (não volta
   * quando outro pedido ativo está com ela). Em dinheiro lança a despesa "Reembolsos"; em saldo cria o cupom de uso
   * único e devolve o código.
   */
  refund(code: string, refund: OrderRefund): Promise<OrderRefundResult>;
  /**
   * "Conta banida": cancela a comissão ainda não paga, tira a conta banida da vitrine e atende o cliente com dinheiro,
   * saldo ou outra conta do estoque. O pedido guarda qual conta foi banida.
   */
  reportBan(code: string, ban: OrderBan): Promise<OrderBanResult>;
}

export interface AdminCustomerRepository {
  listAll(): Promise<CustomerRecord[]>;
  findById(id: string): Promise<CustomerRecord | null>;
  create(data: CustomerRecordData): Promise<CustomerRecord>;
  update(id: string, data: CustomerRecordData): Promise<CustomerRecord>;
  remove(id: string): Promise<void>;
  /** Clientes tirados da lista; os pedidos deles continuam no banco. */
  listHidden(): Promise<HiddenCustomer[]>;
  /** Tira da lista (ou tira de novo, com a data de agora) os clientes destas chaves. */
  hide(keys: readonly string[]): Promise<void>;
  /** Saldo de cashback (cartão fidelidade) de cada cliente que já tem algum, ligado pelos códigos dos pedidos. */
  listLoyaltyWallets(): Promise<LoyaltyWallet[]>;
}

export interface AdminMessageTemplateRepository {
  /** Sempre devolve os cinco modelos: o que não foi salvo vem com o texto padrão. */
  getAll(): Promise<MessageTemplates>;
  save(templates: MessageTemplates): Promise<MessageTemplates>;
}

/** Entrega automática pelo WhatsApp: o liga e desliga e o registro do que saiu (ou sairia, em modo teste). */
export interface AdminWhatsAppRepository {
  getSettings(): Promise<WhatsAppSettings>;
  setAutoDelivery(enabled: boolean): Promise<WhatsAppSettings>;
  saveFollowUps(followUps: WhatsAppFollowUps): Promise<WhatsAppSettings>;
  /** Mais recentes primeiro. */
  listMessages(limit: number): Promise<WhatsAppMessage[]>;
  getReport(days: ReportPeriod): Promise<WhatsAppReport>;

  getAiSettings(): Promise<WhatsAppAiSettings>;
  saveAiSettings(settings: WhatsAppAiSettings): Promise<WhatsAppAiSettings>;
  /** Liga e desliga a IA sem mexer no resto (faixa de status das abas WhatsApp e Automação). */
  setAiEnabled(enabled: boolean): Promise<WhatsAppAiSettings>;
  /** Na ordem em que a IA lê. */
  listFaq(): Promise<WhatsAppFaq[]>;
  /** Substitui a lista inteira, na ordem dada. */
  saveFaq(items: readonly WhatsAppFaqDraft[]): Promise<WhatsAppFaq[]>;
  /** Testa a IA com o rascunho da tela. Nada é gravado nem enviado. */
  /** Testa a IA: com o rascunho da aba IA (null = o que está salvo) e, na aba Fluxos, com o fluxo da tela. */
  simulate(history: readonly SimulatorTurn[], draft: AiDraft | null, flowTest?: FlowTestDraft): Promise<SimulatorReply>;

  /** Conversas, a mais recente primeiro. */
  listContacts(): Promise<WhatsAppContact[]>;
  listChat(contactId: string): Promise<WhatsAppChatMessage[]>;
  setHandler(contactId: string, handler: WhatsAppHandler): Promise<void>;
  setContactKind(contactId: string, kind: WhatsAppContactKind): Promise<void>;
  markRead(contactId: string): Promise<void>;
  /** O Jota responde pelo painel; a conversa passa a ser dele. Falha com `WhatsAppWindowClosedError` fora das 24h. */
  sendReply(contactId: string, text: string): Promise<void>;
  /** Modo teste: finge uma mensagem de cliente e roda o fluxo inteiro. Devolve a conversa criada. */
  simulateInbound(phone: string, name: string | null, text: string): Promise<{ contactId: string; outcome: InboundOutcome }>;
  /** Fluxos de Automação > Fluxos, na ordem em que aparecem. */
  listFlows(): Promise<WhatsAppFlow[]>;
  saveFlow(flow: WhatsAppFlowDraft): Promise<WhatsAppFlow>;
  deleteFlow(id: string): Promise<void>;
}

export const ADMIN_PREFERENCE_KEYS = ["crm_stage_order", "google_calendar", "default_account_device"] as const;
export type AdminPreferenceKey = (typeof ADMIN_PREFERENCE_KEYS)[number];

/** Preferências de tela do painel, guardadas no banco para valer em qualquer aparelho. */
export interface AdminPreferenceRepository {
  get(key: AdminPreferenceKey): Promise<unknown>;
  set(key: AdminPreferenceKey, value: unknown): Promise<void>;
}

export interface AdminExpenseRepository {
  listAll(): Promise<Expense[]>;
  findById(id: string): Promise<Expense | null>;
  create(data: ExpenseData): Promise<Expense>;
  update(id: string, data: ExpenseData): Promise<Expense>;
  remove(id: string): Promise<void>;
}

export interface AdminRevenueRepository {
  listAll(): Promise<Revenue[]>;
  findById(id: string): Promise<Revenue | null>;
  create(data: RevenueData): Promise<Revenue>;
  update(id: string, data: RevenueData): Promise<Revenue>;
  remove(id: string): Promise<void>;
}

export interface AdminLeadRepository {
  listAll(): Promise<Lead[]>;
  findById(id: string): Promise<Lead | null>;
  create(data: LeadData): Promise<Lead>;
  update(id: string, data: LeadData): Promise<Lead>;
  moveToStage(id: string, stage: LeadStage): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface AdminPartnerRepository {
  listAll(): Promise<Partner[]>;
  findById(id: string): Promise<Partner | null>;
  create(data: PartnerData): Promise<Partner>;
  update(id: string, data: PartnerData): Promise<Partner>;
  /** Soma pontos de indicação pagos (o "Já paguei" do Jota). */
  addPaidReferralPoints(id: string, points: number): Promise<Partner>;
  /** As contas do parceiro ficam sem parceiro (viram da loja); vendas e pedidos não mudam. */
  remove(id: string): Promise<void>;
}

/** Mensagens de entrega salvas pelo Jota, além da padrão. */
export interface AdminDeliveryMessageRepository {
  listAll(): Promise<DeliveryMessage[]>;
  create(data: DeliveryMessageData): Promise<DeliveryMessage>;
  update(id: string, data: DeliveryMessageData): Promise<DeliveryMessage>;
  remove(id: string): Promise<void>;
}

/** Usuário e senha do perfil na rede, um por conta do estoque. */
export interface AdminProfileLoginRepository {
  findByAccountId(accountId: string): Promise<ProfileLogin | null>;
  save(accountId: string, login: ProfileLogin): Promise<ProfileLogin>;
  remove(accountId: string): Promise<void>;
}

export interface AdminEmailAccountRepository {
  /** Sem a senha: ela só é aberta pelo findById. */
  listAll(): Promise<EmailAccountListItem[]>;
  findById(id: string): Promise<EmailAccount | null>;
  /** E-mail ligado a uma conta do estoque, com a senha. O mais recente, se houver mais de um. */
  findByAccountId(accountId: string): Promise<EmailAccount | null>;
  /** Para ligar a uma conta um e-mail que já estava salvo sem ligação. */
  findByEmail(email: string): Promise<EmailAccount | null>;
  create(data: EmailAccountData): Promise<EmailAccount>;
  update(id: string, data: EmailAccountData): Promise<EmailAccount>;
  remove(id: string): Promise<void>;
}

/** Solicitações LGPD, anonimização de titular e prazos de retenção. */
export interface AdminPrivacyRepository {
  listRequests(): Promise<DataRequest[]>;
  answer(id: string, answer: DataRequestAnswer): Promise<void>;
  anonymizeSubject(contact: string): Promise<AnonymizationResult>;
  applyRetention(): Promise<RetentionResult>;
}

/** Quem entra no sistema. Criar e remover passam pelo servidor, que confere se quem pede é administrador. */
export interface AdminUserRepository {
  listAll(): Promise<AdminUser[]>;
  create(input: NewAdminUser): Promise<AdminUser>;
  /** Troca entre admin e ajudante e as áreas liberadas. O banco recusa mudar o próprio acesso e ficar sem admin. */
  setAccess(id: string, access: AdminUserAccess): Promise<void>;
  remove(id: string): Promise<void>;
}

/**
 * Chamados de suporte. Quem abre e quem responde é sempre o usuário logado (o banco grava sozinho);
 * a situação só muda pela desenvolvedora, e o banco confere isso também.
 */
/** Ouve o chat em tempo real: quem está com ele aberto, quem digita e quando chegou novidade (mensagem ou leitura). */
export interface StaffChatListener {
  onPresence: (presence: ChatPresence) => void;
  /** Algo mudou no banco: buscar de novo (o aviso não carrega o conteúdo). */
  onActivity: () => void;
}

export interface StaffChatConnection {
  typing: () => void;
  /** Mandou mensagem ou leu: avisa o outro lado para buscar de novo. */
  announceActivity: () => void;
  leave: () => void;
}

/** Chat da Lay com o Jota. O banco confere que só os dois leem e escrevem. */
export interface StaffChatRepository {
  /** Últimas mensagens em ordem de envio, com a última leitura de cada lado. */
  list(): Promise<{ messages: StaffChatMessage[]; reads: ChatReads }>;
  send(body: string, sticker: StickerId | null): Promise<StaffChatMessage>;
  markRead(): Promise<void>;
  /** Troca a reação de quem está logado na mensagem; nulo tira. */
  react(messageId: string, emoji: ReactionEmoji | null): Promise<void>;
  /** Entra no canal em tempo real enquanto o chat está aberto: é isso que faz o Jota aparecer "online" (a desenvolvedora não aparece). */
  connect(role: ChatRole, listener: StaffChatListener): StaffChatConnection;
}

export interface SupportTicketRepository {
  /** Sem endereço dos anexos: a lista só precisa saber quantos são. */
  listAll(): Promise<SupportTicket[]>;
  /**
   * Leve, para o aviso de chamados que roda a cada 20 s: situação, autor e respostas (com quem escreveu), sem
   * reações, anexos, histórico, visualizações, checklist e cutucadas (vêm vazios).
   */
  listForAttention(): Promise<SupportTicket[]>;
  /** Com endereço temporário de cada anexo, para ver na conversa. */
  findById(id: string): Promise<SupportTicket | null>;
  /** Salva o texto e depois sobe os anexos; arquivo que falhar volta em `failedUploads`. */
  open(data: SupportTicketData, uploads: readonly SupportUpload[]): Promise<SupportSubmitResult<SupportTicket>>;
  reply(
    ticketId: string,
    body: string,
    uploads: readonly SupportUpload[],
    replyToId: string | null,
    sticker?: StickerId | null,
  ): Promise<SupportSubmitResult<SupportReply>>;
  changeStatus(ticketId: string, status: SupportStatus): Promise<void>;
  /** Troca a reação de quem está logado numa resposta; nulo tira. */
  react(replyId: string, emoji: ReactionEmoji | null): Promise<void>;
  /** Jota ou a desenvolvedora, em chamado ainda não finalizado. */
  changePriority(ticketId: string, priority: SupportPriority): Promise<void>;
  /** Marca que quem está logado abriu o chamado agora. `notify`: a Lay vendo novidade do Jota avisa no sininho dele. */
  markSeen(ticketId: string, notify: boolean): Promise<void>;
  /** A Lay avisa o Jota no sininho que abriu ou respondeu o chamado (o banco monta o texto). */
  notifyAdmin(ticketId: string, event: SupportNotifyEvent): Promise<void>;
  /** A Lay cobra o Jota num chamado aguardando ele: registra a cobrança e avisa no sininho e no celular. */
  nudgeAdmin(ticketId: string): Promise<void>;
  /** Interno: só a desenvolvedora vê. Só ela muda (o banco confere). */
  setInternal(ticketId: string, internal: boolean): Promise<void>;
  /** O Jota aprova e finaliza um chamado que está aguardando ele (o banco confere papel e situação). */
  approve(ticketId: string): Promise<void>;
  /** O Jota reabre um chamado finalizado há até 7 dias; avisa a desenvolvedora (o banco confere prazo e papel). */
  reopen(ticketId: string): Promise<void>;
  /** Etiquetas em ordem de criação. Criar, mudar, apagar e escolher: só a desenvolvedora (o banco confere). */
  listLabels(): Promise<SupportLabel[]>;
  createLabel(data: SupportLabelData): Promise<SupportLabel>;
  updateLabel(id: string, data: SupportLabelData): Promise<SupportLabel>;
  /** Os chamados com essa etiqueta ficam sem etiqueta. */
  removeLabel(id: string): Promise<void>;
  setLabel(ticketId: string, labelId: string | null): Promise<void>;
  /** Apaga o chamado com conversa, anexos e histórico. Só a desenvolvedora (o banco confere). */
  remove(ticketId: string): Promise<void>;
  /** Chamados juntados neste, com endereço temporário dos anexos, para ver a conversa deles dentro do principal. */
  listMergedInto(ticketId: string): Promise<SupportTicket[]>;
  /** Junta `sourceIds` em `targetId`. Só a desenvolvedora (o banco confere). */
  merge(targetId: string, sourceIds: readonly string[]): Promise<void>;
  /** Solta um chamado juntado: ele volta para a lista como estava. */
  unmerge(ticketId: string): Promise<void>;
  /** Checklist: só a desenvolvedora cria, marca, edita e apaga (o banco confere). Itens entram no fim, na ordem. */
  addChecklistItems(ticketId: string, bodies: readonly string[]): Promise<void>;
  updateChecklistItem(itemId: string, change: { body?: string; done?: boolean }): Promise<void>;
  removeChecklistItem(itemId: string): Promise<void>;
  /** Previsão de entrega (AAAA-MM-DD) ou nula para tirar. Só a desenvolvedora. */
  setDueDate(ticketId: string, dueDate: string | null): Promise<void>;
  /** Marca que já está no ar: avisa o Jota e passa para "Aguardando o Jota". Desmarcar só tira o selo. */
  setReleased(ticketId: string, released: boolean): Promise<void>;
  /** Respostas prontas da desenvolvedora, em ordem alfabética. Só ela vê e mexe (o banco confere). */
  listCannedReplies(): Promise<SupportCannedReply[]>;
  createCannedReply(data: SupportCannedReplyData): Promise<SupportCannedReply>;
  updateCannedReply(id: string, data: SupportCannedReplyData): Promise<SupportCannedReply>;
  removeCannedReply(id: string): Promise<void>;
}

/**
 * Acessos (TI): o que a desenvolvedora faz pelos usuários. O servidor confere o papel em cada chamada.
 * Trocar e-mail e senha passam pela Edge Function admin-users (chave de serviço); sessões e duas etapas, por funções do banco.
 */
export interface AccessRepository {
  listAll(): Promise<AccessUser[]>;
  updateProfile(userId: string, update: AccessProfileUpdate): Promise<void>;
  setPassword(userId: string, password: string): Promise<void>;
  /** Desconecta a pessoa de todos os aparelhos. */
  endSessions(userId: string): Promise<void>;
  /** Desliga a verificação em duas etapas (ex.: perdeu o celular); ela cadastra de novo em Configurações. */
  resetMfa(userId: string): Promise<void>;
}

/** Lê quanto um banco conectado ocupa. Cada banco novo entra no sistema com o seu leitor. */
export interface StorageUsageReader {
  /** Nome do banco na tela, para apontar qual falhou se a leitura der erro. */
  readonly name: string;
  read(): Promise<DatabaseUsage>;
}

/** Lixeira da aba Armazenamento: fotos de conta que nenhuma conta usa mais. */
export interface MediaTrash {
  listUnused(): Promise<UnusedFile[]>;
  /** Apaga de vez os arquivos (não há como desfazer). */
  remove(names: readonly string[]): Promise<void>;
}

/** Lê os números públicos de um perfil pelo link. Falha com `ProfileLookupError`. */
export interface ProfileLookupService {
  lookup(url: string): Promise<ProfileLookup>;
}

/**
 * Notificação push neste aparelho (painel instalado como app). Ligar pede a permissão do navegador e registra o
 * aparelho para quem está logado; as preferências dizem quais tipos de aviso chegam no celular.
 */
export interface PushNotificationService {
  status(): Promise<PushDeviceStatus>;
  enable(): Promise<void>;
  disable(): Promise<void>;
  /** Manda um aviso de teste para os aparelhos de quem está logado. */
  sendTest(): Promise<void>;
  /** Nulo quando a pessoa nunca escolheu: recebe todos os tipos que pode ver. */
  loadPreferences(): Promise<PushKind[] | null>;
  savePreferences(kinds: readonly PushKind[]): Promise<void>;
}

/** Notificações do sininho guardadas no banco, e o que cada usuário já apagou. */
export interface AdminNotificationRepository {
  listRecent(): Promise<StoredNotification[]>;
  /** O sininho do Jota, para a desenvolvedora no "Ver como o Jota": o banco só libera para ela. */
  listRecentForAdmin(): Promise<StoredNotification[]>;
  listDismissed(): Promise<string[]>;
  dismiss(keys: readonly string[]): Promise<void>;
}

/**
 * Google Agenda. O acesso é dado pelo próprio Jota na janela do Google e fica só na memória do navegador;
 * a cada visita ele abre a agenda com um clique. Falha com `CalendarError`.
 */
export interface CalendarService {
  /** Falso enquanto o sistema não tiver o ID do app do Google configurado. */
  readonly configured: boolean;
  /** Já tem acesso liberado nesta visita. */
  hasAccess(): boolean;
  /** Carrega o login do Google antes do clique: a janela só abre se vier direto de um clique. */
  prepare(): Promise<void>;
  connect(): Promise<CalendarConnection>;
  disconnect(): Promise<void>;
  upcoming(days: number): Promise<CalendarEvent[]>;
  upsertAllDayEvent(draft: CalendarEventDraft): Promise<UpsertResult>;
}

export type MediaFolder = "accounts" | "testimonials" | "site";

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
}

export interface UploadedImage {
  url: string;
  width: number;
  height: number;
}

export interface ImageStorage {
  upload(image: PreparedImage, folder: MediaFolder): Promise<UploadedImage>;
}

/** Vídeo escolhido no painel, já conferido no navegador. */
export interface PreparedVideo {
  file: File;
  /** Quadro do vídeo convertido em imagem para a capa; nulo quando o navegador não conseguiu tirar. */
  poster: PreparedImage | null;
}

export interface UploadedVideo {
  url: string;
}

/** Vídeos do site (hoje, o do celular do topo). */
export interface VideoStorage {
  upload(video: Blob, contentType: SiteVideoType): Promise<UploadedVideo>;
}
