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
/** Falla con cualquier problema WCAG 2.1 AA que axe detecte. */
export const exigirAccesible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
};
