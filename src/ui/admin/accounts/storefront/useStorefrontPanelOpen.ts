import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "jota:storefront-panel-open";

function readStoredOpen(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    // Navegador sem localStorage (aba anônima restrita): começa recolhido, que é o padrão.
    return false;
  }
}

function storeOpen(open: boolean): void {
  try {
    if (open) window.localStorage.setItem(STORAGE_KEY, "1");
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn("Não foi possível lembrar o painel da vitrine aberto neste navegador", error);
  }
}

/** Painel da vitrine recolhido (padrão, para não empurrar a lista) ou aberto. A escolha fica neste navegador. */
export function useStorefrontPanelOpen() {
  const [open, setOpen] = useState(readStoredOpen);

  useEffect(() => storeOpen(open), [open]);

  const toggle = useCallback(() => setOpen((current) => !current), []);

  return { open, toggle };
}
