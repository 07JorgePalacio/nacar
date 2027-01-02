import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { CLAVE_DEMO } from '../../backend/src/infraestructura/bd/semilla.ts';

export const entrar = async (page: Page, rol: 'duena' | 'recepcion' | 'profesional' = 'duena') => {
  await page.goto('/entrar');
  await page.getByLabel('Correo').fill(`${rol}@example.com`);
  await page.getByLabel('Clave').fill(CLAVE_DEMO);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/agenda/);
};
/** Falla con cualquier problema WCAG 2.1 AA que axe detecte o si la página se sale a lo ancho. */
export const exigirAccesible = async (page: Page) => {
  expect(await page.evaluate('document.documentElement.scrollWidth - innerWidth')).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
};

/** Fecha local `AAAA-MM-DD` de un día ISO (1 = lunes), a tantas semanas de la actual. */
export const diaFuturo = (semanas: number, diaIso: number): string => {
  const hoy = new Date(`${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })}T12:00:00Z`);
  const isoHoy = hoy.getUTCDay() || 7;
  hoy.setUTCDate(hoy.getUTCDate() + semanas * 7 + diaIso - isoHoy);
  return hoy.toISOString().slice(0, 10);
};

/** Elige la primera hora libre a la vista en el selector de horas. */
export const elegirPrimeraHora = async (page: Page) => {
  const hora = page
    .locator('label')
    .filter({ hasText: /^\d{1,2}:\d{2}/ })
    .first();
  await hora.click();
  await expect(hora.getByRole('radio')).toBeChecked();
};
