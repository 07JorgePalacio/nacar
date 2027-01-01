import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unitarias', include: ['pruebas/unitarias/**/*.test.ts'] } },
      {
        test: {
          name: 'integracion',
          include: ['pruebas/integracion/**/*.test.ts'],
          globalSetup: ['pruebas/preparar.ts'],
          testTimeout: 20_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
