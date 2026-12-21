import { lazy } from "react";
import { Navigate, createBrowserRouter } from "react-router-dom";
import RouteErrorPage from "@/ui/pages/RouteErrorPage";
import { Layout } from "@/ui/components/layout/Layout";
import HomePage from "@/ui/pages/HomePage";

const CatalogPage = lazy(() => import("@/ui/pages/CatalogPage"));
const AccountPage = lazy(() => import("@/ui/pages/AccountPage"));
const CartPage = lazy(() => import("@/ui/pages/CartPage"));
const CheckoutPage = lazy(() => import("@/ui/pages/CheckoutPage"));
const PreorderPage = lazy(() => import("@/ui/pages/PreorderPage"));
const OrderPage = lazy(() => import("@/ui/pages/OrderPage"));
const LegalDocumentPage = lazy(() => import("@/ui/pages/LegalDocumentPage"));
const MyDataPage = lazy(() => import("@/ui/pages/MyDataPage"));
const ReadyCheckoutPage = lazy(() => import("@/ui/pages/ReadyCheckoutPage"));
const PartnerPage = lazy(() => import("@/ui/pages/PartnerPage"));
const AboutPage = lazy(() => import("@/ui/pages/AboutPage"));
const FeedbackPage = lazy(() => import("@/ui/pages/FeedbackPage"));
const AffiliateSignupPage = lazy(() => import("@/ui/pages/AffiliateSignupPage"));
const AffiliateWhatsAppPage = lazy(() => import("@/ui/pages/AffiliateWhatsAppPage"));

// Painel do afiliado: login próprio, separado do painel da loja.
const AffiliateRoot = lazy(() => import("@/ui/affiliate/AffiliateLayout").then((module) => ({ default: module.AffiliateRoot })));
const AffiliateProtected = lazy(() => import("@/ui/affiliate/AffiliateLayout").then((module) => ({ default: module.AffiliateProtected })));
const AffiliateLoginPage = lazy(() => import("@/ui/affiliate/pages/AffiliateLoginPage"));
const AffiliateNewPasswordPage = lazy(() => import("@/ui/affiliate/pages/AffiliateNewPasswordPage"));
const AffiliateHomePage = lazy(() => import("@/ui/affiliate/pages/AffiliateHomePage"));
const AffiliateGiftsPage = lazy(() => import("@/ui/affiliate/pages/AffiliateGiftsPage"));
const AffiliateSharePage = lazy(() => import("@/ui/affiliate/pages/AffiliateSharePage"));
const AffiliateStatementPage = lazy(() => import("@/ui/affiliate/pages/AffiliateStatementPage"));
const AffiliateProfilePage = lazy(() => import("@/ui/affiliate/pages/AffiliateProfilePage"));
const AffiliateEarningsPage = lazy(() => import("@/ui/affiliate/pages/AffiliateEarningsPage"));
const AffiliateBalancePage = lazy(() => import("@/ui/affiliate/pages/AffiliateBalancePage"));
const AffiliateMorePage = lazy(() => import("@/ui/affiliate/pages/AffiliateMorePage"));
// Área do aluno: login próprio, separado do painel da loja e do painel do afiliado.
const StudentRoot = lazy(() => import("@/ui/student/StudentLayout").then((module) => ({ default: module.StudentRoot })));
const StudentProtected = lazy(() => import("@/ui/student/StudentLayout").then((module) => ({ default: module.StudentProtected })));
const StudentLoginPage = lazy(() => import("@/ui/student/pages/StudentLoginPage"));
const StudentNewPasswordPage = lazy(() => import("@/ui/student/pages/StudentNewPasswordPage"));
const StudentSamplesPage = lazy(() => import("@/ui/student/pages/StudentSamplesPage"));
const StudentHomePage = lazy(() => import("@/ui/student/pages/StudentHomePage"));
const StudentLessonPage = lazy(() => import("@/ui/student/pages/StudentLessonPage"));
const StudentProfilePage = lazy(() => import("@/ui/student/pages/StudentProfilePage"));
const NotFoundPage = lazy(() => import("@/ui/pages/NotFoundPage"));

