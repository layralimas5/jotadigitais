export const MESSAGE_TEMPLATE_KEYS = [
  "order_received",
  "payment_confirmed",
  "order_delivered",
  "crm_follow_up",
  "customer_hello",
  "account_offer",
  "community_post",
  "device_line",
  "backup_codes_line",
  "reference_email_line",
  "instagram_warranty_line",
  "loyalty_credit",
] as const;

export type MessageTemplateKey = (typeof MESSAGE_TEMPLATE_KEYS)[number];

export type MessageTemplates = Record<MessageTemplateKey, string>;

export const TEMPLATE_VARIABLES = [
  "nome",
  "pedido",
  "conta",
  "valor",
  "loja",
  "rede",
  "detalhes",
  "link",
  "email",
  "senha",
  "usuario",
  "senha_perfil",
  "dispositivo",
  "codigos_reserva",
  "email_conferencia",
  "dias",
  "saldo",
  "validade",
] as const;

export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number];

export type TemplateValues = Partial<Record<TemplateVariable, string>>;

export const MESSAGE_TEMPLATE_INFO: Record<MessageTemplateKey, { title: string; when: string; variables: readonly TemplateVariable[] }> = {
  order_received: {
    title: "Pedido recebido",
    when: "Pedido aguardando pagamento",
    variables: ["nome", "pedido", "conta", "valor", "loja"],
  },
  payment_confirmed: {
    title: "Pagamento confirmado",
    when: "Pedido pago, falta entregar",
    variables: ["nome", "pedido", "conta", "loja"],
  },
  order_delivered: {
    title: "Conta entregue",
    when: "Pedido pago ou entregue: leva o e-mail e o login do perfil",
    variables: ["nome", "pedido", "conta", "rede", "email", "senha", "usuario", "senha_perfil", "codigos_reserva", "email_conferencia", "dispositivo", "dias", "loja"],
  },
  crm_follow_up: {
    title: "Retorno do CRM",
    when: "Chamar um lead de novo",
    variables: ["nome", "loja"],
  },
  customer_hello: {
    title: "Contato com cliente",
    when: "Falar com quem já comprou",
    variables: ["nome", "loja"],
  },
  account_offer: {
    title: "Oferecer conta",
    when: "Enviar os dados de uma conta para quem quer comprar",
    variables: ["nome", "conta", "rede", "detalhes", "valor", "link", "loja"],
  },
  community_post: {
    title: "Postar na comunidade",
    when: "Anunciar conta nova no grupo da comunidade no WhatsApp",
    variables: ["conta", "rede", "detalhes", "valor", "link", "loja"],
  },
  device_line: {
    title: "Aparelho na entrega",
    when: "Vai no fim do \"Conta entregue\" quando a conta tem aparelho marcado na ficha",
    variables: ["dispositivo"],
  },
  backup_codes_line: {
    title: "Códigos reserva do Instagram",
    when: "Vai no fim do \"Conta entregue\" quando a conta tem códigos reserva na ficha. A explicação também aparece na ficha",
    variables: ["codigos_reserva"],
  },
  reference_email_line: {
    title: "E-mail de conferência",
    when: "Vai no fim do \"Conta entregue\" quando a conta tem e-mail de conferência na ficha (e ele não é o e-mail de login entregue)",
    variables: ["email_conferencia"],
  },
  instagram_warranty_line: {
    title: "Garantia do Instagram",
    when: "Vai no fim do \"Conta entregue\" quando a conta é do Instagram: o que não pode mudar durante a garantia",
    variables: ["dias"],
  },
  loyalty_credit: {
    title: "Cashback disponível",
    when: "Avisar o cliente do saldo do cartão fidelidade (botão na aba Clientes)",
    variables: ["nome", "saldo", "validade", "loja"],
  },
};

