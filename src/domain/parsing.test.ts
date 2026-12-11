import { describe, expect, it } from "vitest";
import { detectDelimiter, ImportError, parseCsv, splitCsv } from "./csv";
import { parseStatement } from "./importer";
import { parseOfx } from "./ofx";
import { cleanMerchant, parseAmount, parseDate } from "./parse";

describe("valores", () => {
  it.each([
    ["1.234,56", 123456],
    ["-1.234,56", -123456],
    ["R$ -12,00", -1200],
    ["-45.90", -4590],
    ["1,234.56", 123456],
    ["(45,90)", -4590],
    ["45,90 D", -4590],
    ["45,90 C", 4590],
    ["+100", 10000],
    ["1.000", 100000],
  ])("%s -> %i centavos", (raw, cents) => {
    expect(parseAmount(raw)).toBe(cents);
  });

  it("rejeita texto que não é valor", () => {
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("")).toBeNull();
  });
});

describe("datas", () => {
  it.each([
    ["31/12/2026", "2026-12-31"],
    ["01/02/26", "2026-02-01"],
    ["2026-03-05", "2026-03-05"],
    ["20261105120000[-3:BRT]", "2026-11-05"],
  ])("%s -> %s", (raw, iso) => {
    expect(parseDate(raw)).toBe(iso);
  });

  it("rejeita datas impossíveis", () => {
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseDate("hoje")).toBeNull();
  });
});

describe("limpeza da descrição", () => {
  it.each([
    ["Compra no débito - IFOOD *RESTAURANTE 12/11", "IFOOD RESTAURANTE"],
    ["PIX ENVIADO - Maria José", "MARIA JOSE"],
    ["COMPRA CARTAO 1234 **** 5678 FARMÁCIA PAGUE MENOS", "FARMACIA PAGUE MENOS"],
    ["PAG*Netflix.com", "NETFLIX.COM"],
    ["Amazon parcela 2/10", "AMAZON"],
    ["MERCADO LIVRE PARC 2/10", "MERCADO LIVRE"],
    ["COMPRA CARTAO DEBITO - ATACADAO FORTALEZA", "ATACADAO FORTALEZA"],
    ["Pagamento recebido", "PAGAMENTO RECEBIDO"],
    ["PAGAMENTO - FATURA CARTAO", "FATURA CARTAO"],
  ])("%s -> %s", (raw, clean) => {
    expect(cleanMerchant(raw)).toBe(clean);
  });
});

describe("OFX", () => {
  const ofx = `OFXHEADER:100
DATA:OFXSGML
<OFX><SIGNONMSGSRSV1><SONRS><FI><ORG>Banco Exemplo</FI></SONRS></SIGNONMSGSRSV1>
<BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261105120000[-3:BRT]<TRNAMT>-45.90<FITID>abc1<MEMO>IFOOD *PIZZARIA
</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261106<TRNAMT>3500.00<FITID>abc2<NAME>SALARIO<MEMO>EMPRESA X &amp; CIA</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>xx<TRNAMT>-1</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

  it("lê transações, banco e entidades HTML", () => {
    const { bank, txs } = parseOfx(ofx);
    expect(bank).toBe("Banco Exemplo");
    expect(txs).toEqual([
      { date: "2026-11-05", amountCents: -4590, description: "IFOOD *PIZZARIA", fitId: "abc1" },
      { date: "2026-11-06", amountCents: 350000, description: "SALARIO - EMPRESA X & CIA", fitId: "abc2" },
    ]);
  });

  it("gera ids estáveis pelo FITID", () => {
    const a = parseStatement("extrato.ofx", ofx);
    const b = parseStatement("extrato.ofx", ofx);
    expect(a.txs.map((t) => t.id)).toEqual(b.txs.map((t) => t.id));
    expect(a.account).toBe("Banco Exemplo (extrato)");
  });
});

describe("CSV", () => {
  it("respeita aspas e separador", () => {
    expect(splitCsv('a;"b;c";"d ""x"""\n1;2;3', ";")).toEqual([
      ["a", "b;c", 'd "x"'],
      ["1", "2", "3"],
    ]);
    expect(detectDelimiter("Data;Valor;Descrição\n01/01/2026;-10,00;X")).toBe(";");
    expect(detectDelimiter("date,title,amount\n2026-01-01,X,10.5")).toBe(",");
  });

  it("lê extrato estilo Inter (; e vírgula decimal, linha de saldo)", () => {
    const csv = `Extrato Conta Corrente
Período: 01/11/2026 a 30/11/2026

Data Lançamento;Histórico;Descrição;Valor;Saldo
01/11/2026;Pix enviado;Padaria Pão Quente;-12,50;987,50
02/11/2026;Pix recebido;João;1.200,00;2.187,50
02/11/2026;Saldo do dia;;;2.187,50`;
    expect(parseCsv(csv)).toEqual([
      { date: "2026-11-01", amountCents: -1250, description: "Pix enviado - Padaria Pão Quente" },
      { date: "2026-11-02", amountCents: 120000, description: "Pix recebido - João" },
    ]);
  });

  it("lê fatura estilo Nubank (gastos positivos viram saída)", () => {
    const csv = "date,title,amount\n2026-11-03,Uber *Trip,23.90\n2026-11-04,Pagamento recebido,-500.00";
    expect(parseCsv(csv)).toEqual([
      { date: "2026-11-03", amountCents: -2390, description: "Uber *Trip" },
      { date: "2026-11-04", amountCents: 50000, description: "Pagamento recebido" },
    ]);
  });

  it("lê colunas separadas de débito e crédito", () => {
    const csv = "Data,Descrição,Débito,Crédito\n05/11/2026,ENEL,150.30,\n06/11/2026,Salário,,3000.00";
    expect(parseCsv(csv).map((t) => t.amountCents)).toEqual([-15030, 300000]);
  });

  it("explica o erro quando não acha as colunas", () => {
    expect(() => parseCsv("nome,idade\nAna,30")).toThrow(ImportError);
  });

  it("dá ids diferentes para compras iguais no mesmo dia", () => {
    const csv = "Data;Descrição;Valor\n01/11/2026;Café;-5,00\n01/11/2026;Café;-5,00";
    const { txs } = parseStatement("x.csv", csv);
    expect(new Set(txs.map((t) => t.id)).size).toBe(2);
  });
});
