import { useState } from "react";
import { importStatement, type ImportResult } from "../data/db";
import { go } from "../lib";

const SAMPLES = [
  { file: "conta-corrente-exemplo.ofx", label: "Conta corrente (OFX)" },
  { file: "fatura-cartao-exemplo.csv", label: "Fatura do cartão (CSV)" },
];

export default function Import({ compact = false }: { compact?: boolean }) {
  const [results, setResults] = useState<(ImportResult | { error: string; file: string })[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  async function run(items: { name: string; text: () => Promise<string> }[]) {
    setBusy(true);
    const out: typeof results = [];
    for (const it of items) {
      try {
        out.push(await importStatement(it.name, await it.text()));
      } catch (e) {
        out.push({ file: it.name, error: e instanceof Error ? e.message : String(e) });
      }
    }
    setResults(out);
    setBusy(false);
  }

  const files = (list: FileList | null) => list && run([...list].map((f) => ({ name: f.name, text: () => readText(f) })));
  const samples = () =>
    run(SAMPLES.map((s) => ({ name: s.file, text: () => fetch(`${import.meta.env.BASE_URL}exemplos/${s.file}`).then((r) => r.text()) })));

  return (
    <section className={compact ? "" : "page"}>
      {!compact && <h1>Importar extrato</h1>}
      <label
        className={`drop ${drag ? "over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          files(e.dataTransfer.files);
        }}
      >
        <input type="file" accept=".ofx,.csv,.txt" multiple hidden onChange={(e) => files(e.target.files)} data-testid="file-input" />
        <span className="drop-icon" aria-hidden>📄</span>
        <strong>{busy ? "Lendo…" : "Arraste o extrato aqui ou clique para escolher"}</strong>
        <span className="muted">OFX ou CSV · Nubank, Inter, Itaú, Caixa, BB, Santander e outros. O arquivo não sai do seu computador.</span>
      </label>
      <div className="sample-row">
        <span className="muted">Sem um extrato à mão?</span>
        <button className="btn" onClick={samples} disabled={busy}>
          Testar com extratos de exemplo
        </button>
      </div>
      {results.length > 0 && (
        <ul className="results" aria-live="polite">
          {results.map((r, i) =>
            "error" in r ? (
              <li key={i} className="result err">
                ⛔ <strong>{r.file}</strong>: {r.error}
              </li>
            ) : (
              <li key={i} className="result ok">
                ✓ <strong>{r.account}</strong>: {r.added} novas transações
                {r.duplicates > 0 && <> · {r.duplicates} já importadas antes (ignoradas)</>}
                {r.learned > 0 && <> · {r.learned} categorizadas pelo que o app aprendeu</>}
              </li>
            ),
          )}
          {results.some((r) => !("error" in r) && r.added > 0) && (
            <li>
              <button className="btn primary" onClick={() => go("/")}>
                Ver o painel →
              </button>
            </li>
          )}
        </ul>
      )}
      {!compact && (
        <div className="card help">
          <h2>Como baixar o extrato do seu banco</h2>
          <ul>
            <li>
              <strong>OFX</strong> (melhor opção): no internet banking, procure “Extrato” → “Exportar” ou “Salvar como OFX/Money”.
            </li>
            <li>
              <strong>Nubank</strong>: no app, abra a fatura → “Exportar fatura” → CSV (chega por e-mail).
            </li>
            <li>
              <strong>CSV/planilha</strong>: qualquer arquivo com colunas de data, descrição e valor funciona (também aceita colunas separadas de débito e crédito).
            </li>
          </ul>
          <p className="muted">Importar o mesmo arquivo duas vezes não duplica nada.</p>
        </div>
      )}
    </section>
  );
}

/** Bancos brasileiros ainda exportam em Windows-1252: se o UTF-8 vier com "�", relê nessa codificação. */
async function readText(f: File): Promise<string> {
  const buf = await f.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("�") ? new TextDecoder("windows-1252").decode(buf) : utf8;
}
