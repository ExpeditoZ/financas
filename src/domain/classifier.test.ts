import { describe, expect, it } from "vitest";
import { classify, matchRule, NaiveBayes, suggestPattern, trainModel } from "./classifier";
import { budgetStatus, findRecurring, monthlySeries, shiftMonth, summarizeMonth, topMerchants } from "./insights";
import type { Transaction } from "./types";

const tx = (over: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36),
  date: "2026-11-10",
  amountCents: -1000,
  description: "X",
  merchant: "X",
  category: "Outros",
  source: "padrao",
  account: "teste",
  ...over,
});

describe("regras", () => {
  it("usa as regras prontas do sistema", () => {
    expect(classify("IFOOD RESTAURANTE", -3000, [])).toEqual({ category: "Alimentação", source: "sistema" });
    expect(classify("POSTO SAO JOSE", -15000, [])).toMatchObject({ category: "Transporte" });
  });

  it("regra do usuário vence a do sistema", () => {
    const rules = [{ id: "1", pattern: "IFOOD", category: "Lazer" }];
    expect(classify("IFOOD RESTAURANTE", -3000, rules)).toEqual({ category: "Lazer", source: "regra" });
  });

  it("respeita início de palavra e palavra inteira", () => {
    expect(matchRule("CAFETERIA CENTRAL", [{ pattern: "CAFE", category: "A" }])).toBe("A");
    expect(matchRule("NESCAFE", [{ pattern: "CAFE", category: "A" }])).toBeNull();
    expect(matchRule("BARBEARIA DO ZE", [{ pattern: "BAR ", category: "Lazer" }])).toBeNull();
    expect(matchRule("BAR DO ZE", [{ pattern: "BAR ", category: "Lazer" }])).toBe("Lazer");
  });

  it("o padrão mais específico ganha", () => {
    expect(classify("MERCADO LIVRE", -9000, [])).toMatchObject({ category: "Compras" });
    expect(classify("MERCADINHO BOM PRECO", -9000, [])).toMatchObject({ category: "Mercado" });
  });

  it("sem regra: entradas e saídas têm categorias padrão", () => {
    expect(classify("FULANO DE TAL", 5000, [])).toEqual({ category: "Outras entradas", source: "padrao" });
    expect(classify("LOJA DESCONHECIDA", -5000, [])).toEqual({ category: "Outros", source: "padrao" });
  });

  it("sugere um padrão de regra a partir do estabelecimento", () => {
    expect(suggestPattern("PADARIA PAO QUENTE 123")).toBe("PADARIA PAO");
    expect(suggestPattern("ESPETINHO DO TONHO")).toBe("ESPETINHO DO TONHO");
    expect(suggestPattern("BARBEARIA DO ZE")).toBe("BARBEARIA");
  });
});

describe("Naive Bayes", () => {
  it("aprende com exemplos e generaliza para estabelecimentos novos", () => {
    const model = new NaiveBayes();
    const train: [string, string][] = [
      ["CHURRASCARIA GAUCHA", "Alimentação"], ["CHURRASCARIA DO SUL", "Alimentação"], ["ESPETINHO DO ZE", "Alimentação"],
      ["PET SHOP AMIGO", "Pets"], ["CLINICA VETERINARIA", "Pets"], ["PET CENTER", "Pets"],
      ["AUTO PECAS SILVA", "Transporte"], ["OFICINA MECANICA", "Transporte"],
    ];
    for (const [m, c] of train) model.train(NaiveBayes.tokens(m, -1000), c);
    const [best] = model.predict(NaiveBayes.tokens("CHURRASCARIA NOVA", -1000));
    expect(best.category).toBe("Alimentação");
    expect(best.p).toBeGreaterThan(0.6);
    expect(model.predict(NaiveBayes.tokens("PET FELIZ", -1000))[0].category).toBe("Pets");
  });

  it("probabilidades somam 1", () => {
    const model = new NaiveBayes();
    model.train(["A"], "x");
    model.train(["B"], "y");
    const total = model.predict(["A"]).reduce((s, r) => s + r.p, 0);
    expect(total).toBeCloseTo(1);
  });

  it("classify usa o modelo quando nenhuma regra serve", () => {
    const labeled = [
      ...["BARBEARIA DO ZE", "BARBEARIA ESTILO", "BARBEARIA CORTE FINO", "SALAO BELEZA PURA", "SALAO DA ANA"].map((m) =>
        tx({ merchant: m, category: "Compras", source: "manual" }),
      ),
      ...["AUTO ESCOLA", "OFICINA DO JOAO", "OFICINA CENTRAL"].map((m) => tx({ merchant: m, category: "Transporte", source: "manual" })),
    ];
    const model = trainModel(labeled);
    const r = classify("BARBEARIA NOVA ERA", -4000, [], model);
    expect(r.source).toBe("aprendido");
    expect(r.category).toBe("Compras");
  });

  it("lembra a correção manual do mesmo estabelecimento, mesmo contra a regra pronta", () => {
    const model = trainModel([tx({ merchant: "IFOOD MERCADO", category: "Mercado", source: "manual" })]);
    expect(classify("IFOOD MERCADO", -5000, [], model)).toEqual({ category: "Mercado", source: "aprendido", confidence: 1 });
    expect(classify("IFOOD PIZZARIA", -5000, [], model).category).toBe("Alimentação");
  });

  it("não treina com chutes do próprio modelo", () => {
    const model = trainModel([tx({ source: "aprendido" }), tx({ source: "padrao" }), tx({ source: "manual" })]);
    expect(model.size).toBe(1);
  });
});