export const DEFAULT_MESSAGE_TEMPLATES: MessageTemplates = {
  order_received:
    "Olá, {nome}! Aqui é da {loja}. Recebemos seu pedido {pedido} da conta {conta} ({valor}). Assim que o pagamento cair, te aviso por aqui.",
  payment_confirmed:
    "Oi, {nome}! Pagamento do pedido {pedido} confirmado. Já estou separando o acesso da conta {conta} para você.",
  order_delivered: [
    "Pronto, {nome}! A conta {conta} é sua (pedido {pedido}).",
    "",
    "*E-mail da conta:* {email}",
    "*Senha do e-mail:* {senha}",
    "",
    "*Usuário do perfil:* {usuario}",
    "*Senha do perfil:* {senha_perfil}",
    "",
    "Durante os {dias} dias de garantia, não altere nada na conta (e-mail, senha, foto, nome ou @). Depois disso, pode mudar tudo. Qualquer dúvida, me chama aqui.",
  ].join("\n"),
  crm_follow_up: "Oi, {nome}! Aqui é da {loja}. Passando para saber se você ainda procura uma conta. Chegaram opções novas.",
  customer_hello: "Olá, {nome}! Aqui é da {loja}.",
  account_offer: [
    "Oi, {nome}! Separei essa conta do {rede} para você:",
    "",
    "*{conta}*",
    "{detalhes}",
    "",
    "Valor: *{valor}*",
    "Ver fotos e comprar: {link}",
    "",
    "Qualquer dúvida, me chama aqui. {loja}",
  ].join("\n"),
  community_post: [
    "*Conta nova na vitrine!*",
    "",
    "*{rede}* {conta}",
    "{detalhes}",
    "",
    "Valor: *{valor}*",
    "Ver fotos e comprar: {link}",
    "",
    "Unidade única: comprou, sai da vitrine. {loja}",
  ].join("\n"),
  device_line: "Está em nosso aparelho, para nossa confirmação: *{dispositivo}*.",
  backup_codes_line: [
    "*Códigos reserva:* {codigos_reserva}",
    "Servem para entrar no Instagram quando ele pede o código de segurança e você não consegue receber. Cada código funciona uma vez só.",
  ].join("\n"),
  reference_email_line: [
    "*E-mail vinculado à conta:* {email_conferencia}",
    "É só para conferência: não precisa entrar nesse e-mail.",
  ].join("\n"),
  instagram_warranty_line: [
    "*Atenção, conta do Instagram:* durante os {dias} dias de garantia, deixe a conta parada. Não altere nada: e-mail, senha, foto, nome ou @.",
    "Depois dos {dias} dias, pode mudar tudo.",
  ].join("\n"),
  loyalty_credit:
    "Oi, {nome}! Aqui é da {loja}. Você tem *{saldo}* de cashback para usar na próxima compra, válido até {validade}. É só finalizar o pedido com o mesmo CPF e WhatsApp que o desconto entra sozinho.",
};

export const MAX_TEMPLATE_LENGTH = 1000;

/** Troca `{nome}`, `{pedido}`... pelos valores. Variável sem valor fica como está, para o Jota perceber. */
export function fillTemplate(body: string, values: TemplateValues): string {
  return body.replace(/\{(\w+)\}/g, (match, name: string) => values[name as TemplateVariable] ?? match);
}

/** O que cada variável vira na mensagem, para quem está editando. */
export const VARIABLE_LABEL: Record<TemplateVariable, string> = {
  nome: "Primeiro nome do cliente",
  pedido: "Código do pedido",
  conta: "@ da conta",
  valor: "Valor",
  loja: "Nome da loja",
  rede: "Rede social",
  detalhes: "Detalhes da conta",
  link: "Link da conta",
  email: "E-mail da conta",
  senha: "Senha do e-mail",
  usuario: "Usuário do perfil",
  senha_perfil: "Senha do perfil",
  dispositivo: "Aparelho da conta (iPhone ou Android)",
  codigos_reserva: "Códigos reserva do Instagram",
  email_conferencia: "E-mail vinculado à conta, só para conferência",
  dias: "Dias de garantia",
  saldo: "Saldo de cashback disponível",
  validade: "Data em que o saldo vence",
};

const LOGIN_VARIABLES = ["email", "senha", "usuario", "senha_perfil"] as const;

