import { normalize, parseAmount, parseDate } from "./parse";
import type { RawTx } from "./types";

/** Divide o CSV em linhas e colunas, respeitando aspas ("a;b" é uma coluna só). */
export function splitCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

/** Descobre o separador olhando qual aparece de forma mais consistente nas primeiras linhas. */
export function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  let best = ",";
  let bestScore = -1;
  for (const d of [";", ",", "\t", "|"]) {
    const counts = lines.map((l) => splitCsv(l, d)[0]?.length ?? 0);
    const min = Math.min(...counts);
    const score = min > 1 ? min * 10 - (Math.max(...counts) - min) : 0;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

const COLS = {
  date: ["DATA", "DATE", "DATA LANCAMENTO", "DATA DO LANCAMENTO", "DATA MOVIMENTO", "DT"],
  amount: ["VALOR", "AMOUNT", "VALOR (R$)", "VALOR R$", "QUANTIA"],
  description: ["DESCRICAO", "HISTORICO", "TITLE", "DESCRIPTION", "LANCAMENTO", "DETALHES", "ESTABELECIMENTO", "MEMO"],
  debit: ["DEBITO", "SAIDA", "SAIDAS", "VALOR DEBITO"],
  credit: ["CREDITO", "ENTRADA", "ENTRADAS", "VALOR CREDITO"],
};

export interface CsvMapping {
  header: number;
  date: number;
  amount: number | null;
  debit: number | null;
  credit: number | null;
  description: number[];
}

const find = (header: string[], names: string[]) => header.findIndex((h) => names.includes(h));

/** Procura a linha de cabeçalho e as colunas de data, valor e descrição. */
export function detectMapping(rows: string[][]): CsvMapping | null {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const header = rows[i].map((c) => normalize(c).replace(/\s*\(R\$\)$/, ""));
    const date = find(header, COLS.date);
    if (date < 0) continue;
    const amount = find(header, COLS.amount);
    const debit = find(header, COLS.debit);
    const credit = find(header, COLS.credit);
    if (amount < 0 && debit < 0 && credit < 0) continue;
    const description = header
      .map((h, idx) => (COLS.description.includes(h) ? idx : -1))
      .filter((idx) => idx >= 0);
    return { header: i, date, amount: amount >= 0 ? amount : null, debit: debit >= 0 ? debit : null, credit: credit >= 0 ? credit : null, description };
  }
  return null;
}

export class ImportError extends Error {}

/**
 * Lê CSVs de bancos diferentes (Nubank, Inter, Caixa, planilhas próprias...).
 * `cardStatement`: na fatura de cartão os gastos vêm positivos; invertemos o sinal.
 */
export function parseCsv(text: string): RawTx[] {
  const clean = text.replace(/^﻿/, "");
  const rows = splitCsv(clean, detectDelimiter(clean));
  const map = detectMapping(rows);
  if (!map) throw new ImportError("Não encontrei as colunas de data e valor neste CSV. O cabeçalho precisa ter algo como “Data”, “Valor” e “Descrição”.");

  const headerNorm = rows[map.header].map(normalize);
  // Fatura do Nubank: colunas date,title,amount com compras positivas.
  const cardStatement = headerNorm.includes("TITLE") && headerNorm.includes("AMOUNT");

  const txs: RawTx[] = [];
  for (const row of rows.slice(map.header + 1)) {
    const date = parseDate(row[map.date] ?? "");
    let amount: number | null = null;
    if (map.amount !== null) amount = parseAmount(row[map.amount] ?? "");
    else {
      const d = map.debit !== null ? parseAmount(row[map.debit] ?? "") : null;
      const c = map.credit !== null ? parseAmount(row[map.credit] ?? "") : null;
      if (d) amount = -Math.abs(d);
      else if (c) amount = Math.abs(c);
    }
    if (!date || amount === null || amount === 0) continue; // ignora saldo, linhas de total etc.
    const description = map.description.map((i) => (row[i] ?? "").trim()).filter(Boolean).join(" - ");
    if (/^SALDO\b/.test(normalize(description))) continue;
    txs.push({ date, amountCents: cardStatement ? -amount : amount, description });
  }
  if (txs.length === 0) throw new ImportError("O arquivo foi lido, mas não encontrei nenhuma transação válida.");
  return txs;
}
