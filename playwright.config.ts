import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:4176/financas/",
    locale: "pt-BR",
    timezoneId: "America/Fortaleza",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "celular", use: { ...devices["Pixel 7"] } },
  ],
  // Testa o build de produção, o mesmo que vai para o GitHub Pages.
  webServer: {
    command: "npm run build && npx vite preview --port 4176 --strictPort",
    url: "http://localhost:4176/financas/",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
