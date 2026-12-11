const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const money = (cents: number) => brl.format(cents / 100).replace(/ /g, " ");
export const moneyShort = (cents: number) => {
  const v = Math.abs(cents) / 100;
  const s = v >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  return `${cents < 0 ? "−" : ""}R$ ${s}`;
};
export const dateBR = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
};
export const pct = (x: number) => `${Math.round(x * 100)}%`;
