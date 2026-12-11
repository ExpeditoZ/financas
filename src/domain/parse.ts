/** Utilidades para ler valores e datas no formato dos bancos brasileiros. */

/** Remove acentos e deixa maiúsculo: "Farmácia São João" -> "FARMACIA SAO JOAO". */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Converte valores em centavos, aceitando "1.234,56", "-1234.56", "R$ -12,00",
 * "(45,90)" (negativo contábil) e "45,90 D" (débito).
 */
export function parseAmount(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (/\s*D$/i.test(s)) {
    negative = true;
    s = s.replace(/\s*D$/i, "");
  } else s = s.replace(/\s*C$/i, "");
  s = s.replace(/R\$|\s/g, "");
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith("+")) s = s.slice(1);
  if (!/^[\d.,]+$/.test(s)) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let normalized: string;
  if (lastComma > lastDot) normalized = s.replace(/\./g, "").replace(",", "."); // 1.234,56
  else if (lastDot > lastComma && s.length - lastDot - 1 <= 2) normalized = s.replace(/,/g, ""); // 1,234.56 ou 12.5
  else normalized = s.replace(/[.,]/g, ""); // 1.234 (milhar)
  const value = Math.round(Number(normalized) * 100);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

/** Converte "31/12/2026", "31/12/26", "2026-12-31" ou "20261231" em "2026-12-31". */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return valid(year, Number(m[2]), Number(m[1]));
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/) ?? s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return valid(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
}

function valid(y: number, mo: number, d: number): string | null {
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Limpa a descrição do banco para sobrar só o "estabelecimento":
 * "Compra no débito - IFOOD *RESTAURANTE 12/11" -> "IFOOD RESTAURANTE".
 */
export function cleanMerchant(description: string): string {
  return normalize(description)
    .replace(/^(COMPRA( NO| COM)?( CARTAO)?( DE(?= ))?( DEBITO| CREDITO)?|PAGAMENTO(?! RECEBIDO)( DE)?( BOLETO)?|PAG\*|PG \*|DEBITO AUTOMATICO|DEB AUT|TRANSFERENCIA (ENVIADA|RECEBIDA)( PELO PIX)?|PIX (ENVIADO|RECEBIDO|QRS)|PIX)\s*[-:]?\s*/, "")
    .replace(/\b\d{2}\/\d{2}(\/\d{2,4})?\b/g, " ") // datas
    .replace(/\b(\d{4}\s?){1,}\*{0,4}\d*\b/g, " ") // finais de cartão e números longos
    .replace(/\bPARC(ELA)?\s*\d+\/\d+\b/g, " ")
    .replace(/[*#_|]/g, " ")
    .replace(/\s+-\s+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Hash curto e estável (FNV-1a) para gerar o id da transação. */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