/** Variáveis que podem faltar: a linha que usa uma delas sem valor sai da mensagem. */
const OPTIONAL_VARIABLES = [...LOGIN_VARIABLES, "dispositivo", "codigos_reserva", "email_conferencia"] as const;
type OptionalVariable = (typeof OPTIONAL_VARIABLES)[number];

const usesVariable = (text: string, name: OptionalVariable) => text.includes(`{${name}}`);

export interface DeliveryLoginValues {
  email: { email: string; password: string | null } | null;
  profile: { username: string | null; password: string | null; backupCodes?: readonly string[]; referenceEmail?: string | null } | null;
}

/** Frases que entram sozinhas no fim da entrega; o Jota edita em WhatsApp > Mensagens. */
export type DeliveryLines = Pick<MessageTemplates, "device_line" | "backup_codes_line" | "reference_email_line" | "instagram_warranty_line">;

/** A frase da garantia do Instagram só vai na entrega de conta dessa rede. */
const needsInstagramWarranty = (platform: string | null) => platform === "instagram";

/** Como os códigos aparecem na mensagem: "1234 5678 e 8765 4321". */
export const formatBackupCodes = (codes: readonly string[]): string => codes.join(" e ");

/**
 * E-mail de conferência que vai na entrega. Igual ao e-mail de login entregue, sai: esse o comprador usa para entrar,
 * e o aviso "não precisa entrar nele" ia contradizer o login.
 */
export function referenceEmailToDeliver(login: DeliveryLoginValues): string | undefined {
  const reference = login.profile?.referenceEmail?.trim();
  if (!reference) return undefined;
  return reference.toLowerCase() === login.email?.email.trim().toLowerCase() ? undefined : reference;
}

/**
 * Modelo de entrega com o login da conta. Linha com variável de login ou aparelho sem valor (e-mail, senha, usuário,
 * senha do perfil ou aparelho não anotados) sai da mensagem, para não chegar "{senha}" ao cliente. Modelo antigo, sem
 * nenhuma variável de login, ganha o e-mail e a senha no final; sem `{codigos_reserva}`, `{email_conferencia}` ou
 * `{dispositivo}`, ganha a frase de cada um que a conta tiver (`lines`). Conta do Instagram (`platform`) ganha também a frase da garantia, que
 * usa `{dias}`.
 */
export function fillDeliveryTemplate(
  body: string,
  values: TemplateValues,
  login: DeliveryLoginValues,
  lines: DeliveryLines = DEFAULT_MESSAGE_TEMPLATES,
  platform: string | null = null,
): string {
  const optionalValues: Record<OptionalVariable, string | undefined> = {
    email: login.email?.email,
    senha: login.email?.password ?? undefined,
    usuario: login.profile?.username ?? undefined,
    senha_perfil: login.profile?.password ?? undefined,
    dispositivo: values.dispositivo,
    codigos_reserva: login.profile?.backupCodes?.length ? formatBackupCodes(login.profile.backupCodes) : undefined,
    email_conferencia: referenceEmailToDeliver(login),
  };
  const extras = [
    optionalValues.codigos_reserva && !usesVariable(body, "codigos_reserva") ? lines.backup_codes_line : null,
    optionalValues.email_conferencia && !usesVariable(body, "email_conferencia") ? lines.reference_email_line : null,
    optionalValues.dispositivo && !usesVariable(body, "dispositivo") ? lines.device_line : null,
    needsInstagramWarranty(platform) ? lines.instagram_warranty_line : null,
  ].filter((line) => line !== null);
  const kept = [body, ...extras].join("\n\n").split("\n").filter((line) => OPTIONAL_VARIABLES.every((name) => !usesVariable(line, name) || optionalValues[name] !== undefined));
  const filled = fillTemplate(kept.join("\n"), { ...values, ...optionalValues }).replace(/\n{3,}/g, "\n\n").trim();
  const access = login.email;
  if (!access || LOGIN_VARIABLES.some((name) => usesVariable(body, name))) return filled;
  const block = [`*E-mail:* ${access.email}`, access.password ? `*Senha:* ${access.password}` : null].filter(Boolean).join("\n");
  return `${filled}\n\n${block}`;
}