// Painel em pedaços separados: quem visita a loja não baixa nada dele.
const AdminRoot = lazy(() => import("@/ui/admin/AdminLayout").then((module) => ({ default: module.AdminRoot })));
const AdminProtected = lazy(() => import("@/ui/admin/AdminLayout").then((module) => ({ default: module.AdminProtected })));
const LoginPage = lazy(() => import("@/ui/admin/pages/LoginPage"));
const AccountsListPage = lazy(() => import("@/ui/admin/pages/AccountsListPage"));
const AccountEditorPage = lazy(() => import("@/ui/admin/pages/AccountEditorPage"));
const AccountPricingPage = lazy(() => import("@/ui/admin/pages/AccountPricingPage"));
const TestimonialsListPage = lazy(() => import("@/ui/admin/pages/TestimonialsListPage"));
const TestimonialEditorPage = lazy(() => import("@/ui/admin/pages/TestimonialEditorPage"));
const OrdersPage = lazy(() => import("@/ui/admin/pages/OrdersPage"));
const SitePage = lazy(() => import("@/ui/admin/pages/SitePage"));
const DashboardPage = lazy(() => import("@/ui/admin/pages/DashboardPage"));
const FinalizedPage = lazy(() => import("@/ui/admin/pages/FinalizedPage"));
const PartnersPage = lazy(() => import("@/ui/admin/pages/PartnersPage"));
const CouponsPage = lazy(() => import("@/ui/admin/pages/CouponsPage"));
const StockAlertsPage = lazy(() => import("@/ui/admin/pages/StockAlertsPage"));
const FeedbackInboxPage = lazy(() => import("@/ui/admin/pages/FeedbackInboxPage"));
const WeeklyNoticesPage = lazy(() => import("@/ui/admin/pages/WeeklyNoticesPage"));
const ErrorAuditPage = lazy(() => import("@/ui/admin/pages/ErrorAuditPage"));
const CouponEditorPage = lazy(() => import("@/ui/admin/pages/CouponEditorPage"));
const PartnerEditorPage = lazy(() => import("@/ui/admin/pages/PartnerEditorPage"));
const AffiliateDetailPage = lazy(() => import("@/ui/admin/pages/AffiliateDetailPage"));
const AffiliatePreviewRoot = lazy(() => import("@/ui/admin/affiliates/AffiliatePreviewRoot"));
const EmailAccountsPage = lazy(() => import("@/ui/admin/pages/EmailAccountsPage"));
const EmailAccountEditorPage = lazy(() => import("@/ui/admin/pages/EmailAccountEditorPage"));
const UsersPage = lazy(() => import("@/ui/admin/pages/UsersPage"));
const UserAccessPage = lazy(() => import("@/ui/admin/pages/UserAccessPage"));
const UserEditorPage = lazy(() => import("@/ui/admin/pages/UserEditorPage"));
const SettingsPage = lazy(() => import("@/ui/admin/pages/SettingsPage"));
const CustomersPage = lazy(() => import("@/ui/admin/pages/CustomersPage"));
const StudentsAreaPage = lazy(() => import("@/ui/admin/pages/StudentsAreaPage"));
const StudentPreviewRoot = lazy(() => import("@/ui/admin/students/StudentPreviewRoot"));
const CustomerDetailPage = lazy(() => import("@/ui/admin/pages/CustomerDetailPage"));
const CrmPage = lazy(() => import("@/ui/admin/pages/CrmPage"));
const LeadEditorPage = lazy(() => import("@/ui/admin/pages/LeadEditorPage"));
const CustomerEditorPage = lazy(() => import("@/ui/admin/pages/CustomerEditorPage"));
const LegacyAutomationRedirect = lazy(() => import("@/ui/admin/pages/LegacyAutomationRedirect"));
const WhatsAppPage = lazy(() => import("@/ui/admin/pages/WhatsAppPage"));
const PrivacyPage = lazy(() => import("@/ui/admin/pages/PrivacyPage"));
const ApisPage = lazy(() => import("@/ui/admin/pages/ApisPage"));
const MorePage = lazy(() => import("@/ui/admin/pages/MorePage"));
const FinancePage = lazy(() => import("@/ui/admin/pages/FinancePage"));
const ExpenseEditorPage = lazy(() => import("@/ui/admin/pages/ExpenseEditorPage"));
const RevenueEditorPage = lazy(() => import("@/ui/admin/pages/RevenueEditorPage"));
const SupportPage = lazy(() => import("@/ui/admin/pages/SupportPage"));
const ChatPage = lazy(() => import("@/ui/admin/pages/ChatPage"));
const AccessPage = lazy(() => import("@/ui/admin/pages/AccessPage"));
const StoragePage = lazy(() => import("@/ui/admin/pages/StoragePage"));
const AccessUserPage = lazy(() => import("@/ui/admin/pages/AccessUserPage"));
const SupportTicketEditorPage = lazy(() => import("@/ui/admin/pages/SupportTicketEditorPage"));
const SupportTicketPage = lazy(() => import("@/ui/admin/pages/SupportTicketPage"));

