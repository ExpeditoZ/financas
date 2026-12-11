export interface Category {
  name: string;
  icon: string;
  income?: boolean;
}

/**
 * Categorias não têm cor própria de propósito: com 14 categorias, cores
 * seriam impossíveis de distinguir. Nos gráficos, a identidade vem do rótulo.
 */
export const CATEGORIES: Category[] = [
  { name: "Mercado", icon: "🛒" },
  { name: "Alimentação", icon: "🍔" },
  { name: "Transporte", icon: "🚗" },
  { name: "Moradia", icon: "🏠" },
  { name: "Contas", icon: "💡" },
  { name: "Saúde", icon: "💊" },
  { name: "Educação", icon: "📚" },
  { name: "Lazer", icon: "🎉" },
  { name: "Assinaturas", icon: "📺" },
  { name: "Compras", icon: "🛍️" },
  { name: "Transferências", icon: "🔁" },
  { name: "Outros", icon: "📦" },
  { name: "Salário", icon: "💼", income: true },
  { name: "Outras entradas", icon: "💰", income: true },
];

export const byName = new Map(CATEGORIES.map((c) => [c.name, c]));
export const categoryOf = (name: string) => byName.get(name) ?? byName.get("Outros")!;
export const DEFAULT_EXPENSE = "Outros";
export const DEFAULT_INCOME = "Outras entradas";

/**
 * Regras prontas para o comércio brasileiro mais comum. O usuário pode criar
 * as próprias, que têm prioridade sobre estas.
 */
export const BUILTIN_RULES: [string, string][] = [
  ["IFOOD", "Alimentação"], ["RAPPI", "Alimentação"], ["RESTAURANTE", "Alimentação"], ["LANCHONETE", "Alimentação"],
  ["PADARIA", "Alimentação"], ["PIZZARIA", "Alimentação"], ["BURGER", "Alimentação"], ["MCDONALDS", "Alimentação"], ["CAFE", "Alimentação"],
  ["SUPERMERCADO", "Mercado"], ["MERCADINHO", "Mercado"], ["ATACADAO", "Mercado"], ["ASSAI", "Mercado"], ["CARREFOUR", "Mercado"],
  ["PAO DE ACUCAR", "Mercado"], ["MERCADO", "Mercado"], ["HORTIFRUTI", "Mercado"],
  ["UBER", "Transporte"], ["99APP", "Transporte"], ["99 POP", "Transporte"], ["POSTO", "Transporte"], ["SHELL", "Transporte"],
  ["IPIRANGA", "Transporte"], ["PETROBRAS", "Transporte"], ["ESTACIONAMENTO", "Transporte"], ["PEDAGIO", "Transporte"], ["SEM PARAR", "Transporte"],
  ["ALUGUEL", "Moradia"], ["CONDOMINIO", "Moradia"], ["IPTU", "Moradia"],
  ["ENEL", "Contas"], ["CAGECE", "Contas"], ["SABESP", "Contas"], ["CEMIG", "Contas"], ["NEOENERGIA", "Contas"], ["CLARO", "Contas"],
  ["VIVO", "Contas"], ["TIM ", "Contas"], ["OI FIBRA", "Contas"], ["INTERNET", "Contas"],
  ["FARMACIA", "Saúde"], ["DROGASIL", "Saúde"], ["DROGARIA", "Saúde"], ["PAGUE MENOS", "Saúde"], ["RAIA", "Saúde"], ["UNIMED", "Saúde"],
  ["HAPVIDA", "Saúde"], ["CLINICA", "Saúde"], ["LABORATORIO", "Saúde"], ["ACADEMIA", "Saúde"], ["SMART FIT", "Saúde"],
  ["ESCOLA", "Educação"], ["FACULDADE", "Educação"], ["UDEMY", "Educação"], ["ALURA", "Educação"], ["LIVRARIA", "Educação"], ["CURSO", "Educação"],
  ["NETFLIX", "Assinaturas"], ["SPOTIFY", "Assinaturas"], ["DISNEY", "Assinaturas"], ["PRIME VIDEO", "Assinaturas"], ["AMAZON PRIME", "Assinaturas"],
  ["YOUTUBE", "Assinaturas"], ["MAX ", "Assinaturas"], ["GLOBOPLAY", "Assinaturas"], ["APPLE.COM", "Assinaturas"], ["GOOGLE ONE", "Assinaturas"],
  ["CINEMA", "Lazer"], ["INGRESSO", "Lazer"], ["SYMPLA", "Lazer"], ["STEAM", "Lazer"], ["BAR ", "Lazer"],
  ["AMAZON", "Compras"], ["MERCADOLIVRE", "Compras"], ["MERCADO LIVRE", "Compras"], ["SHOPEE", "Compras"], ["MAGALU", "Compras"],
  ["MAGAZINE", "Compras"], ["RENNER", "Compras"], ["RIACHUELO", "Compras"], ["C&A", "Compras"], ["ALIEXPRESS", "Compras"],
  ["SALARIO", "Salário"], ["PROVENTOS", "Salário"], ["FOLHA DE PAGAMENTO", "Salário"],
  ["TRANSFERENCIA", "Transferências"], ["TED ", "Transferências"], ["DOC ", "Transferências"],
  // Pagar a fatura do cartão e mover dinheiro para a poupança não é gasto: evita contar duas vezes.
  ["PAGAMENTO FATURA", "Transferências"], ["FATURA CARTAO", "Transferências"], ["PAGAMENTO RECEBIDO", "Transferências"],
  ["POUPANCA", "Transferências"], ["APLICACAO", "Transferências"], ["RESGATE", "Transferências"],
];
