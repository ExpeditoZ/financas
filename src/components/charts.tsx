import { useState, type ReactNode } from "react";
import { categoryOf } from "../domain/categories";
import { monthLabel, type MonthSummary } from "../domain/insights";
import { money, moneyShort, pct } from "../format";

/** Tooltip simples que segue o mouse/dedo dentro do gráfico. */
function useTooltip() {
  const [tip, setTip] = useState<{ x: number; y: number; content: ReactNode } | null>(null);
  const bind = (content: ReactNode) => ({
    onMouseMove: (e: React.MouseEvent) => {
      const box = (e.currentTarget.closest(".chart-box") as HTMLElement).getBoundingClientRect();
      setTip({ x: e.clientX - box.left, y: e.clientY - box.top, content });
    },
    onMouseLeave: () => setTip(null),
    onFocus: (e: React.FocusEvent) => {
      const box = (e.currentTarget.closest(".chart-box") as HTMLElement).getBoundingClientRect();
      const r = e.currentTarget.getBoundingClientRect();
      setTip({ x: r.left - box.left + r.width / 2, y: r.top - box.top, content });
    },
    onBlur: () => setTip(null),
  });
  const node = tip ? (
    <div className="tooltip" style={{ left: tip.x, top: tip.y }} role="tooltip">
      {tip.content}
    </div>
  ) : null;
  return { bind, node };
}

/**
 * Gastos por categoria: barras horizontais em um único tom (a identidade vem
 * do rótulo, não da cor), ordenadas do maior para o menor.
 */
export function CategoryBars({ items, total, onSelect }: { items: { category: string; cents: number; count: number }[]; total: number; onSelect?: (c: string) => void }) {
  const { bind, node } = useTooltip();
  const max = Math.max(1, ...items.map((i) => i.cents));
  if (items.length === 0) return <p className="muted">Nenhum gasto neste mês.</p>;
  return (
    <div className="chart-box">
      <ul className="hbars">
        {items.map((i) => (
          <li key={i.category}>
            <button
              className="hbar-row"
              onClick={() => onSelect?.(i.category)}
              {...bind(
                <>
                  <strong>{i.category}</strong>
                  <span>{money(i.cents)}</span>
                  <span className="muted">
                    {i.count} transação(ões) · {pct(i.cents / total)} dos gastos
                  </span>
                </>,
              )}
              aria-label={`${i.category}: ${money(i.cents)}, ${pct(i.cents / total)} dos gastos. Ver transações.`}
            >
              <span className="hbar-label">
                <span aria-hidden>{categoryOf(i.category).icon}</span> {i.category}
              </span>
              <span className="hbar-track">
                <span className="hbar" style={{ width: `${Math.max(1.5, (i.cents / max) * 100)}%` }} />
              </span>
              <span className="hbar-value">
                {money(i.cents)} <small className="muted">{pct(i.cents / total)}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {node}
    </div>
  );
}

/** Entradas x saídas por mês: barras agrupadas, 2 séries, um eixo só, com tabela alternativa. */
export function MonthlyBars({ series, current, onSelect }: { series: MonthSummary[]; current: string; onSelect?: (m: string) => void }) {
  const { bind, node } = useTooltip();
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...series.flatMap((s) => [s.incomeCents, s.expenseCents]));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);

  return (
    <div className="chart-box">
      <div className="chart-head">
        <div className="legend" aria-hidden>
          <span>
            <i className="sw sw-in" /> Entradas
          </span>
          <span>
            <i className="sw sw-out" /> Saídas
          </span>
        </div>
        <button className="link-btn" onClick={() => setTable(!table)}>
          {table ? "Ver gráfico" : "Ver tabela"}
        </button>
      </div>
      {table ? (
        <table className="data-table">
          <thead>
            <tr>
              <th>Mês</th>
              <th>Entradas</th>
              <th>Saídas</th>
              <th>Saldo</th>
            </tr>
          </thead>
          <tbody>
            {series.map((s) => (
              <tr key={s.month}>
                <td>{monthLabel(s.month)}</td>
                <td>{money(s.incomeCents)}</td>
                <td>{money(s.expenseCents)}</td>
                <td className={s.balanceCents < 0 ? "neg" : ""}>{money(s.balanceCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="vchart">
          <div className="y-axis" aria-hidden>
            {ticks
              .slice()
              .reverse()
              .map((t) => (
                <span key={t}>{moneyShort(t)}</span>
              ))}
          </div>
          <div className="plot">
            {ticks.map((t) => (
              <div key={t} className="grid" style={{ bottom: `calc(1.4rem + (100% - 1.4rem) * ${t / top})` }} />
            ))}
            {series.map((s) => (
              <button
                key={s.month}
                className={`group ${s.month === current ? "current" : ""}`}
                onClick={() => onSelect?.(s.month)}
                aria-label={`${monthLabel(s.month, true)}: entradas ${money(s.incomeCents)}, saídas ${money(s.expenseCents)}`}
                {...bind(
                  <>
                    <strong>{monthLabel(s.month, true)}</strong>
                    <span>
                      <i className="sw sw-in" /> Entradas {money(s.incomeCents)}
                    </span>
                    <span>
                      <i className="sw sw-out" /> Saídas {money(s.expenseCents)}
                    </span>
                    <span className="muted">Saldo {money(s.balanceCents)}</span>
                  </>,
                )}
              >
                <span className="bars">
                  <span className="vbar in" style={{ height: `${(s.incomeCents / top) * 100}%` }} />
                  <span className="vbar out" style={{ height: `${(s.expenseCents / top) * 100}%` }} />
                </span>
                <span className="x-label">{monthLabel(s.month)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {node}
    </div>
  );
}

function niceStep(max: number) {
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (raw <= m * mag) return m * mag;
  return 10 * mag;
}

/** Barra de orçamento: cor de status SEMPRE acompanhada de ícone e texto. */
export function BudgetBar({ category, icon, spentCents, limitCents, ratio }: { category: string; icon: string; spentCents: number; limitCents: number; ratio: number }) {
  const status = ratio > 1 ? { cls: "critical", label: "⛔ Estourou" } : ratio >= 0.8 ? { cls: "warning", label: "⚠️ Perto do limite" } : { cls: "good", label: "✓ Dentro" };
  return (
    <div className="budget">
      <div className="budget-top">
        <span>
          {icon} {category}
        </span>
        <span className={`budget-status ${status.cls}`}>{status.label}</span>
      </div>
      <div className="budget-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)} aria-label={`${category}: ${pct(ratio)} do orçamento`}>
        <span className={`budget-fill ${status.cls}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      </div>
      <small className="muted">
        {money(spentCents)} de {money(limitCents)} · {pct(ratio)}
      </small>
    </div>
  );
}
