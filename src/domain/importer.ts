import { ImportError, parseCsv } from "./csv";
import { parseOfx } from "./ofx";
import { cleanMerchant, hash, normalize } from "./parse";
import type { RawTx } from "./types";

export interface ParsedFile {
  account: string;
  txs: (RawTx & { id: string; merchant: string })[];
}

/** Detecta o formato pelo conteúdo (não só pela extensão) e devolve as transações com id estável. */
export function parseStatement(fileName: string, text: string): ParsedFile {
  const isOfx = /<OFX>|OFXHEADER/i.test(text.slice(0, 2000));
  let raw: RawTx[];
  let account = fileName.replace(/\.(ofx|csv|txt)$/i, "");
  if (isOfx) {
    const { bank, txs } = parseOfx(text);
    if (txs.length === 0) throw new ImportError("O arquivo OFX não tem transações.");
    raw = txs;
    if (bank) account = `${bank} (${account})`;
  } else if (/\.(csv|txt)$/i.test(fileName) || text.includes(";") || text.includes(",")) {
    raw = parseCsv(text);
  } else {
    throw new ImportError("Formato não reconhecido. Envie um extrato em OFX ou CSV.");
  }

  // Duas compras iguais no mesmo dia (dois cafés, por exemplo) precisam de ids diferentes,
  // mas reimportar o mesmo arquivo deve gerar os mesmos ids.
  const seen = new Map<string, number>();
  return {
    account,
    txs: raw.map((t) => {
      const base = t.fitId ? `fit|${account}|${t.fitId}` : `${t.date}|${t.amountCents}|${normalize(t.description)}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      return { ...t, id: hash(`${base}|${n}`), merchant: cleanMerchant(t.description) || normalize(t.description) };
    }),
  };
}
