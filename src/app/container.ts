import type { AffiliateDeps } from "@/application/affiliate-ports";
import { DemoAffiliateAdminRepository, DemoAffiliatePortalService, DemoAffiliateTrackingService } from "@/infrastructure/demo/demo-affiliates";
import { SupabaseAffiliateAdminRepository, SupabaseAffiliatePortalService, SupabaseAffiliateTrackingService } from "@/infrastructure/supabase/supabase-affiliates";
import { DemoCouponRepository, DemoCouponService } from "@/infrastructure/demo/demo-coupons";
import { SupabaseCouponRepository, SupabaseCouponService } from "@/infrastructure/supabase/supabase-coupons";
import { SupabaseCountryRepository } from "@/infrastructure/supabase/supabase-countries";
import { createClient, type SupabaseClient, type SupabaseClientOptions } from "@supabase/supabase-js";
import type { AdminDeps } from "@/application/admin-use-cases";
import type { UseCaseDeps } from "@/application/use-cases";
import { DemoAccountReleaseRepository } from "@/infrastructure/demo/demo-account-releases";
import { DemoCheckoutHoldService } from "@/infrastructure/demo/demo-checkout-holds";
import { checkoutHolderToken } from "@/infrastructure/checkout-holder";
import { SupabaseCheckoutHoldService } from "@/infrastructure/supabase/supabase-checkout-holds";
import { SupabaseAccountReleaseChecker, SupabaseAccountReleaseRepository } from "@/infrastructure/supabase/supabase-account-releases";
import { DemoDatabase } from "@/infrastructure/demo/demo-database";
import { DemoDeliveryMessageRepository, DemoProfileLoginRepository } from "@/infrastructure/demo/demo-delivery";
import { SupabaseDeliveryMessageRepository, SupabaseProfileLoginRepository } from "@/infrastructure/supabase/supabase-delivery";
import { SupabaseWhatsAppRepository } from "@/infrastructure/supabase/supabase-whatsapp";
import { DemoWhatsAppRepository } from "@/infrastructure/demo/demo-whatsapp";
import { DemoLegalDocumentRepository } from "@/infrastructure/demo/demo-legal";
import {
  DemoAccountRepository,
  DemoCountryRepository,
  DemoCustomerRepository,
  DemoEmailAccountRepository,
  DemoExpenseRepository,
  DemoLeadRepository,
  DemoMessageTemplateRepository,
  DemoNotificationRepository,
  DemoAdminUserRepository,
  DemoOrderRepository,
  DemoPartnerRepository,
  DemoPreferenceRepository,
  DemoRevenueRepository,
  DemoSiteContentRepository,
  DemoStoreSettingsRepository,
  DemoTestimonialRepository,
} from "@/infrastructure/demo/demo-repositories";
import { DemoPrivacyRepository, DemoPrivacyService } from "@/infrastructure/demo/demo-privacy";
import { DemoAuthService, DemoImageStorage, DemoVideoStorage } from "@/infrastructure/demo/demo-services";
import { DemoSupportTicketRepository } from "@/infrastructure/demo/demo-support";
import { DemoStaffChatRepository } from "@/infrastructure/demo/demo-staff-chat";
import { DemoAccessRepository } from "@/infrastructure/demo/demo-access";
import { DemoMediaTrash, DemoStorageUsageReader } from "@/infrastructure/demo/demo-storage-usage";
import { DemoPushService } from "@/infrastructure/demo/demo-push";
import { SupabasePushService } from "@/infrastructure/supabase/supabase-push";
import { SupabaseMediaTrash, SupabaseStorageUsageReader } from "@/infrastructure/supabase/supabase-storage-usage";
import { GoogleCalendarService } from "@/infrastructure/google-calendar";
import { DemoPaymentGateway } from "@/infrastructure/demo/demo-payment-gateway";
import { SupabasePaymentGateway } from "@/infrastructure/supabase/supabase-payment-gateway";
import { DevServerProfileLookupService, SupabaseProfileLookupService } from "@/infrastructure/profile-lookup";
import {
  SupabaseAccountRepository,
  SupabaseCustomerRepository,
  SupabaseEmailAccountRepository,
  SupabaseExpenseRepository,
  SupabaseLeadRepository,
  SupabaseMessageTemplateRepository,
  SupabaseNotificationRepository,
  SupabaseAdminUserRepository,
  SupabaseOrderRepository,
  SupabasePartnerRepository,
  SupabasePreferenceRepository,
  SupabaseRevenueRepository,
  SupabaseSiteContentRepository,
  SupabaseLegalDocumentRepository,
  SupabaseStoreSettingsRepository,
  SupabaseTestimonialRepository,
} from "@/infrastructure/supabase/supabase-repositories";
import { SupabasePrivacyRepository, SupabasePrivacyService } from "@/infrastructure/supabase/supabase-privacy";
import { PUBLIC_ACCOUNT_COLUMNS } from "@/infrastructure/supabase/rows";
import { SupabaseAuthService, SupabaseImageStorage } from "@/infrastructure/supabase/supabase-services";
import { SupabaseVideoStorage } from "@/infrastructure/supabase/supabase-video-storage";
import { SupabaseSupportTicketRepository } from "@/infrastructure/supabase/supabase-support";
import { SupabaseStaffChatRepository } from "@/infrastructure/supabase/supabase-staff-chat";
import { SupabaseCourseAdminRepository, SupabaseStudentPortalService } from "@/infrastructure/supabase/supabase-course";
import { DemoCourseAdminRepository, DemoStudentPortalService } from "@/infrastructure/demo/demo-course";
import type { StudentPortalService } from "@/application/course-ports";
import { SupabaseAccessRepository } from "@/infrastructure/supabase/supabase-access";
import { SupabaseTagColorRepository } from "@/infrastructure/supabase/supabase-tag-colors";
import { DemoTagColorRepository } from "@/infrastructure/demo/demo-tag-colors";
import { SupabaseTagMessageRepository } from "@/infrastructure/supabase/supabase-tag-messages";
import { DemoTagMessageRepository } from "@/infrastructure/demo/demo-tag-messages";
import { DemoStockAlertRepository, DemoStockAlertService } from "@/infrastructure/demo/demo-stock-alerts";
import { SupabaseStockAlertRepository, SupabaseStockAlertService } from "@/infrastructure/supabase/supabase-stock-alerts";
import { DemoSiteFeedbackRepository, DemoSiteFeedbackService } from "@/infrastructure/demo/demo-site-feedback";
import { SupabaseSiteFeedbackRepository, SupabaseSiteFeedbackService } from "@/infrastructure/supabase/supabase-site-feedback";
import { SupabaseAccountPricingRepository } from "@/infrastructure/supabase/supabase-account-pricing";
import { DemoAccountPricingRepository } from "@/infrastructure/demo/demo-account-pricing";
import { SupabaseStoreFeatureRepository } from "@/infrastructure/supabase/supabase-store-features";
import { DemoStoreFeatureRepository } from "@/infrastructure/demo/demo-store-features";
import { SupabaseRestockAnnouncementRepository } from "@/infrastructure/supabase/supabase-weekly-notices";
import { DemoRestockAnnouncementRepository } from "@/infrastructure/demo/demo-weekly-notices";
import { retryExpiredToken } from "@/infrastructure/supabase/retry-expired-token";
import { SupabaseErrorAuditRepository, SupabaseErrorReporter } from "@/infrastructure/supabase/supabase-error-audit";
import { DemoErrorAuditRepository, DemoErrorReporter } from "@/infrastructure/demo/demo-error-audit";
import type { ErrorReporter } from "@/application/error-reporting";
import { backendConfig, defaultStoreSettings } from "./config";
import { SupabasePreorderService } from "@/infrastructure/supabase/supabase-preorders";
import { DemoPreorderService } from "@/infrastructure/demo/demo-preorders";

