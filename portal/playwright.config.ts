import { defineConfig, devices } from "@playwright/test";

// Lokal kjøring kan flytte porten: E2E_PORT=3105 pnpm exec playwright test
const port = process.env.E2E_PORT ?? "3100";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  // Lokalt kompilerer dev-serveren hver rute ved første treff, og den første
  // navigasjonen dit kan ta over 5 s. CI kjører produksjonsbygg og beholder
  // standardgrensen.
  expect: { timeout: process.env.CI ? 5_000 : 15_000 },
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /vertical-learning-slice\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Læringsreisen fører samme demostudent gjennom prøve, innlevering,
      // praksis og oppmøte som enkelttestene bruker. Den kjøres derfor alene
      // til slutt, så testene ikke endrer hverandres data underveis.
      name: "journey",
      testMatch: /vertical-learning-slice\.spec\.ts/,
      dependencies: ["chromium"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `pnpm dev --hostname 127.0.0.1 --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    // `next dev` bruker mer enn 60 s på å svare første gang på denne maskinen.
    timeout: 180_000,
  },
});
