import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { clearAll, db, deleteRule, saveBudget } from "../data/db";
import { BUILTIN_RULES, CATEGORIES, categoryOf } from "../domain/categories";
import { money } from "../format";

export default function Settings() {
  const rules = useLiveQuery(() => db.rules.toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.toArray(), []) ?? [];
  const count = useLiveQuery(() => db.txs.count(), []);
  const [showBuiltin, setShowBuiltin] = useState(false);

  return (
    <section className="page">
      <h1>Ajustes</h1>
      <div className="grid-2">
        <div className="card">
          <h2>Orçamento mensal por categoria</h2>
          <p className="muted small">Deixe em branco para não acompanhar a categoria.</p>
          <div className="budget-form">
            {CATEGORIES.filter((c) => !c.income && c.name !== "Transferências").map((c) => {
              const b = budgets.find((x) => x.category === c.name);
              return (
                <label key={c.name} className="budget-input">
                  <span>
                    {c.icon} {c.name}
                  </span>
                  <span className="money-input">
                    R$
                    <input
                      inputMode="decimal"
                      placeholder="—"
                      defaultValue={b ? (b.limitCents / 100).toString().replace(".", ",") : ""}
                      key={b?.limitCents ?? "none"}
                      onBlur={(e) => {
                        const v = Math.round(Number(e.target.value.replace(/\./g, "").replace(",", ".")) * 100);
                        saveBudget(c.name, Number.isFinite(v) ? v : 0);
                      }}
                      aria-label={`Orçamento de ${c.name}`}
                    />
                  </span>
                </label>
              );
            })}
          </div>
        </div>
        <div className="card">
          <h2>Suas regras</h2>
          {rules.length ? (
            <ul className="list">
              {rules.map((r) => (
                <li key={r.id}>
                  <span>
                    “{r.pattern}” → {categoryOf(r.category).icon} {r.category}
                  </span>
                  <button className="link-btn danger" onClick={() => deleteRule(r.id)} aria-label={`Apagar regra ${r.pattern}`}>
                    apagar
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nenhuma ainda. Ao corrigir uma categoria em Transações, marque “Criar regra”.</p>
          )}
          <button className="link-btn" onClick={() => setShowBuiltin(!showBuiltin)}>
            {showBuiltin ? "Esconder" : "Ver"} as {BUILTIN_RULES.length} regras prontas
          </button>
          {showBuiltin && (
            <p className="muted small builtin">
              {BUILTIN_RULES.map(([p, c]) => `${p.trim()} → ${c}`).join(" · ")}
            </p>
          )}

          <h2 className="mt">Seus dados</h2>
          <p className="muted small">
            {count ?? "…"} transações guardadas só neste navegador (IndexedDB). Nada é enviado para servidor.
          </p>
          <button
            className="btn danger"
            disabled={!count && !rules.length && !budgets.length}
            onClick={async () => {
              if (confirm("Apagar todas as transações, regras e orçamentos deste navegador? Não dá para desfazer.")) await clearAll();
            }}
          >
            Apagar tudo
          </button>
          <p className="muted small mt">
            Total orçado: {money(budgets.reduce((s, b) => s + b.limitCents, 0))} por mês.
          </p>
        </div>
      </div>
    </section>
  );
}
