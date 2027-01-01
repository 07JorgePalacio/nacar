import { expect, test } from '@playwright/test';
import { entrar, exigirAccesible } from './ayudas.ts';

test('sin sesión lleva a la entrada; con sesión abre la agenda y permite salir', async ({ page }) => {
  await page.goto('/clientes');
  await expect(page).toHaveURL(/\/entrar/);
  await exigirAccesible(page);
  await entrar(page);
  await expect(page.getByText('Modo de prueba')).toBeVisible();
  await exigirAccesible(page);
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page).toHaveURL(/\/entrar/);
});

test('una profesional no ve la configuración', async ({ page }) => {
  await entrar(page, 'profesional');
  await expect(page.getByRole('link', { name: 'Clientas' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ajustes' })).toHaveCount(0);
});
