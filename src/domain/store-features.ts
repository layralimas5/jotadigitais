/**
 * Recursos opcionais do painel, que o Jota liga e desliga em Configurações. Desligar só esconde campos e colunas:
 * nenhum dado é apagado e nenhum cálculo muda.
 */
export interface StoreFeatures {
  /**
   * Parceiro fornecedor: quem entrega contas para a loja vender e ganha uma parte das vendas finalizadas delas.
   * Ligado, aparecem o campo "Parceiro" na ficha da conta e o estoque e a comissão de cada parceiro.
   */
  supplierPartners: boolean;
  /**
   * Encomenda: tipo esgotado mostra "Garantir a próxima" e o cliente paga uma faixa da tabela de preços antes de a
   * conta chegar. Desligar só tira a oferta do site; as encomendas já pagas continuam na fila.
   */
  preorders: boolean;
}

/** Os parceiros da loja hoje só indicam clientes: fornecedor começa desligado. */
export const DEFAULT_STORE_FEATURES: StoreFeatures = { supplierPartners: false, preorders: false };