describe("resumos", () => {
  const txs = [
    tx({ date: "2026-11-05", amountCents: 500000, category: "Salário" }),
    tx({ date: "2026-11-06", amountCents: -120000, category: "Moradia" }),
    tx({ date: "2026-11-07", amountCents: -30000, category: "Mercado" }),
    tx({ date: "2026-11-08", amountCents: -20000, category: "Mercado" }),
    tx({ date: "2026-11-09", amountCents: -100000, category: "Transferências" }),
    tx({ date: "2026-10-09", amountCents: -999, category: "Mercado" }),
  ];

  it("soma entradas, saídas e ignora transferências", () => {
    const s = summarizeMonth(txs, "2026-11");
    expect(s.incomeCents).toBe(500000);
    expect(s.expenseCents).toBe(170000);
    expect(s.balanceCents).toBe(330000);
    expect(s.byCategory).toEqual([
      { category: "Moradia", cents: 120000, count: 1 },
      { category: "Mercado", cents: 50000, count: 2 },
    ]);
  });

  it("monta a série de meses", () => {
    const series = monthlySeries(txs, "2026-11", 3);
    expect(series.map((s) => s.month)).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(series[1].expenseCents).toBe(999);
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });

  it("calcula o uso do orçamento", () => {
    const [mercado] = budgetStatus([{ category: "Mercado", limitCents: 40000 }], summarizeMonth(txs, "2026-11"));
    expect(mercado.spentCents).toBe(50000);
    expect(mercado.ratio).toBeCloseTo(1.25);
  });

  it("lista os estabelecimentos onde mais gastou", () => {
    const top = topMerchants([tx({ merchant: "A", amountCents: -100 }), tx({ merchant: "B", amountCents: -500 }), tx({ merchant: "A", amountCents: -600 })], "2026-11");
    expect(top).toEqual([
      { merchant: "A", cents: 700 },
      { merchant: "B", cents: 500 },
    ]);
  });
});

describe("gastos recorrentes", () => {
  it("encontra assinaturas mensais e ignora gastos frequentes variados", () => {
    const txs = [
      ...["2026-08-05", "2026-09-05", "2026-10-05", "2026-11-05"].map((d) => tx({ date: d, merchant: "NETFLIX.COM", amountCents: -5590, category: "Assinaturas" })),
      // mercado toda semana, valores diferentes: não é recorrente
      ...Array.from({ length: 12 }, (_, i) => tx({ date: `2026-${String(9 + Math.floor(i / 4)).padStart(2, "0")}-${String(1 + (i % 4) * 7).padStart(2, "0")}`, merchant: "ATACADAO", amountCents: -(5000 + i * 2000) })),
      // só dois meses: ainda não dá para dizer
      ...["2026-10-10", "2026-11-10"].map((d) => tx({ date: d, merchant: "SPOTIFY", amountCents: -2190 })),
    ];
    const rec = findRecurring(txs);
    expect(rec.map((r) => r.merchant)).toEqual(["NETFLIX.COM"]);
    expect(rec[0]).toMatchObject({ averageCents: 5590, months: 4, lastDate: "2026-11-05" });
  });
});
