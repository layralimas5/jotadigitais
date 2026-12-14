import { useSyncExternalStore } from "react";

type TagSettings = Readonly<Record<string, string>>;

export interface TagSettingStore {
  /** Valores por chave de tag. Até chegarem (ou se falharem), fica vazio e o site segue sem eles. */
  use(): TagSettings;
  /** O painel chama depois de salvar: o site e a própria ficha mudam sem recarregar. */
  publish(key: string, value: string | null): void;
  /** O painel carrega pelo próprio acesso (inclusive no ambiente de teste) e substitui a cópia. */
  replace(loaded: TagSettings): void;
}

/**
 * Uma cópia só para o site inteiro de algo salvo por tag (cor, mensagem). Carrega na primeira vez que alguém usa;
 * falha só vai para o console, nunca quebra a página.
 */
export function createTagSettingStore(load: () => Promise<TagSettings>, failureMessage: string): TagSettingStore {
  let values: TagSettings = {};
  let requested = false;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());

  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (!requested) {
      requested = true;
      load().then(
        (loaded) => {
          values = { ...loaded, ...values };
          notify();
        },
        (error: unknown) => console.error(failureMessage, error),
      );
    }
    return () => listeners.delete(listener);
  }

  const snapshot = () => values;

  return {
    use: () => useSyncExternalStore(subscribe, snapshot, snapshot),
    publish(key, value) {
      const next = { ...values };
      if (value === null) delete next[key];
      else next[key] = value;
      values = next;
      notify();
    },
    replace(loaded) {
      values = loaded;
      notify();
    },
  };
}