export type BackendMode = "supabase" | "demo";

interface Container {
  mode: BackendMode;
  store: UseCaseDeps;
  admin: AdminDeps;
  /** Painel do afiliado (login próprio) e o link de afiliado no site. A aba Parceiros usa `admin.affiliates`. */
  affiliates: Omit<AffiliateDeps, "admin">;
  /** Área do aluno (login próprio). O painel usa `admin.course`. */
  students: StudentPortalService;
  /** Para onde vão os erros do navegador (aba Auditoria). */
  errors: ErrorReporter;
}

/** Cliente com login guardado no navegador: pedido recusado por token vencido renova a sessão e tenta de novo. */
function createSessionClient(url: string, anonKey: string, auth: SupabaseClientOptions<"public">["auth"]): SupabaseClient {
  const client: SupabaseClient = createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, ...auth },
    global: {
      fetch: retryExpiredToken(() => ({
        current: async () => (await client.auth.getSession()).data.session?.access_token ?? null,
        refresh: async () => (await client.auth.refreshSession()).data.session?.access_token ?? null,
      })),
    },
  });
  return client;
}

function supabaseContainer(url: string, anonKey: string): Container {
  // O link de troca de senha do afiliado abre em /afiliado: só o cliente do afiliado lê a sessão que vem nele.
  const onAffiliateArea = typeof window !== "undefined" && window.location.pathname.startsWith("/afiliado");
  // O mesmo vale para o aluno: o link de nova senha abre em /aluno e só o cliente do aluno lê a sessão dele.
  const onStudentArea = typeof window !== "undefined" && window.location.pathname.startsWith("/aluno");
  const client = createSessionClient(url, anonKey, { detectSessionInUrl: !onAffiliateArea && !onStudentArea });
  const studentClient = createSessionClient(url, anonKey, { detectSessionInUrl: onStudentArea, storageKey: "jd-student" });
  const affiliateClient = createSessionClient(url, anonKey, { detectSessionInUrl: onAffiliateArea, storageKey: "jd-affiliate" });
  const passwordChecker = () =>
    createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "jd-password-check" },
    });
  const accounts = new SupabaseAccountRepository(client);
  const testimonials = new SupabaseTestimonialRepository(client);
  const orders = new SupabaseOrderRepository(client, checkoutHolderToken);
  const settings = new SupabaseStoreSettingsRepository(client, defaultStoreSettings);
  const siteContent = new SupabaseSiteContentRepository(client);
  const legal = new SupabaseLegalDocumentRepository(client);
  const countries = new SupabaseCountryRepository(client);
  const tagColors = new SupabaseTagColorRepository(client);
  const tagMessages = new SupabaseTagMessageRepository(client);
  return {
    mode: "supabase",
    store: {
      accounts: new SupabaseAccountRepository(client, PUBLIC_ACCOUNT_COLUMNS),
      testimonials,
      orders,
      settings,
      siteContent,
      tagColors,
      tagMessages,
      legal,
      payments: new SupabasePaymentGateway(client),
      privacy: new SupabasePrivacyService(client),
      coupons: new SupabaseCouponService(client),
      stockAlerts: new SupabaseStockAlertService(client),
      siteFeedback: new SupabaseSiteFeedbackService(client),
      accountReleases: new SupabaseAccountReleaseChecker(client),
      checkoutHolds: new SupabaseCheckoutHoldService(client, checkoutHolderToken),
      preorders: new SupabasePreorderService(client),
    },
    admin: {
      auth: new SupabaseAuthService(client, passwordChecker),
      releaseLinks: new SupabaseAccountReleaseRepository(client),
      accounts,
      testimonials,
      orders,
      settings,
      features: new SupabaseStoreFeatureRepository(client),
      siteContent,
      tagColors,
      tagMessages,
      legal,
      leads: new SupabaseLeadRepository(client),
      customers: new SupabaseCustomerRepository(client),
      templates: new SupabaseMessageTemplateRepository(client),
      preferences: new SupabasePreferenceRepository(client),
      expenses: new SupabaseExpenseRepository(client),
      revenues: new SupabaseRevenueRepository(client),
      partners: new SupabasePartnerRepository(client),
      emailAccounts: new SupabaseEmailAccountRepository(client),
      profileLogins: new SupabaseProfileLoginRepository(client),
      deliveryMessages: new SupabaseDeliveryMessageRepository(client),
      whatsapp: new SupabaseWhatsAppRepository(client),
      coupons: new SupabaseCouponRepository(client),
      affiliates: new SupabaseAffiliateAdminRepository(client),
      stockAlerts: new SupabaseStockAlertRepository(client),
      siteFeedback: new SupabaseSiteFeedbackRepository(client),
      pricingRules: new SupabaseAccountPricingRepository(client),
      countries,
      users: new SupabaseAdminUserRepository(client),
      profiles: new SupabaseProfileLookupService(client),
      notifications: new SupabaseNotificationRepository(client),
      push: new SupabasePushService(client, backendConfig.vapidPublicKey),
      calendar: new GoogleCalendarService(backendConfig.googleClientId),
      images: new SupabaseImageStorage(client),
      videos: new SupabaseVideoStorage(client),
      privacy: new SupabasePrivacyRepository(client),
      support: new SupabaseSupportTicketRepository(client),
      chat: new SupabaseStaffChatRepository(client),
      access: new SupabaseAccessRepository(client),
      course: new SupabaseCourseAdminRepository(client),
      // Banco novo: acrescente aqui o leitor dele e a aba Armazenamento passa a mostrar os dois.
      storage: [new SupabaseStorageUsageReader(client, backendConfig.supabasePlan)],
      mediaTrash: new SupabaseMediaTrash(client),
      restock: new SupabaseRestockAnnouncementRepository(client),
      errorAudit: new SupabaseErrorAuditRepository(client),
    },
    affiliates: {
      portal: new SupabaseAffiliatePortalService(affiliateClient),
      tracking: new SupabaseAffiliateTrackingService(client),
    },
    students: new SupabaseStudentPortalService(studentClient),
    errors: new SupabaseErrorReporter(client),
  };
}

