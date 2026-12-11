import { beforeEach, describe, expect, it } from "vitest";
import { countMatches, db, deleteRule, importStatement, setCategory, switchDatabase, toCsv } from "./db";

let n = 0;
beforeEach(() => {
  switchDatabase(`teste-${n++}`);
});

const csv = `Data;Descrição;Valor
01/11/2026;Compra no débito - IFOOD *PIZZARIA;-45,90
02/11/2026;Pix enviado - Barbearia do Zé;-35,00
03/11/2026;Pix enviado - Barbearia Estilo Fino;-40,00
04/11/2026;Salário Empresa X;3.500,00
05/11/2026;Compra - Loja Desconhecida;-99,90`;

describe("importação", () => {
  it("importa, categoriza e não duplica ao reimportar", async () => {
    const first = await importStatement("extrato.csv", csv);
    expect(first).toMatchObject({ added: 5, duplicates: 0 });
    const ifood = await db.txs.where("merchant").equals("IFOOD PIZZARIA").first();
    expect(ifood?.category).toBe("Alimentação");
    const second = await importStatement("extrato.csv", csv);
    expect(second).toMatchObject({ added: 0, duplicates: 5 });
    expect(await db.txs.count()).toBe(5);
  });
});

describe("correções e regras", () => {
  it("correção com regra aplica nas parecidas e novas importações", async () => {
    await importStatement("extrato.csv", csv);
    const ze = await db.txs.where("merchant").equals("BARBEARIA DO ZE").first();
    expect(ze?.category).toBe("Outros");
    expect(await countMatches("BARBEARIA")).toBe(2);

    await setCategory(ze!.id, "Compras", "BARBEARIA");
    const all = await db.txs.toArray();
    expect(all.filter((t) => t.merchant.startsWith("BARBEARIA")).map((t) => [t.category, t.source])).toEqual(
      expect.arrayContaining([
        ["Compras", "manual"],
        ["Compras", "regra"],
      ]),
    );

    await importStatement("dezembro.csv", "Data;Descrição;Valor\n01/12/2026;Barbearia Nova;-30,00");
    expect((await db.txs.where("merchant").equals("BARBEARIA NOVA").first())?.category).toBe("Compras");
  });

  it("apagar a regra devolve as transações ao automático, sem mexer nas manuais", async () => {
    await importStatement("extrato.csv", csv);
    const ze = await db.txs.where("merchant").equals("BARBEARIA DO ZE").first();
    await setCategory(ze!.id, "Compras", "BARBEARIA");
    const rule = await db.rules.toCollection().first();
    await deleteRule(rule!.id);
    expect((await db.txs.get(ze!.id))?.category).toBe("Compras"); // manual fica
    const other = await db.txs.where("merchant").equals("BARBEARIA ESTILO FINO").first();
    expect(other?.source).not.toBe("regra");
  });

  it("corrigir uma vez vale para o mesmo estabelecimento nos outros meses", async () => {
    await importStatement("x.csv", "Data;Descrição;Valor\n01/10/2026;Lava Jato Brilho;-40,00\n01/11/2026;Lava Jato Brilho;-40,00");
    const [a, b] = await db.txs.orderBy("date").toArray();
    await setCategory(b.id, "Transporte");
    expect((await db.txs.get(a.id))?.category).toBe("Transporte");
  });

  it("correção manual nunca é sobrescrita", async () => {
    await importStatement("extrato.csv", csv);
    const ifood = await db.txs.where("merchant").equals("IFOOD PIZZARIA").first();
    await setCategory(ifood!.id, "Lazer");
    await setCategory((await db.txs.where("merchant").equals("LOJA DESCONHECIDA").first())!.id, "Compras", "LOJA");
    expect((await db.txs.get(ifood!.id))?.category).toBe("Lazer");
  });
});

describe("exportação", () => {
  it("gera CSV com BOM, ; e vírgula decimal", async () => {
    await importStatement("extrato.csv", csv);
    const out = toCsv(await db.txs.toArray());
    expect(out.startsWith("﻿Data;Descrição")).toBe(true);
    expect(out).toContain("01/11/2026;Compra no débito - IFOOD *PIZZARIA;IFOOD PIZZARIA;Alimentação;-45,90;extrato");
  });
});
