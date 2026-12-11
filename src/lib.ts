import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "./data/db";
import type { Transaction } from "./domain/types";

export function useTxs(): Transaction[] | undefined {
  return useLiveQuery(() => db.txs.orderBy("date").reverse().toArray(), []);
}

/** Navegação simples por hash (#/painel, #/transacoes?cat=Mercado), boa para GitHub Pages. */
export function useRoute(): [string, URLSearchParams] {
  const read = () => {
    const [path, query = ""] = location.hash.replace(/^#/, "").split("?");
    return [path || "/", new URLSearchParams(query)] as [string, URLSearchParams];
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const go = (path: string, params?: Record<string, string>) => {
  const q = params ? new URLSearchParams(params).toString() : "";
  location.hash = q ? `${path}?${q}` : path;
};

export function download(name: string, content: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
