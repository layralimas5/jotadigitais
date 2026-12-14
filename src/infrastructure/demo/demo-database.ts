import type { DemoAffiliateState } from "./demo-affiliates";
import type { RestockAnnouncement } from "@/domain/weekly-notices";
import type { ErrorEvent } from "@/domain/error-audit";
import type { DemoCheckoutHold } from "./demo-checkout-holds";
import type { DemoCourseState } from "./demo-course";
import type { Country } from "@/domain/country";
import type { WhatsAppFlow } from "@/domain/whatsapp-flow";
import type { Account } from "@/domain/account";
import type { AdminUser } from "@/domain/admin-user";
import type { CustomerRecord, HiddenCustomer } from "@/domain/customer";
import type { StockAlert } from "@/domain/stock-alert";
import type { SiteFeedback } from "@/domain/site-feedback";
import type { AccountPricingRule } from "@/domain/account-pricing";
import type { StoredCoupon } from "./demo-coupons";
import type { EmailAccount } from "@/domain/email-account";
import type { ProfileLogin } from "@/domain/delivery-login";
import type { DeliveryMessage } from "@/domain/delivery-message";
import type { Expense, Revenue } from "@/domain/finance";
import type { Lead } from "@/domain/lead";
import type { LegalController, LegalDocument, LegalDocumentSlug } from "@/domain/legal/legal-document";
import type { MessageTemplates } from "@/domain/message-template";
import type { StoredNotification } from "@/domain/notification";
import type { ConsentRecord, DataRequest } from "@/domain/privacy";
import type { Order } from "@/domain/order";
import type { Partner } from "@/domain/partner";
import type { StoreFeatures } from "@/domain/store-features";
import type { StoreSettings } from "@/domain/store-settings";
import type { SupportCannedReply, SupportLabel, SupportTicket } from "@/domain/support-ticket";
import type { Testimonial } from "@/domain/testimonial";
import type { WhatsAppAiSettings, WhatsAppChatMessage, WhatsAppContact, WhatsAppFaq, WhatsAppFollowUps } from "@/domain/whatsapp";
import { SEED_ACCOUNTS, SEED_TESTIMONIALS } from "./seed";

/** Banco do modo demonstração. O ambiente de teste do painel usa outra chave, para nada se misturar. */
export const DEMO_STORAGE_KEY = "jota:demo-db";
const SCHEMA_VERSION = 2;

export interface DemoLegalDocumentRow {
  slug: LegalDocumentSlug;
  version: string;
  sha256: string;
  publishedAt: string;
  content: LegalDocument;
  controller: LegalController;
}

