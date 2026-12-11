// Gera extratos fictícios em public/exemplos/ (uso: node scripts/gerar-exemplos.mjs)
// - conta-corrente-exemplo.ofx: formato OFX, como o da maioria dos bancos
// - fatura-cartao-exemplo.csv: formato da fatura do Nubank (date,title,amount)
import { mkdir, writeFile } from "node:fs/promises";

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const between = (a, b) => Math.round((a + rand() * (b - a)) * 100) / 100;
const pad = (n) => String(n).padStart(2, "0");

const months = [
  [2026, 7, 31],
  [2026, 8, 31],
  [2026, 9, 30],
  [2026, 10, 31],
  [2026, 11, 30],
];

// ---------- Conta corrente (OFX) ----------
const conta = [];
for (const [y, m, last] of months) {
  const d = (day) => `${y}${pad(m)}${pad(Math.min(day, last))}`;
  if (last >= 5) conta.push([d(5), 3850.0, "SALARIO", "EMPRESA EXEMPLO LTDA"]);
  if (last >= 6) conta.push([d(6), -1100.0, "PIX ENVIADO", "ALUGUEL APTO 202"]);
  if (last >= 8) conta.push([d(8), -between(130, 190), "DEBITO AUTOMATICO", "ENEL CE"]);
  if (last >= 8) conta.push([d(8), -between(55, 80), "DEBITO AUTOMATICO", "CAGECE"]);
  if (last >= 9) conta.push([d(9), -99.9, "DEBITO AUTOMATICO", "CLARO INTERNET"]);
  if (last >= 7) conta.push([d(7), -500.0, "TRANSFERENCIA ENVIADA", "POUPANCA"]);
  if (last >= 9 && m !== 7) conta.push([d(10), -between(900, 1400), "PAGAMENTO", "FATURA CARTAO"]);
  for (const day of [3, 10, 17, 24]) if (day <= last) conta.push([d(day), -between(90, 260), "COMPRA CARTAO DEBITO", "ATACADAO FORTALEZA"]);
  for (const day of [2, 12, 22]) if (day <= last) conta.push([d(day), -between(8, 25), "COMPRA CARTAO DEBITO", "PADARIA PAO QUENTE"]);
  if (last >= 15) conta.push([d(15), -between(150, 220), "COMPRA CARTAO DEBITO", "POSTO IPIRANGA CENTRO"]);
  if (last >= 4) conta.push([d(4), -119.9, "COMPRA CARTAO DEBITO", "SMART FIT"]);
  if (m >= 9) conta.push([d(20), between(400, 800), "PIX RECEBIDO", "CLIENTE FREELA SITE"]);
  if (last >= 18) conta.push([d(18), -between(30, 120), "PIX ENVIADO", "JOSE CARLOS SILVA"]);
  if (m === 9 || m === 11) conta.push([d(25), -between(40, 90), "COMPRA CARTAO DEBITO", "FARMACIA PAGUE MENOS"]);
}
conta.sort((a, b) => a[0].localeCompare(b[0]));
const ofx = `OFXHEADER:100
DATA:OFXSGML
VERSION:102
ENCODING:USASCII
CHARSET:1252

<OFX>
<SIGNONMSGSRSV1><SONRS><STATUS><CODE>0<SEVERITY>INFO</STATUS><LANGUAGE>POR<FI><ORG>Banco Exemplo<FID>999</FI></SONRS></SIGNONMSGSRSV1>
<BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL
<BANKACCTFROM><BANKID>999<ACCTID>12345-6<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST><DTSTART>20260701<DTEND>20261130
${conta
  .map(
    ([date, value, type, memo], i) =>
      `<STMTTRN>\n<TRNTYPE>${value < 0 ? "DEBIT" : "CREDIT"}\n<DTPOSTED>${date}120000[-3:BRT]\n<TRNAMT>${value.toFixed(2)}\n<FITID>EX${date}${String(i).padStart(4, "0")}\n<MEMO>${type} - ${memo}\n</STMTTRN>`,
  )
  .join("\n")}
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>
`;

// ---------- Fatura do cartão (CSV estilo Nubank) ----------
const cartao = [];
for (const [y, m, last] of months) {
  const d = (day) => `${y}-${pad(m)}-${pad(Math.min(day, last))}`;
  const ifoods = ["IFOOD *BURGER HOUSE", "IFOOD *PIZZARIA NAPOLI", "IFOOD *SUSHI KAI", "IFOOD *ACAI DA PRAIA"];
  for (const day of [3, 9, 14, 21, 27]) if (day <= last) cartao.push([d(day), ifoods[Math.floor(rand() * ifoods.length)], between(28, 75)]);
  for (const day of [2, 6, 11, 16, 23, 28]) if (day <= last) cartao.push([d(day), "Uber *Trip", between(9, 32)]);
  if (last >= 5) cartao.push([d(5), "Netflix.com", 55.9]);
  if (last >= 7) cartao.push([d(7), "Spotify", 21.9]);
  if (last >= 12) cartao.push([d(12), "Barbearia do Ze", 35.0]);
  if (m !== 7) cartao.push([d(19), m === 11 ? "Amazon Marketplace" : "Mercado Livre", between(60, 240)]);
  if (m === 10) cartao.push([d(13), "Cinema Iguatemi", 64.0]);
  if (m === 9 || m === 11) cartao.push([d(26), "Pet Shop Amigo Fiel", between(80, 150)]);
  if (m === 10) cartao.push([d(24), "Churrascaria Gaucha", 132.5]);
  if (m === 11) cartao.push([d(8), "Espetinho do Tonho", 46.0]);
  if (m === 9) cartao.push([d(20), "Lava Jato Brilho", 40.0]);
  if (m === 11) cartao.push([d(22), "Drogasil", 38.9]);
  if (m === 7) cartao.push([d(6), "Clinica Veterinaria Patas", 180.0]);
  if (m !== 7 && last >= 10) cartao.push([d(10), "Pagamento recebido", -between(900, 1400)]);
}
cartao.sort((a, b) => a[0].localeCompare(b[0]));
const csv = "date,title,amount\n" + cartao.map(([d, t, v]) => `${d},${t},${v.toFixed(2)}`).join("\n") + "\n";

await mkdir("public/exemplos", { recursive: true });
await writeFile("public/exemplos/conta-corrente-exemplo.ofx", ofx);
await writeFile("public/exemplos/fatura-cartao-exemplo.csv", csv);
console.log(`OFX: ${conta.length} transações · CSV: ${cartao.length} transações`);
