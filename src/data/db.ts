import Dexie, { type EntityTable } from "dexie";
import { classify, matchRule, trainModel } from "../domain/classifier";
import { parseStatement } from "../domain/importer";
import { normalize } from "../domain/parse";
import type { Budget, Rule, Transaction } from "../domain/types";

/** Banco local (IndexedDB): o extrato nunca sai do computador do usuário. */
export class FinancasDB extends Dexie {
  txs!: EntityTable<Transaction, "id">;
  rules!: EntityTable<Rule, "id">;
  budgets!: EntityTable<Budget, "category">;

  constructor(name = "extrato-claro") {
    super(name);
    this.version(1).stores({
      txs: "id, date, category, source, merchant",
      rules: "id, pattern",
      budgets: "category",
    });
  }
}

export let db = new FinancasDB();

export function switchDatabase(name: string) {
  db.close();
  db = new FinancasDB(name);
  return db;
}

export interface ImportResult {
  account: string;
  added: number;
  duplicates: number;
  learned: number;
}

/** Importa um extrato: lê, ignora o que já existe e categoriza o que é novo. */
export async function importStatement(fileName: string, text: string): Promise<ImportResult> {
  const parsed = parseStatement(fileName, text);
  return db.transaction("rw", db.txs, db.rules, async () => {
    const existing = await db.txs.toArray();
    const ids = new Set(existing.map((t) => t.id));
    const rules = await db.rules.toArray();
    const model = trainModel(existing);
    const fresh: Transaction[] = [];
    for (const t of parsed.txs) {
      if (ids.has(t.id)) continue;
      ids.add(t.id);
      const c = classify(t.merchant, t.amountCents, rules, model, t.description);
      fresh.push({
        id: t.id,
        date: t.date,
        amountCents: t.amountCents,
        description: t.description,
        merchant: t.merchant,
        account: parsed.account,
        ...c,
      });
    }
    await db.txs.bulkAdd(fresh);
    return {
      account: parsed.account,
      added: fresh.length,
      duplicates: parsed.txs.length - fresh.length,
      learned: fresh.filter((t) => t.source === "aprendido").length,
    };
  });
}

/**
 * Recategoriza tudo o que foi decidido automaticamente (modelo ou padrão),
 * usando as regras e o modelo treinado com as correções mais recentes.
 * Correções manuais nunca são sobrescritas.
 */
async function reclassifyAuto() {
  const all = await db.txs.toArray();
  const rules = await db.rules.toArray();
  const model = trainModel(all);
  let changed = 0;
  for (const t of all) {
    if (t.source === "manual") continue;
    const c = classify(t.merchant, t.amountCents, rules, model, t.description);
    if (c.category !== t.category || c.source !== t.source) {
      await db.txs.update(t.id, { category: c.category, source: c.source, confidence: c.confidence });
      changed++;
    }
  }
  return changed;
}

/**
 * Corrige a categoria de uma transação. Com `rulePattern`, cria uma regra
 * ("sempre que aparecer X, use a categoria Y") e aplica nas parecidas.
 * Em qualquer caso o modelo reaprende e revisa as sugestões automáticas.
 */
export async function setCategory(id: string, category: string, rulePattern?: string) {
  return db.transaction("rw", db.txs, db.rules, async () => {
    await db.txs.update(id, { category, source: "manual", confidence: undefined });
    if (rulePattern?.trim()) {
      const pattern = normalize(rulePattern);
      const existing = await db.rules.where("pattern").equals(pattern).first();
      if (existing) await db.rules.update(existing.id, { category });
      else await db.rules.add({ id: crypto.randomUUID(), pattern, category });
    }
    return reclassifyAuto();
  });
}

export async function deleteRule(id: string) {
  return db.transaction("rw", db.txs, db.rules, async () => {
    await db.rules.delete(id);
    return reclassifyAuto();
  });
}

/** Quantas transações uma regra afetaria (para mostrar antes de criar). */
export async function countMatches(pattern: string) {
  const all = await db.txs.toArray();
  return all.filter((t) => matchRule(t.merchant, [{ pattern, category: "_" }])).length;
}

export async function saveBudget(category: string, limitCents: number) {
  if (limitCents > 0) await db.budgets.put({ category, limitCents });
  else await db.budgets.delete(category);
}

export async function clearAll() {
  await db.transaction("rw", db.txs, db.rules, db.budgets, async () => {
    await Promise.all([db.txs.clear(), db.rules.clear(), db.budgets.clear()]);
  });
}

/** Exporta as transações já categorizadas, para abrir no Excel/Google Planilhas. */
export function toCsv(txs: Transaction[]): string {
  const esc = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = ["Data;Descrição;Estabelecimento;Categoria;Valor;Conta"];
  for (const t of [...txs].sort((a, b) => a.date.localeCompare(b.date))) {
    const [y, m, d] = t.date.split("-");
    lines.push([`${d}/${m}/${y}`, esc(t.description), esc(t.merchant), t.category, (t.amountCents / 100).toFixed(2).replace(".", ","), esc(t.account)].join(";"));
  }
  return "﻿" + lines.join("\n"); // BOM: o Excel abre os acentos corretamente
}