/** Painel inteiro sobre um banco de exemplo no navegador: o modo demonstração e o ambiente de teste usam o mesmo. */
function demoAdminDeps(db: DemoDatabase, authKeyPrefix?: string) {
  const users = new DemoAdminUserRepository(db);
  const auth = new DemoAuthService((email) => users.accessOf(email), authKeyPrefix);
  const store = {
    accounts: new DemoAccountRepository(db),
    testimonials: new DemoTestimonialRepository(db),
    orders: new DemoOrderRepository(db, checkoutHolderToken),
    settings: new DemoStoreSettingsRepository(db, defaultStoreSettings),
    siteContent: new DemoSiteContentRepository(db),
    tagColors: new DemoTagColorRepository(db),
    tagMessages: new DemoTagMessageRepository(db),
    legal: new DemoLegalDocumentRepository(db),
    countries: new DemoCountryRepository(db),
  };
  const releases = new DemoAccountReleaseRepository(db);
  const admin: AdminDeps = {
    auth,
    releaseLinks: releases,
    ...store,
    features: new DemoStoreFeatureRepository(db),
    leads: new DemoLeadRepository(db),
    customers: new DemoCustomerRepository(db),
    templates: new DemoMessageTemplateRepository(db),
    preferences: new DemoPreferenceRepository(db),
    expenses: new DemoExpenseRepository(db),
    revenues: new DemoRevenueRepository(db),
    partners: new DemoPartnerRepository(db),
    emailAccounts: new DemoEmailAccountRepository(db),
    profileLogins: new DemoProfileLoginRepository(db),
    deliveryMessages: new DemoDeliveryMessageRepository(db),
    whatsapp: new DemoWhatsAppRepository(db),
    coupons: new DemoCouponRepository(db),
    affiliates: new DemoAffiliateAdminRepository(db),
    stockAlerts: new DemoStockAlertRepository(db),
    siteFeedback: new DemoSiteFeedbackRepository(db),
    pricingRules: new DemoAccountPricingRepository(db),
    users,
    profiles: new DevServerProfileLookupService(),
    notifications: new DemoNotificationRepository(db),
    push: new DemoPushService(),
    calendar: new GoogleCalendarService(backendConfig.googleClientId),
    images: new DemoImageStorage(),
    videos: new DemoVideoStorage(),
    privacy: new DemoPrivacyRepository(db),
    support: new DemoSupportTicketRepository(db, auth),
    chat: new DemoStaffChatRepository(auth),
    access: new DemoAccessRepository(db, users, auth),
    course: new DemoCourseAdminRepository(db),
    storage: [new DemoStorageUsageReader()],
    mediaTrash: new DemoMediaTrash(),
    restock: new DemoRestockAnnouncementRepository(db),
    errorAudit: new DemoErrorAuditRepository(db),
  };
  return { store, admin, releases };
}

