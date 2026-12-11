export type Source = "manual" | "regra" | "sistema" | "aprendido" | "padrao";

export interface Transaction {
  /** Hash estável de data + valor + descrição (+ id do banco): evita duplicar ao importar o mesmo extrato. */
  id: string;
  date: string; // AAAA-MM-DD
  amountCents: number; // negativo = saída, positivo = entrada
  description: string; // texto original do banco
  merchant: string; // descrição limpa, usada para categorizar
  category: string;
  source: Source;
  confidence?: number; // só para "aprendido"
  account: string; // de qual arquivo/banco veio
}

export interface Rule {
  id: string;
  pattern: string; // trecho normalizado (sem acento, maiúsculo)
  category: string;
}

export interface Budget {
  category: string;
  limitCents: number;
}

/** Linha bruta lida do arquivo, antes de virar Transaction. */
export interface RawTx {
  date: string;
  amountCents: number;
  description: string;
  fitId?: string;
}
