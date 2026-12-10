/**
 * Admin (o Jota) tem a loja inteira; a desenvolvedora cuida do sistema; o ajudante só vê as áreas que o admin liberou.
 * O banco confere tudo de novo (has_permission): esconder no painel é só para não mostrar o que não abre.
 */
export type AdminRole = "admin" | "developer" | "helper";

export const ADMIN_ROLE_LABEL: Record<AdminRole, string> = {
  admin: "Admin",
  developer: "Desenvolvedora",
  helper: "Ajudante",
};

/** Áreas que o admin libera para um ajudante. Mesma lista da constraint de admin_users.permissions. */
export const STAFF_PERMISSIONS = ["accounts", "emails", "orders", "customers", "partners", "crm", "automation", "finance", "site"] as const;
export type StaffPermission = (typeof STAFF_PERMISSIONS)[number];

export const STAFF_PERMISSION_LABEL: Record<StaffPermission, string> = {
  accounts: "Contas",
  emails: "E-mails",
  orders: "Pedidos e entregas",
  customers: "Clientes",
  partners: "Parceiros",
  crm: "CRM",
  automation: "WhatsApp e automação",
  finance: "Dashboard, financeiro e finalizados",
  site: "Site e depoimentos",
};

export const STAFF_PERMISSION_HINT: Record<StaffPermission, string> = {
  accounts: "Anunciar contas com fotos, dados e o que foi gasto em cada uma, e trocar o status. Não mostra ganho nem lucro.",
  emails: "Ver e editar os e-mails e as senhas das contas em crescimento.",
  orders: "Ver os pedidos, confirmar o Pix, entregar e mandar a mensagem para quem comprou.",
  customers: "Ver e editar a ficha de quem já comprou (sem o CPF).",
  partners: "Ver os parceiros, as contas de cada um e as comissões.",
  crm: "Ver e mover os leads até fechar.",
  automation: "Editar as mensagens prontas do WhatsApp.",
  finance: "Ver o dashboard com o faturamento, os finalizados com os valores das vendas e lançar receitas e despesas.",
  site: "Editar os textos, o contato e os depoimentos do site.",
};

/** Quem está usando o painel: o papel e, no ajudante, as áreas liberadas. */
export interface StaffAccess {
  role: AdminRole;
  permissions: readonly StaffPermission[];
}

/** O ajudante abre a área? Admin e desenvolvedora seguem as regras de cada seção do menu. */
export const helperCan = (access: StaffAccess, permission: StaffPermission): boolean =>
  access.role === "helper" && access.permissions.includes(permission);

/** O admin vê a área inteira; o ajudante, só o que foi liberado. Para ações dentro de uma tela da loja. */
export const canUseStoreArea = (access: StaffAccess, permission: StaffPermission): boolean =>
  access.role === "admin" || helperCan(access, permission);

/** Quem anuncia conta coloca o que foi gasto nela, mesmo sem a área Financeiro. O ganho e o lucro seguem só no Financeiro. */
export const canLogNewAccountExpenses = (access: StaffAccess): boolean =>
  canUseStoreArea(access, "finance") || helperCan(access, "accounts");

/** Conta já anunciada só muda pelas mãos do admin: o ajudante cadastra, troca o status e mais nada. */
export const canEditAnnouncedAccounts = (access: Pick<StaffAccess, "role"> | null): boolean =>
  access !== null && access.role !== "helper";

/** A desenvolvedora (TI) só aparece na lista de Usuários para ela mesma; o Jota e o ajudante não a veem. */
export function usersVisibleTo<T extends { role: AdminRole }>(viewerRole: AdminRole | null, users: readonly T[]): T[] {
  return viewerRole === "developer" ? [...users] : users.filter((user) => user.role !== "developer");
}

/** Pessoa com acesso ao sistema. */
export interface AdminUser {
  id: string;
  name: string | null;
  email: string;
  role: AdminRole;
  /** Só no ajudante; nos outros papéis, vazio. */
  permissions: StaffPermission[];
  /** Só dígitos, com DDD; usado para mandar o acesso pelo WhatsApp. */
  whatsapp: string | null;
  avatarUrl: string | null;
  createdAt: string;
  lastSignInAt: string | null;
}

/** Papéis que o admin escolhe no cadastro. A desenvolvedora não se cria por aqui. */
export type AssignableRole = Extract<AdminRole, "admin" | "helper">;

export interface AdminUserAccess {
  role: AssignableRole;
  permissions: StaffPermission[];
}

export interface NewAdminUser extends AdminUserAccess {
  name: string;
  email: string;
  /** Senha provisória: a pessoa troca em Configurações depois do primeiro acesso. */
  password: string;
}

export const sameEmail = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Quem troca nome, e-mail e senha de quem: a desenvolvedora (TI) de qualquer usuário; o admin de qualquer um
 * menos da desenvolvedora (o servidor também barra o próprio admin, que muda os dados dele em Configurações).
 */
export const canManageLoginOf = (viewer: AdminRole, target: Pick<AdminUser, "role">): boolean =>
  viewer === "developer" || (viewer === "admin" && target.role !== "developer");

/** Em ordem fixa e sem repetir, como o banco guarda. */
export const normalizePermissions = (permissions: readonly StaffPermission[]): StaffPermission[] =>
  STAFF_PERMISSIONS.filter((permission) => permissions.includes(permission));