export const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "contas", element: <CatalogPage /> },
      { path: "contas/:slug", element: <AccountPage /> },
      { path: "carrinho", element: <CartPage /> },
      { path: "checkout", element: <CheckoutPage /> },
      { path: "checkout/:slug", element: <CheckoutPage /> },
      { path: "encomenda/:category/:min", element: <PreorderPage /> },
      { path: "pedido/:code", element: <OrderPage /> },
      { path: "termos-de-uso", element: <LegalDocumentPage slug="terms" /> },
      { path: "politica-de-privacidade", element: <LegalDocumentPage slug="privacy" /> },
      { path: "meus-dados", element: <MyDataPage /> },
      { path: "deixar-pronto", element: <ReadyCheckoutPage /> },
      { path: "seja-parceiro", element: <PartnerPage /> },
      { path: "seja-afiliado", element: <AffiliateSignupPage /> },
      { path: "indicacao/:code", element: <AffiliateWhatsAppPage /> },
      { path: "quem-sou-eu", element: <AboutPage /> },
      { path: "ouvidoria", element: <FeedbackPage /> },
      // Endereço antigo dos "Termos de compra e garantia", que agora fazem parte dos Termos de Uso.
      { path: "termos", element: <Navigate to="/termos-de-uso" replace /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
  {
    path: "afiliado",
    element: <AffiliateRoot />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: "entrar", element: <AffiliateLoginPage /> },
      { path: "nova-senha", element: <AffiliateNewPasswordPage /> },
      {
        element: <AffiliateProtected />,
        children: [
          { index: true, element: <AffiliateHomePage /> },
          { path: "divulgar", element: <AffiliateSharePage /> },
          { path: "brindes", element: <AffiliateGiftsPage /> },
          { path: "extrato", element: <AffiliateStatementPage /> },
          { path: "ganhos", element: <AffiliateEarningsPage /> },
          { path: "saldo", element: <AffiliateBalancePage /> },
          { path: "mais", element: <AffiliateMorePage /> },
          { path: "perfil", element: <AffiliateProfilePage /> },
        ],
      },
    ],
  },
  {
    path: "aluno",
    element: <StudentRoot />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: "entrar", element: <StudentLoginPage /> },
      { path: "nova-senha", element: <StudentNewPasswordPage /> },
      { path: "amostras", element: <StudentSamplesPage /> },
      {
        element: <StudentProtected />,
        children: [
          { index: true, element: <StudentHomePage /> },
          { path: "aula/:id", element: <StudentLessonPage /> },
          { path: "configuracoes", element: <StudentProfilePage /> },
          { path: "perfil", element: <Navigate to="../configuracoes" relative="path" replace /> },
        ],
      },
    ],
  },
  {
    path: "admin",
    element: <AdminRoot />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: "login", element: <LoginPage /> },
      {
        // "Ver como aluno" (só a desenvolvedora): tela cheia, fora do menu do painel.
        path: "ver-aluno/:userId",
        element: <StudentPreviewRoot />,
        children: [
          { index: true, element: <StudentHomePage /> },
          { path: "aula/:id", element: <StudentLessonPage /> },
          { path: "configuracoes", element: <StudentProfilePage /> },
          { path: "perfil", element: <Navigate to="../configuracoes" relative="path" replace /> },
        ],
      },
      {
        // "Ver como" de um afiliado: tela cheia, fora do menu do painel.
        path: "ver-afiliado/:id",
        element: <AffiliatePreviewRoot />,
        children: [
          { index: true, element: <AffiliateHomePage /> },
          { path: "divulgar", element: <AffiliateSharePage /> },
          { path: "brindes", element: <AffiliateGiftsPage /> },
          { path: "extrato", element: <AffiliateStatementPage /> },
          { path: "ganhos", element: <AffiliateEarningsPage /> },
          { path: "saldo", element: <AffiliateBalancePage /> },
          { path: "mais", element: <AffiliateMorePage /> },
          { path: "perfil", element: <AffiliateProfilePage /> },
        ],
      },
      {
        element: <AdminProtected />,
        children: [
          { index: true, element: <Navigate to="dashboard" replace /> },
          { path: "dashboard", element: <DashboardPage /> },
          { path: "contas", element: <AccountsListPage /> },
          { path: "contas/nova", element: <AccountEditorPage /> },
          { path: "contas/precos", element: <AccountPricingPage /> },
          { path: "contas/:id", element: <AccountEditorPage /> },
          { path: "emails", element: <EmailAccountsPage /> },
          { path: "emails/novo", element: <EmailAccountEditorPage /> },
          { path: "emails/:id", element: <EmailAccountEditorPage /> },
          { path: "depoimentos", element: <TestimonialsListPage /> },
          { path: "depoimentos/novo", element: <TestimonialEditorPage /> },
          { path: "depoimentos/:id", element: <TestimonialEditorPage /> },
          { path: "pedidos", element: <OrdersPage /> },
          { path: "finalizados", element: <FinalizedPage /> },
          { path: "financeiro", element: <FinancePage /> },
          { path: "financeiro/despesas/nova", element: <ExpenseEditorPage /> },
          { path: "financeiro/despesas/:id", element: <ExpenseEditorPage /> },
          { path: "financeiro/receitas/nova", element: <RevenueEditorPage /> },
          { path: "financeiro/receitas/:id", element: <RevenueEditorPage /> },
          { path: "clientes", element: <CustomersPage /> },
          { path: "clientes/novo", element: <CustomerEditorPage /> },
          { path: "clientes/cadastro/:id", element: <CustomerEditorPage /> },
          { path: "clientes/:key", element: <CustomerDetailPage /> },
          { path: "cupons", element: <CouponsPage /> },
          { path: "cupons/novo", element: <CouponEditorPage /> },
          { path: "cupons/:id", element: <CouponEditorPage /> },
          { path: "lista-de-espera", element: <StockAlertsPage /> },
          { path: "ouvidoria", element: <FeedbackInboxPage /> },
          { path: "alunos", element: <StudentsAreaPage /> },
          { path: "parceiros", element: <PartnersPage /> },
          { path: "parceiros/novo", element: <PartnerEditorPage /> },
          { path: "parceiros/:id", element: <PartnerEditorPage /> },
          { path: "parceiros/afiliados/:id", element: <AffiliateDetailPage /> },
          { path: "acessos/afiliados/:id", element: <AffiliateDetailPage backPath="/admin/acessos" /> },
          { path: "crm", element: <CrmPage /> },
          { path: "crm/novo", element: <LeadEditorPage /> },
          { path: "crm/:id", element: <LeadEditorPage /> },
          { path: "whatsapp", element: <WhatsAppPage /> },
          { path: "automacao", element: <LegacyAutomationRedirect /> },
          { path: "apis", element: <ApisPage /> },
          { path: "privacidade", element: <PrivacyPage /> },
          { path: "mais", element: <MorePage /> },
          { path: "site", element: <SitePage /> },
          { path: "configuracoes", element: <SettingsPage /> },
          { path: "usuarios", element: <UsersPage /> },
          { path: "usuarios/novo", element: <UserEditorPage /> },
          { path: "usuarios/:id", element: <UserAccessPage /> },
          { path: "armazenamento", element: <StoragePage /> },
          { path: "avisos", element: <WeeklyNoticesPage /> },
          { path: "auditoria", element: <ErrorAuditPage /> },
          { path: "acessos", element: <AccessPage /> },
          { path: "acessos/novo", element: <UserEditorPage backPath="/admin/acessos" /> },
          { path: "acessos/:id", element: <AccessUserPage /> },
          { path: "chat", element: <ChatPage /> },
          { path: "suporte", element: <SupportPage /> },
          { path: "suporte/novo", element: <SupportTicketEditorPage /> },
          { path: "suporte/:id", element: <SupportTicketPage /> },
          // Links antigos de "Minha conta" (e-mails de redefinição já enviados) caem nas Configurações.
          { path: "minha-conta", element: <Navigate to="/admin/configuracoes" replace /> },
        ],
      },
    ],
  },
]);
