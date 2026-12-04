export const MESSAGE_TEMPLATE_KEYS = [
  "order_received",
  "payment_confirmed",
  "order_delivered",
  "crm_follow_up",
  "customer_hello",
  "account_offer",
  "community_post",
  "device_line",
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
    variables: ["nome", "pedido", "conta", "rede", "email", "senha", "usuario", "senha_perfil", "dispositivo", "loja"],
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
    "Assim que entrar, troque a senha e o e-mail para os seus. Qualquer dúvida na troca de nome, @ ou foto, me chama aqui.",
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
};

const LOGIN_VARIABLES = ["email", "senha", "usuario", "senha_perfil"] as const;

/** Variáveis que podem faltar: a linha que usa uma delas sem valor sai da mensagem. */
const OPTIONAL_VARIABLES = [...LOGIN_VARIABLES, "dispositivo"] as const;
type OptionalVariable = (typeof OPTIONAL_VARIABLES)[number];

const usesVariable = (text: string, name: OptionalVariable) => text.includes(`{${name}}`);

export interface DeliveryLoginValues {
  email: { email: string; password: string | null } | null;
  profile: { username: string | null; password: string | null } | null;
}

/**
 * Modelo de entrega com o login da conta. Linha com variável de login ou aparelho sem valor (e-mail, senha, usuário,
 * senha do perfil ou aparelho não anotados) sai da mensagem, para não chegar "{senha}" ao cliente. Modelo antigo, sem
 * nenhuma variável de login, ganha o e-mail e a senha no final; sem `{dispositivo}`, ganha a linha do aparelho
 * (`deviceLine`: o modelo "Aparelho na entrega", que o Jota edita em WhatsApp > Mensagens).
 */
export function fillDeliveryTemplate(
  body: string,
  values: TemplateValues,
  login: DeliveryLoginValues,
  deviceLine: string = DEFAULT_MESSAGE_TEMPLATES.device_line,
): string {
  const optionalValues: Record<OptionalVariable, string | undefined> = {
    email: login.email?.email,
    senha: login.email?.password ?? undefined,
    usuario: login.profile?.username ?? undefined,
    senha_perfil: login.profile?.password ?? undefined,
    dispositivo: values.dispositivo,
  };
  const withDevice = optionalValues.dispositivo && !usesVariable(body, "dispositivo") ? `${body}\n\n${deviceLine}` : body;
  const lines = withDevice.split("\n").filter((line) => OPTIONAL_VARIABLES.every((name) => !usesVariable(line, name) || optionalValues[name] !== undefined));
  const filled = fillTemplate(lines.join("\n"), { ...values, ...optionalValues }).replace(/\n{3,}/g, "\n\n").trim();
  const access = login.email;
  if (!access || LOGIN_VARIABLES.some((name) => usesVariable(body, name))) return filled;
  const block = [`*E-mail:* ${access.email}`, access.password ? `*Senha:* ${access.password}` : null].filter(Boolean).join("\n");
  return `${filled}\n\n${block}`;
}
