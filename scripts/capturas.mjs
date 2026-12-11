// Gera as capturas de tela do README (precisa do preview rodando: npm run preview)
import { chromium, devices } from "@playwright/test";

const BASE = process.env.BASE ?? "http://localhost:4177/financas/";
const browser = await chromium.launch();
const opts = { locale: "pt-BR", timezoneId: "America/Fortaleza", colorScheme: "light" };

async function withSamples(page) {
  await page.goto(BASE);
  await page.getByRole("button", { name: "Testar com extratos de exemplo" }).click();
  await page.getByRole("heading", { name: "Novembro de 2026" }).waitFor();
}

const desk = await browser.newPage({ viewport: { width: 1280, height: 860 }, ...opts });
await desk.goto(BASE + "#/ajustes");
for (const [c, v] of [["Mercado", "800"], ["Alimentação", "250"], ["Transporte", "400"], ["Lazer", "150"]]) await desk.getByLabel(`Orçamento de ${c}`).fill(v);
await desk.getByLabel("Orçamento de Lazer").blur();
await withSamples(desk);
await desk.waitForTimeout(500);
await desk.screenshot({ path: "docs/painel.png" });
await desk.screenshot({ path: "docs/painel-completo.png", fullPage: true });
await desk.goto(BASE + "#/transacoes?revisar=1");
await desk.getByRole("button", { name: /Categoria Outros/ }).first().click();
await desk.getByRole("dialog").getByRole("radio", { name: /Compras/ }).click();
await desk.waitForTimeout(300);
await desk.screenshot({ path: "docs/corrigir-categoria.png" });

const phone = await browser.newPage({ ...devices["Pixel 7"], ...opts });
await withSamples(phone);
await phone.waitForTimeout(400);
await phone.screenshot({ path: "docs/painel-celular.png" });
await browser.close();
console.log("capturas geradas");