export interface DemoState {
  version: number;
  accounts: Account[];
  testimonials: Testimonial[];
  /** Pedidos com o e-mail completo, como o banco guardaria. */
  orders: Order[];
  /** Opcionais para não apagar o estoque de quem já usava o painel antes destas partes existirem. */
  settings?: StoreSettings;
  /** Recursos opcionais do painel. Sem nada salvo, valem os padrões (tudo desligado). */
  storeFeatures?: Partial<StoreFeatures>;
  /** Guardado como veio; quem lê junta com o padrão e valida. */
  siteContent?: unknown;
  /** Cor de fundo de cada tag, pela chave (ver domain/tag-color). */
  tagColors?: Record<string, string>;
  /** Mensagem de cada tag na descrição da conta, pela mesma chave das cores. */
  tagMessages?: Record<string, string>;
  /** Cada versão publicada dos Termos e da Política, como a tabela legal_documents. */
  legalDocuments?: DemoLegalDocumentRow[];
  leads?: Lead[];
  customers?: CustomerRecord[];
  hiddenCustomers?: HiddenCustomer[];
  messageTemplates?: Partial<MessageTemplates>;
  preferences?: Record<string, unknown>;
  /** Código do link exclusivo de cada conta, pelo id da conta. */
  releaseLinks?: Record<string, string>;
  expenses?: Expense[];
  revenues?: Revenue[];
  partners?: Partner[];
  emailAccounts?: EmailAccount[];
  /** Login do perfil de cada conta, pelo id dela. */
  profileLogins?: Record<string, ProfileLogin>;
  deliveryMessages?: DeliveryMessage[];
  whatsappAutoDelivery?: boolean;
  whatsappFollowUps?: WhatsAppFollowUps;
  /** Atendimento com IA e conversas do WhatsApp. Sem nada salvo, valem os exemplos de fábrica. */
  whatsappAi?: WhatsAppAiSettings;
  whatsappFaq?: WhatsAppFaq[];
  whatsappContacts?: WhatsAppContact[];
  /** Mensagens de cada conversa, pelo id do contato. */
  whatsappChat?: Record<string, WhatsAppChatMessage[]>;
  /** Fluxos de Automação > Fluxos. Sem nada salvo, vale o modelo pronto. */
  whatsappFlows?: WhatsAppFlow[];
  coupons?: StoredCoupon[];
  /** Contador "contas vendidas" da home: total informado no painel e quando foi informado. */
  soldBase?: { total: number; at: string };
  /** Lista de espera de conta nova (site > "Me avise quando chegar"). */
  stockAlerts?: StockAlert[];
  /** Ouvidoria do site. */
  siteFeedback?: SiteFeedback[];
  restockAnnouncements?: RestockAnnouncement[];
  errorEvents?: ErrorEvent[];
  /** Tabela de preços das contas. Sem nada salvo, valem as faixas de exemplo. */
  pricingRules?: AccountPricingRule[];
  /** Sem a lista guardada, valem os países de fábrica. */
  countries?: Country[];
  adminUsers?: AdminUser[];
  notifications?: StoredNotification[];
  dismissedNotifications?: string[];
  consents?: ConsentRecord[];
  dataRequests?: DataRequest[];
  supportTickets?: SupportTicket[];
  supportLabels?: SupportLabel[];
  /** Respostas prontas da desenvolvedora; sem nada salvo, valem as de fábrica. */
  supportCannedReplies?: SupportCannedReply[];
  /** Horários das tentativas em Meus dados, por e-mail (limite de 10 por hora). */
  privacyAttempts?: Record<string, string[]>;
  /** Programa de afiliados do modo demonstração (ver demo-affiliates). */
  affiliateProgram?: DemoAffiliateState;
  /** Área do aluno do modo demonstração (ver demo-course). */
  courseArea?: DemoCourseState;
  /** Pré-reservas do checkout (ver demo-checkout-holds). */
  checkoutHolds?: DemoCheckoutHold[];
}

function seedState(): DemoState {
  return {
    version: SCHEMA_VERSION,
    accounts: structuredClone(SEED_ACCOUNTS),
    testimonials: structuredClone(SEED_TESTIMONIALS),
    orders: [],
  };
}

function isDemoState(value: unknown): value is DemoState {
  if (typeof value !== "object" || value === null) return false;
  const state = value as Partial<DemoState>;
  return (
    state.version === SCHEMA_VERSION &&
    Array.isArray(state.accounts) &&
    Array.isArray(state.testimonials) &&
    Array.isArray(state.orders)
  );
}

export class StorageFullError extends Error {
  constructor() {
    super("O armazenamento do navegador encheu. No modo demonstração, use imagens menores ou apague algumas.");
    this.name = "StorageFullError";
  }
}

/**
 * Banco do modo demonstração: tudo fica no localStorage deste navegador.
 * O painel e o site leem a mesma chave, então o que o admin salva aparece na vitrine na hora.
 */
export class DemoDatabase {
  constructor(private readonly storageKey: string = DEMO_STORAGE_KEY) {}

  read(): DemoState {
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isDemoState(parsed)) return parsed;
        console.warn("Dados de demonstração em formato antigo; recomeçando do estoque inicial.");
      }
    } catch (error) {
      console.error("Falha ao ler os dados de demonstração", error);
    }
    return seedState();
  }

  write<T>(mutate: (state: DemoState) => T): T {
    const state = this.read();
    const result = mutate(state);
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(state));
    } catch (error) {
      if (error instanceof DOMException && error.name === "QuotaExceededError") throw new StorageFullError();
      throw error;
    }
    return result;
  }
}

const SIMULATED_LATENCY_MS = 200;

export const simulateLatency = () => new Promise((resolve) => setTimeout(resolve, SIMULATED_LATENCY_MS));

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}
