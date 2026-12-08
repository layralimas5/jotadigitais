import { useEffect, useState } from "react";

/**
 * Texto de uma região `aria-live`: troca só quando o assunto (`topic`) muda, para o leitor de tela falar uma vez por
 * situação, e não a cada segundo de uma contagem. Começa vazio, porque o texto que já está na região quando ela
 * aparece nem sempre é lido.
 */
export function useAnnouncement(topic: string, message: string): string {
  const [spoken, setSpoken] = useState("");
  // Só `topic` nas dependências: a mensagem vale como estava no momento em que o assunto mudou.
  useEffect(() => setSpoken(message), [topic]);
  return spoken;
}
