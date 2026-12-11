import { BUILTIN_RULES, byName, DEFAULT_EXPENSE, DEFAULT_INCOME } from "./categories";
import { normalize } from "./parse";
import type { Rule, Source, Transaction } from "./types";

/**
 * Classificador Naive Bayes multinomial, escrito do zero.
 * Aprende com as transações que o usuário categorizou (ou que uma regra
 * categorizou) e sugere a categoria de estabelecimentos nunca vistos,
 * a partir das palavras da descrição.
 */
export class NaiveBayes {
  private docs = new Map<string, number>(); // nº de exemplos por categoria
  private words = new Map<string, Map<string, number>>(); // contagem de palavras por categoria
  private totals = new Map<string, number>(); // total de palavras por categoria
  private vocab = new Set<string>();
  private n = 0;
  /** Memória exata: estabelecimento que o usuário já corrigiu -> categoria escolhida. */
  readonly exact = new Map<string, string>();

  static tokens(merchant: string, amountCents: number): string[] {
    const words = normalize(merchant)
      .split(/[^A-Z0-9]+/)
      .filter((w) => w.length >= 3 && !/^\d+$/.test(w));
    // O sinal do valor também é uma "palavra": ajuda a separar entradas de saídas.
    return [...words, amountCents >= 0 ? "__ENTRADA" : "__SAIDA"];
  }

  train(tokens: string[], category: string) {
    this.n++;
    this.docs.set(category, (this.docs.get(category) ?? 0) + 1);
    const counts = this.words.get(category) ?? new Map<string, number>();
    for (const t of tokens) {
      counts.set(t, (counts.get(t) ?? 0) + 1);
      this.totals.set(category, (this.totals.get(category) ?? 0) + 1);
      this.vocab.add(t);
    }
    this.words.set(category, counts);
  }

  get size() {
    return this.n;
  }

  /** Devolve as categorias ordenadas pela probabilidade (normalizada para somar 1). */
  predict(tokens: string[]): { category: string; p: number }[] {
    if (this.n === 0) return [];
    const V = this.vocab.size;
    const scores: { category: string; log: number }[] = [];
    for (const [cat, docCount] of this.docs) {
      let log = Math.log(docCount / this.n);
      const counts = this.words.get(cat)!;
      const total = this.totals.get(cat) ?? 0;
      for (const t of tokens) {
        // Suavização de Laplace: palavra nunca vista não zera a probabilidade.
        log += Math.log(((counts.get(t) ?? 0) + 1) / (total + V));
      }
      scores.push({ category: cat, log });
    }
    const max = Math.max(...scores.map((s) => s.log));
    const exp = scores.map((s) => ({ category: s.category, e: Math.exp(s.log - max) }));
    const sum = exp.reduce((a, b) => a + b.e, 0);
    return exp.map((s) => ({ category: s.category, p: s.e / sum })).sort((a, b) => b.p - a.p);
  }
}

export interface Classification {
  category: string;
  source: Source;
  confidence?: number;
}

export const MIN_CONFIDENCE = 0.6;
const MIN_TRAINING = 8;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A regra precisa começar no início de uma palavra ("CAFE" pega "CAFETERIA",
 * mas não "NESCAFE"). Padrões terminados em espaço ("BAR ") exigem a palavra inteira,
 * para "BAR" não pegar "BARBEARIA".
 */
function ruleRegex(pattern: string): RegExp | null {
  const p = normalize(pattern);
  if (!p) return null;
  const whole = pattern.endsWith(" ");
  return new RegExp(`(^|[^A-Z0-9])${escape(p)}${whole ? "($|[^A-Z0-9])" : ""}`);
}

/** Regra que bate com o estabelecimento (a de padrão mais longo é a mais específica). */
export function matchRule(merchant: string, rules: Pick<Rule, "pattern" | "category">[], description = ""): string | null {
  const m = normalize(merchant);
  const d = normalize(description);
  let best: { len: number; category: string } | null = null;
  for (const r of rules) {
    const re = ruleRegex(r.pattern);
    const len = normalize(r.pattern).length;
    if (re && (re.test(m) || (d && re.test(d))) && (!best || len > best.len)) best = { len, category: r.category };
  }
  return best?.category ?? null;
}

const builtin = BUILTIN_RULES.map(([pattern, category]) => ({ pattern, category }));

/**
 * Ordem de decisão:
 * 1. regra criada pelo usuário;
 * 2. mesmo estabelecimento que o usuário já corrigiu à mão;
 * 3. regra pronta do sistema;
 * 4. classificador aprendido (se tiver confiança suficiente);
 * 5. "Outros" (saída) ou "Outras entradas" (entrada).
 */
/** `description` (texto original do banco) também é consultado pelas regras, além do estabelecimento limpo. */
export function classify(merchant: string, amountCents: number, userRules: Rule[], model?: NaiveBayes, description = ""): Classification {
  const user = matchRule(merchant, userRules, description);
  if (user) return { category: user, source: "regra" };
  const remembered = model?.exact.get(normalize(merchant));
  if (remembered) return { category: remembered, source: "aprendido", confidence: 1 };
  const sys = matchRule(merchant, builtin, description);
  if (sys && (amountCents < 0 || byName.get(sys)?.income || sys === "Transferências")) return { category: sys, source: "sistema" };
  if (model && model.size >= MIN_TRAINING) {
    const [best] = model.predict(NaiveBayes.tokens(merchant, amountCents));
    const incomeCat = byName.get(best?.category ?? "")?.income ?? false;
    if (best && best.p >= MIN_CONFIDENCE && incomeCat === amountCents > 0) {
      return { category: best.category, source: "aprendido", confidence: Math.round(best.p * 100) / 100 };
    }
  }
  return { category: amountCents >= 0 ? DEFAULT_INCOME : DEFAULT_EXPENSE, source: "padrao" };
}

/** Treina o modelo só com exemplos confiáveis: correções manuais e regras. */
export function trainModel(txs: Transaction[]): NaiveBayes {
  const model = new NaiveBayes();
  // Da mais antiga para a mais recente: a última correção manual de um estabelecimento vence.
  for (const t of [...txs].sort((a, b) => a.date.localeCompare(b.date))) {
    if (t.source === "manual") model.exact.set(normalize(t.merchant), t.category);
    if (t.source === "manual" || t.source === "regra" || t.source === "sistema") {
      model.train(NaiveBayes.tokens(t.merchant, t.amountCents), t.category);
    }
  }
  return model;
}

/**
 * Sugere um padrão de regra a partir do estabelecimento: o começo do texto até
 * a segunda palavra relevante, sem pular nada no meio (a regra procura o
 * trecho contínuo). "ESPETINHO DO TONHO" -> "ESPETINHO DO TONHO"; "BARBEARIA DO ZE" -> "BARBEARIA".
 */
export function suggestPattern(merchant: string): string {
  const words = normalize(merchant).split(" ");
  const significant = (w: string) => w.length >= 3 && !/^\d+$/.test(w);
  const out: string[] = [];
  let found = 0;
  for (const w of words) {
    if (found === 0 && !significant(w)) continue;
    out.push(w);
    if (significant(w) && ++found === 2) break;
  }
  while (out.length > 1 && !significant(out[out.length - 1])) out.pop();
  return out.join(" ") || normalize(merchant);
}
