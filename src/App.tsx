import Dashboard from "./pages/Dashboard";
import Import from "./pages/Import";
import Settings from "./pages/Settings";
import Transactions from "./pages/Transactions";
import { useRoute, useTxs } from "./lib";

const NAV = [
  { path: "/", label: "Painel", icon: "📊" },
  { path: "/transacoes", label: "Transações", icon: "🧾" },
  { path: "/importar", label: "Importar", icon: "⬆" },
  { path: "/ajustes", label: "Ajustes", icon: "⚙" },
];

export default function App() {
  const [path, params] = useRoute();
  const txs = useTxs();

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#/">
          <span className="logo" aria-hidden>
            📊
          </span>
          Extrato Claro
        </a>
        <nav aria-label="Principal">
          {NAV.map((n) => (
            <a key={n.path} href={`#${n.path}`} className={path === n.path ? "on" : ""} aria-current={path === n.path ? "page" : undefined}>
              <span aria-hidden>{n.icon}</span> {n.label}
            </a>
          ))}
        </nav>
      </header>
      <main>
        {txs === undefined ? (
          <p className="muted page">Carregando…</p>
        ) : path === "/transacoes" ? (
          <Transactions txs={txs} params={params} />
        ) : path === "/importar" ? (
          <Import />
        ) : path === "/ajustes" ? (
          <Settings />
        ) : (
          <Dashboard txs={txs} month={params.get("mes")} />
        )}
      </main>
      <footer className="foot muted small">
        Seus dados ficam só neste navegador · Projeto de portfólio ·{" "}
        <a href="https://github.com/ExpeditoZ/financas" target="_blank" rel="noreferrer">
          código no GitHub
        </a>
      </footer>
    </div>
  );
}
