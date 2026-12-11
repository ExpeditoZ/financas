import { categoryOf } from "./categories";
import type { Budget, Transaction } from "./types";

export const monthOf = (date: string) => date.slice(0, 7); // "2026-12"

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export function monthLabel(month: string, long = false): string {
  const [y, m] = month.split("-").map(Number);
  const name = long
    ? new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long" })
    : MONTHS[m - 1];
  return long ? `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${y}` : `${name}/${String(y).slice(2)}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Transferências entre contas próprias não são gasto nem receita: ficam fora dos totais. */
const counts = (t: Transaction) => t.category !== "Transferências";

export interface MonthSummary {
  month: string;
  incomeCents: number;
  expenseCents: number; // positivo
  balanceCents: number;
  byCategory: { category: string; cents: number; count: number }[]; // só despesas, maior primeiro
}

export function summarizeMonth(txs: Transaction[], month: string): MonthSummary {
  const list = txs.filter((t) => monthOf(t.date) === month && counts(t));
  let incomeCents = 0;
  let expenseCents = 0;
  const cats = new Map<string, { cents: number; count: number }>();
  for (const t of list) {
    if (t.amountCents > 0) incomeCents += t.amountCents;
    else {
      expenseCents += -t.amountCents;
      const c = cats.get(t.category) ?? { cents: 0, count: 0 };
      c.cents += -t.amountCents;
      c.count++;
      cats.set(t.category, c);
    }
  }
  return {
    month,
    incomeCents,
    expenseCents,
    balanceCents: incomeCents - expenseCents,
    byCategory: [...cats.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.cents - a.cents),
  };
}

/** Série dos últimos `n` meses terminando em `month` (para o gráfico de evolução). */
export function monthlySeries(txs: Transaction[], month: string, n = 6): MonthSummary[] {
  return Array.from({ length: n }, (_, i) => summarizeMonth(txs, shiftMonth(month, i - n + 1)));
}

export interface Recurring {
  merchant: string;
  category: string;
  averageCents: number; // positivo
  months: number;
  lastDate: string;
}

/**
 * Detecta gastos recorrentes (assinaturas, contas, aluguel): mesmo
 * estabelecimento em pelo menos 3 meses diferentes, com valor parecido
 * (variação de até 20% em relação à mediana).
 */
export function findRecurring(txs: Transaction[]): Recurring[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of txs) {
    if (t.amountCents >= 0 || !counts(t)) continue;
    const key = t.merchant;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const out: Recurring[] = [];
  for (const [merchant, list] of groups) {
    const months = new Set(list.map((t) => monthOf(t.date)));
    if (months.size < 3) continue;
    const values = list.map((t) => -t.amountCents).sort((a, b) => a - b);
    const median = values[Math.floor(values.length / 2)];
    const similar = values.filter((v) => Math.abs(v - median) <= median * 0.2);
    if (similar.length / values.length < 0.75) continue;
    // Recorrente = ~1 vez por mês (não um mercado frequentado toda semana).
    if (list.length > months.size * 1.5) continue;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    out.push({
      merchant,
      category: sorted[sorted.length - 1].category,
      averageCents: Math.round(similar.reduce((a, b) => a + b, 0) / similar.length),
      months: months.size,
      lastDate: sorted[sorted.length - 1].date,
    });
  }
  return out.sort((a, b) => b.averageCents - a.averageCents);
}

export interface BudgetStatus extends Budget {
  spentCents: number;
  ratio: number;
  icon: string;
}

export function budgetStatus(budgets: Budget[], summary: MonthSummary): BudgetStatus[] {
  return budgets
    .filter((b) => b.limitCents > 0)
    .map((b) => {
      const spentCents = summary.byCategory.find((c) => c.category === b.category)?.cents ?? 0;
      return { ...b, spentCents, ratio: spentCents / b.limitCents, icon: categoryOf(b.category).icon };
    })
    .sort((a, b) => b.ratio - a.ratio);
}

export function topMerchants(txs: Transaction[], month: string, n = 5) {
  const map = new Map<string, number>();
  for (const t of txs) {
    if (monthOf(t.date) !== month || t.amountCents >= 0 || !counts(t)) continue;
    map.set(t.merchant, (map.get(t.merchant) ?? 0) - t.amountCents);
  }
  return [...map.entries()].map(([merchant, cents]) => ({ merchant, cents })).sort((a, b) => b.cents - a.cents).slice(0, n);
}

/** Palpites que valem uma revisão: categoria padrão ou aprendida sem certeza total. */
export const needsReview = (t: Transaction) => t.source === "padrao" || (t.source === "aprendido" && (t.confidence ?? 0) < 1);
