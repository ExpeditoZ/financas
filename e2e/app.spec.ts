import { expect, test, type Page } from "@playwright/test";

const file = (name: string, text: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text, "utf8") });

async function upload(page: Page, name: string, text: string) {
  await page.goto("./#/importar");
  await page.getByTestId("file-input").setInputFiles(file(name, text));
}

test("primeira visita: explica o app e carrega os extratos de exemplo", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Para onde vai o seu dinheiro?" })).toBeVisible();
  await page.getByRole("button", { name: "Testar com extratos de exemplo" }).click();

  await expect(page.getByRole("heading", { name: "Novembro de 2026" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Moradia: R\$ 1\.100,00/ })).toBeVisible();
  // Gastos recorrentes detectados nos 5 meses de exemplo
  const recurring = page.locator(".card", { hasText: "Gastos recorrentes" });
  await expect(recurring).toContainText("ALUGUEL APTO 202");
  await expect(recurring).toContainText("NETFLIX.COM");
  // Pagamento da fatura do cartão não conta como gasto (senão contaria duas vezes)
  await expect(page.locator(".hbars")).not.toContainText("Transferências");

  // Navegação entre meses e visão em tabela do gráfico
  await page.getByRole("button", { name: "Mês anterior" }).click();
  await expect(page.getByRole("heading", { name: "Outubro de 2026" })).toBeVisible();
  await page.getByRole("button", { name: "Ver tabela" }).click();
  await expect(page.locator(".data-table")).toContainText("out/26");
});

test("importa CSV, não duplica ao reimportar e explica arquivos inválidos", async ({ page }) => {
  const csv = "Data;Descrição;Valor\n03/11/2026;Compra no débito - IFOOD *PIZZARIA;-45,90\n05/11/2026;Salário Empresa X;3.500,00\n06/11/2026;Uber *Trip;-18,40";
  await upload(page, "nubank.csv", csv);
  await expect(page.locator(".result.ok")).toContainText("3 novas transações");
  await page.getByTestId("file-input").setInputFiles(file("nubank.csv", csv));
  await expect(page.locator(".result.ok")).toContainText("0 novas transações · 3 já importadas antes");
  await page.getByTestId("file-input").setInputFiles(file("planilha.csv", "nome,idade\nAna,30"));
  await expect(page.locator(".result.err")).toContainText("Não encontrei as colunas de data e valor");

  await page.goto("./#/transacoes");
  await expect(page.locator(".tx-table")).toContainText("IFOOD PIZZARIA");
  await expect(page.getByRole("button", { name: /Categoria Alimentação, definida por regra pronta/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Categoria Salário/ })).toBeVisible();
});

test("corrigir com regra aplica nas parecidas; apagar a regra desfaz", async ({ page }) => {
  await upload(page, "conta.csv", "Data;Descrição;Valor\n01/11/2026;Pet Shop Amigo Fiel;-120,00\n10/11/2026;Pet Shop Bicho Feliz;-80,00");
  await page.goto("./#/transacoes?revisar=1");
  await expect(page.locator(".tx-table tbody tr")).toHaveCount(2);

  await page.getByRole("button", { name: /Categoria Outros/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Corrigir categoria" });
  await dialog.getByRole("radio", { name: /Compras/ }).click();
  await dialog.getByLabel("Trecho da regra").fill("PET SHOP");
  await expect(dialog).toContainText("2 transação(ões) batem com esse trecho");
  await dialog.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByText("Nada encontrado com esses filtros.")).toBeVisible(); // nenhum palpite sobrando
  await page.goto("./#/transacoes?cat=Compras");
  await expect(page.locator(".tx-table tbody tr")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /definida por sua regra/ })).toBeVisible();

  await page.goto("./#/ajustes");
  await expect(page.getByText("“PET SHOP” → 🛍️ Compras")).toBeVisible();
  await page.getByRole("button", { name: "Apagar regra PET SHOP" }).click();
  await page.goto("./#/transacoes?cat=Compras");
  await expect(page.locator(".tx-table tbody tr")).toHaveCount(1); // a corrigida à mão continua
});

test("orçamento avisa quando estoura", async ({ page }) => {
  await upload(page, "conta.csv", "Data;Descrição;Valor\n01/11/2026;Supermercado Bom Preço;-150,00\n02/11/2026;Padaria Central;-20,00");
  await page.goto("./#/ajustes");
  await page.getByLabel("Orçamento de Mercado").fill("100");
  await page.getByLabel("Orçamento de Alimentação").fill("200");
  await page.getByLabel("Orçamento de Alimentação").blur();
  await page.goto("./#/");
  const budget = page.locator(".card", { hasText: "Orçamento do mês" });
  await expect(budget.locator(".budget", { hasText: "Mercado" })).toContainText("⛔ Estourou");
  await expect(budget.locator(".budget", { hasText: "Mercado" })).toContainText("R$ 150,00 de R$ 100,00 · 150%");
  await expect(budget.locator(".budget", { hasText: "Alimentação" })).toContainText("✓ Dentro");
});

test("exporta as transações categorizadas em CSV", async ({ page }) => {
  await upload(page, "conta.csv", "Data;Descrição;Valor\n01/11/2026;Netflix.com;-55,90");
  await page.goto("./#/transacoes");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "⬇ Exportar CSV" }).click()]);
  expect(download.suggestedFilename()).toBe("extrato-claro.csv");
  const text = await download.createReadStream().then(async (s) => {
    const chunks: Buffer[] = [];
    for await (const c of s) chunks.push(c as Buffer);
    return Buffer.concat(chunks).toString("utf8");
  });
  expect(text).toContain("Data;Descrição;Estabelecimento;Categoria;Valor;Conta");
  expect(text).toContain("01/11/2026;Netflix.com;NETFLIX.COM;Assinaturas;-55,90;conta");
});
