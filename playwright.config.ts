import { defineConfig, devices } from '@playwright/test'

const PORT = 4173

export default defineConfig({
  testDir: 'tests/e2e',
  // Un par un : le test de mise à jour remplace des fichiers de dist pendant qu'il tourne.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: `http://localhost:${PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  },
  // Teste l'application construite, comme celle qui sera en ligne.
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
    // Sans arrêt propre, Vite garde un verrou et le lancement suivant peut échouer.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 2000 },
  },
})
