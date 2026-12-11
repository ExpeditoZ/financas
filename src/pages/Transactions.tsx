import { useEffect, useMemo, useState } from "react";
import { countMatches, setCategory, toCsv } from "../data/db";
import { suggestPattern } from "../domain/classifier";
import { CATEGORIES, categoryOf } from "../domain/categories";
import { monthLabel, monthOf, needsReview } from "../domain/insights";
import { normalize } from "../domain/parse";
import type { Transaction } from "../domain/types";
import { dateBR, money } from "../format";
import { download, go } from "../lib";

const SOURCE_LABEL: Record<Transaction["source"], string> = {
  manual: "você",
  regra: "sua regra",
  sistema: "regra pronta",
  aprendido: "aprendido",  // com 100% = mesmo estabelecimento que você corrigiu
  padrao: "palpite",
};

export default function Transactions({ txs, params }: { txs: Transaction[]; params: URLSearchParams }) {
  const months = useMemo(() => [...new Set(txs.map((t) => monthOf(t.date)))].sort().reverse(), [txs]);
  const month = params.get("mes") ?? "";
  const cat = params.get("cat") ?? "";
  const review = params.get("revisar") === "1";
  const [q, setQ] = useState(params.get("q") ?? "");
  const [editing, setEditing] = useState<Transaction | null>(null);

  useEffect(() => setQ(params.get("q") ?? ""), [params]);

  const set = (k: string, v: string) => {
    const p = Object.fromEntries(params);
    if (v) p[k] = v;
    else delete p[k];
    go("/transacoes", p);
  };

  const list = txs.filter(
    (t) =>
      (!month || monthOf(t.date) === month) &&
      (!cat || t.category === cat) &&
      (!review || needsReview(t)) &&
      (!q || normalize(`${t.description} ${t.merchant}`).includes(normalize(q))),
  );
  const total = list.reduce((s, t) => s + t.amountCents, 0);

  return (
    <section className="page">
      <h1>Transações</h1>
      <div className="filters">
        <input type="search" placeholder="Buscar (ex.: ifood, aluguel)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar transações" />
        <select value={month} onChange={(e) => set("mes", e.target.value)} aria-label="Mês">
          <option value="">Todos os meses</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m, true)}
            </option>
          ))}
        </select>
        <select value={cat} onChange={(e) => set("cat", e.target.value)} aria-label="Categoria">
          <option value="">Todas as categorias</option>
          {CATEGORIES.map((c) => (
            <option key={c.name} value={c.name}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={review} onChange={(e) => set("revisar", e.target.checked ? "1" : "")} /> Só palpites
        </label>
        <button className="btn" onClick={() => download("extrato-claro.csv", toCsv(list))} disabled={!list.length}>
          ⬇ Exportar CSV
        </button>
      </div>
      <p className="muted small">
        {list.length} transação(ões) · soma {money(total)}. Clique na categoria para corrigir.
      </p>
      <div className="table-wrap">
        <table className="tx-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Descrição</th>
              <th>Categoria</th>
              <th className="num">Valor</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, 500).map((t) => (
              <tr key={t.id}>
                <td className="nowrap">{dateBR(t.date)}</td>
                <td>
                  <div className="tx-merchant">{t.merchant}</div>
                  <div className="muted small">{t.description}</div>
                </td>
                <td>
                  <button className={`cat-chip src-${t.source}`} onClick={() => setEditing(t)} aria-label={`Categoria ${t.category}, definida por ${SOURCE_LABEL[t.source]}. Alterar.`}>
                    {categoryOf(t.category).icon} {t.category}
                    <small>
                      {SOURCE_LABEL[t.source]}
                      {t.confidence && t.confidence < 1 ? ` ${Math.round(t.confidence * 100)}%` : ""}
                    </small>
                  </button>
                </td>
                <td className={`num nowrap ${t.amountCents < 0 ? "" : "pos"}`}>{money(t.amountCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length > 500 && <p className="muted small">Mostrando as 500 mais recentes. Use os filtros para refinar.</p>}
        {list.length === 0 && <p className="muted empty">Nada encontrado com esses filtros.</p>}
      </div>
      {editing && <EditCategory tx={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function EditCategory({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const [category, setCat] = useState(tx.category);
  const [makeRule, setMakeRule] = useState(true);
  const [pattern, setPattern] = useState(suggestPattern(tx.merchant));
  const [matches, setMatches] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    countMatches(pattern).then((n) => {
      if (alive) setMatches(n);
    });
    return () => {
      alive = false;
    };
  }, [pattern]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  async function save() {
    setSaving(true);
    await setCategory(tx.id, category, makeRule ? pattern : undefined);
    onClose();
  }

  const options = CATEGORIES.filter((c) => !!c.income === tx.amountCents > 0 || c.name === "Transferências" || c.name === tx.category);

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="edit-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="edit-title">Corrigir categoria</h2>
        <p className="muted">
          {tx.merchant} · {money(tx.amountCents)} · {dateBR(tx.date)}
        </p>
        <div className="cat-grid" role="radiogroup" aria-label="Categoria">
          {options.map((c) => (
            <button key={c.name} role="radio" aria-checked={category === c.name} className={`cat-opt ${category === c.name ? "on" : ""}`} onClick={() => setCat(c.name)}>
              <span aria-hidden>{c.icon}</span> {c.name}
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={makeRule} onChange={(e) => setMakeRule(e.target.checked)} /> Criar regra: sempre que a descrição tiver
        </label>
        {makeRule && (
          <div className="rule-row">
            <input value={pattern} onChange={(e) => setPattern(e.target.value.toUpperCase())} aria-label="Trecho da regra" />
            <span className="muted small">{matches === null ? "…" : `${matches} transação(ões) batem com esse trecho`}</span>
          </div>
        )}
        <p className="muted small">Mesmo sem regra, o app aprende com a correção e revisa os palpites parecidos.</p>
        <div className="modal-actions">
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" onClick={save} disabled={saving || (makeRule && !pattern.trim())}>
            Salvar
          </button>
        </div>
      </div>
    </div>
  );
}