/** Sem Supabase configurado, site e painel rodam com dados guardados no próprio navegador. */
function demoContainer(): Container {
  const db = new DemoDatabase();
  const { store, admin, releases } = demoAdminDeps(db);
  return {
    mode: "demo",
    store: {
      ...store,
      accountReleases: releases,
      payments: new DemoPaymentGateway(store.orders),
      privacy: new DemoPrivacyService(db),
      coupons: new DemoCouponService(db),
      stockAlerts: new DemoStockAlertService(db),
      siteFeedback: new DemoSiteFeedbackService(db),
      checkoutHolds: new DemoCheckoutHoldService(db, checkoutHolderToken),
      preorders: new DemoPreorderService(db),
    },
    admin,
    affiliates: { portal: new DemoAffiliatePortalService(db), tracking: new DemoAffiliateTrackingService(db) },
    students: new DemoStudentPortalService(db),
    errors: new DemoErrorReporter(db),
  };
}

/** Onde o ambiente de teste guarda os dados de exemplo. Recomeçar o teste apaga só esta chave. */
export const SANDBOX_STORAGE_KEY = "jota:sandbox-db";

let sandbox: AdminDeps | null = null;

/**
 * "Testar como o Jota": o painel dele sobre dados de exemplo só deste navegador, com o login de exemplo do Jota.
 * Tudo funciona (abrir e aprovar chamado, cadastrar, entregar) e nada encosta no banco de verdade.
 */
export function sandboxAdminDeps(): AdminDeps {
  sandbox ??= demoAdminDeps(new DemoDatabase(SANDBOX_STORAGE_KEY), "jota:sandbox").admin;
  return sandbox;
}

export const container: Container = backendConfig.supabase
  ? supabaseContainer(backendConfig.supabase.url, backendConfig.supabase.anonKey)
  : demoContainer();
