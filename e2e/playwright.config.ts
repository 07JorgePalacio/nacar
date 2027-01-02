import { defineConfig, devices } from '@playwright/test';

const BD_URL = process.env.BD_URL ?? 'postgres://nacar:nacar_local@127.0.0.1:5544/nacar_e2e';
/** Puertos propios: las pruebas no chocan con `npm run dev`. */
const API = 'http://127.0.0.1:3190';
const WEB = 'http://127.0.0.1:5190';

export default defineConfig({
  testDir: 'pruebas',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: WEB, locale: 'es-CO', timezoneId: 'America/Bogota', trace: 'retain-on-failure' },
  projects: [
    { name: 'escritorio', use: devices['Desktop Chrome'] },
    { name: 'celular', use: devices['Pixel 7'] },
  ],
  webServer: [
    {
      command: 'node preparar.ts && node ../backend/src/servidor.ts',
      url: `${API}/salud`,
      env: { BD_URL, PUERTO: '3190' },
      reuseExistingServer: false,
    },
    {
      // Prueba la versión construida, que es la que se publica.
      command: 'npm run construir -w frontend && npm exec -w frontend -- vite preview --port 5190 --strictPort',
      cwd: '..',
      url: WEB,
      env: { API_URL: API },
      reuseExistingServer: false,
    },
  ],
});
