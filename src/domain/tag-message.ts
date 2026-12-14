/**
 * Mensagem que o Jota escreve para uma tag: entra como parágrafo extra no "Sobre esta conta" de toda conta com a tag.
 * Usa as mesmas chaves das cores (ver tag-color) e as mesmas variáveis dos modelos de descrição.
 */
export type TagMessages = Readonly<Record<string, string>>;

/** Mesmo limite da checagem `account_tag_messages_message` no banco. */
export const TAG_MESSAGE_MAX = 1000;
