import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { BudgetBar, CategoryBars, MonthlyBars } from "../components/charts";
import { db } from "../data/db";
import { categoryOf } from "../domain/categories";
import { needsReview, budgetStatus, findRecurring, monthLabel, monthlySeries, monthOf, shiftMonth, summarizeMonth, topMerchants } from "../domain/insights";
import type { Transaction } from "../domain/types";
import { dateBR, money } from "../format";
import { go } from "../lib";
import Import from "./Import";

export default function Dashboard({ txs, month }: { txs: Transaction[]; month: string | null }) {
  const budgets = useLiveQuery(() => db.budgets.toArray(), []) ?? [];
  const months = useMemo(() => [...new Set(txs.map((t) => monthOf(t.date)))].sort(), [txs]);

  if (txs.length === 0) {
    return (
      <section className="page">
        <div className="hero">
          <h1>Para onde vai o seu dinheiro?</h1>
          <p>
            Importe o extrato do banco e o Extrato Claro categoriza cada gasto sozinho, mostra os gastos recorrentes e acompanha seu orçamento.
            <strong> Tudo roda no seu navegador: o arquivo não é enviado para nenhum servidor.</strong>
          </p>
        </div>
        <Import compact />
      </section>
    );
  }

  const current = month && months.includes(month) ? month : months[months.length - 1];
  const idx = months.indexOf(current);
  const summary = summarizeMonth(txs, current);
  const prev = summarizeMonth(txs, shiftMonth(current, -1));
  const series = monthlySeries(txs, current, 6);
  const recurring = findRecurring(txs);
  const top = topMerchants(txs, current);
  const status = budgetStatus(budgets, summary);
  const pending = txs.filter((t) => monthOf(t.date) === current && needsReview(t)).length;
  const setMonth = (m: string) => go("/", { mes: m });
  const delta = prev.expenseCents > 0 ? (summary.expenseCents - prev.expenseCents) / prev.expenseCents : null;

  return (
    <section className="page">
      <div className="month-bar">
        <button className="icon-btn" disabled={idx <= 0} onClick={() => setMonth(months[idx - 1])} aria-label="Mês anterior">
          ‹
        </button>
        <h1>{monthLabel(current, true)}</h1>
        <button className="icon-btn" disabled={idx >= months.length - 1} onClick={() => setMonth(months[idx + 1])} aria-label="Próximo mês">
          ›
        </button>
      </div>

      <div className="kpis">
        <div className="kpi">
          <span className="kpi-label">Entradas</span>
          <strong>{money(summary.incomeCents)}</strong>
        </div>
        <div className="kpi">
          <span className="kpi-label">Saídas</span>
          <strong>{money(summary.expenseCents)}</strong>
          {delta !== null && (
            <small className="muted">
              {delta > 0 ? "▲" : "▼"} {Math.abs(Math.round(delta * 100))}% em relação a {monthLabel(shiftMonth(current, -1))}
            </small>
          )}
        </div>
        <div className="kpi">
          <span className="kpi-label">Saldo do mês</span>
          <strong className={summary.balanceCents < 0 ? "neg" : "pos"}>{money(summary.balanceCents)}</strong>
        </div>
      </div>

      {pending > 0 && (
        <button className="notice" onClick={() => go("/transacoes", { mes: current, revisar: "1" })}>
          🤔 {pending} transação(ões) deste mês foram categorizadas por palpite. <u>Revisar agora</u> — cada correção ensina o app.
        </button>
      )}

      <div className="grid-2">
        <div className="card">
          <h2>Gastos por categoria</h2>
          <p className="muted small">Clique numa categoria para ver as transações. Transferências entre contas e pagamento de fatura ficam de fora.</p>
          <CategoryBars items={summary.byCategory} total={summary.expenseCents} onSelect={(c) => go("/transacoes", { mes: current, cat: c })} />
        </div>
        <div className="card">
          <h2>Entradas e saídas nos últimos 6 meses</h2>
          <MonthlyBars series={series} current={current} onSelect={(m) => months.includes(m) && setMonth(m)} />
        </div>
      </div>

      <div className="grid-3">
        <div className="card">
          <h2>Orçamento do mês</h2>
          {status.length ? (
            status.map((b) => <BudgetBar key={b.category} {...b} />)
          ) : (
            <p className="muted">
              Defina limites por categoria em <a href="#/ajustes">Ajustes</a> e acompanhe aqui.
            </p>
          )}
        </div>
        <div className="card">
          <h2>Gastos recorrentes</h2>
          {recurring.length ? (
            <>
              <ul className="list">
                {recurring.map((r) => (
                  <li key={r.merchant}>
                    <span>
                      {categoryOf(r.category).icon} {r.merchant}
                      <small className="muted meta">em {r.months} meses · último em {dateBR(r.lastDate)}</small>
                    </span>
                    <strong>{money(r.averageCents)}</strong>
                  </li>
                ))}
              </ul>
              <p className="muted small">
                Total por mês: <strong>{money(recurring.reduce((s, r) => s + r.averageCents, 0))}</strong>. Mesmo estabelecimento, valor parecido, 3+ meses.
              </p>
            </>
          ) : (
            <p className="muted">Precisa de pelo menos 3 meses de extrato para detectar assinaturas e contas fixas.</p>
          )}
        </div>
        <div className="card">
          <h2>Onde mais gastou</h2>
          <ol className="list">
            {top.map((t) => (
              <li key={t.merchant}>
                <button className="link-btn" onClick={() => go("/transacoes", { mes: current, q: t.merchant })}>
                  {t.merchant}
                </button>
                <strong>{money(t.cents)}</strong>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
