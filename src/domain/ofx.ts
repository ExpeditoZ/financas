import { parseAmount, parseDate } from "./parse";
import type { RawTx } from "./types";

/**
 * Lê arquivos OFX (formato que quase todo banco brasileiro exporta).
 * O OFX 1.x é "SGML": as tags de valor muitas vezes não fecham, por isso
 * lemos tag a tag em vez de usar um parser de XML.
 */
export function parseOfx(text: string): { bank?: string; txs: RawTx[] } {
  const bank = tag(text, "ORG") ?? tag(text, "BANKID") ?? undefined;
  const txs: RawTx[] = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  for (const block of blocks) {
    const body = block.split(/<\/STMTTRN>/i)[0];
    const date = parseDate(tag(body, "DTPOSTED") ?? "");
    const amountCents = parseAmount(tag(body, "TRNAMT") ?? "");
    const description = [tag(body, "NAME"), tag(body, "MEMO")].filter(Boolean).join(" - ") || tag(body, "TRNTYPE") || "";
    if (!date || amountCents === null) continue;
    txs.push({ date, amountCents, description: description.trim(), fitId: tag(body, "FITID") ?? undefined });
  }
  return { bank, txs };
}

function tag(text: string, name: string): string | null {
  const m = text.match(new RegExp(`<${name}>([^<\\r\\n]*)`, "i"));
  return m ? decodeEntities(m[1].trim()) : null;
}

const decodeEntities = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
