import { expect, test, type Page } from '@playwright/test';
import { elegirPrimeraHora, entrar, exigirAccesible } from './ayudas.ts';

/** Reserva unas cejas para la próxima semana y devuelve el enlace de gestión que entregó la API. */
const reservar = async (page: Page, nombre: string, celular: string): Promise<string> => {
  await page.goto('/r/estudio-demo');
  await expect(page.getByText('Modo de prueba')).toBeVisible();
  await exigirAccesible(page);
  await page.getByRole('button', { name: /Diseño de cejas/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  // Con varias profesionales posibles, "cualquiera" viene elegida.
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Semana siguiente' }).click();
  await elegirPrimeraHora(page);
  await exigirAccesible(page);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Celular').fill(celular);
  await page.getByLabel('Acepto la política de reserva').check();
  await page.getByLabel('Autorizo el tratamiento de mis datos personales').check();
  await exigirAccesible(page);
  const respuesta = page.waitForResponse((r) => r.url().endsWith('/reservas') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Reservar', exact: true }).click();
  const creada = await respuesta;
  expect(creada.status()).toBe(201);
  await expect(page.getByRole('heading', { name: 'Tu reserva quedó lista' })).toBeVisible();
  return ((await creada.json()) as { enlaceGestion: string }).enlaceGestion;
};
const fechaDeLaReserva = (page: Page) =>
  page.getByRole('region', { name: 'Detalle de la reserva' }).locator('dd').first().innerText();

test('reserva en línea, abre el enlace, cambia la fecha y cancela', async ({ page, browser }, info) => {
  const enlace = await reservar(page, 'Daniela', info.project.name === 'celular' ? '3005550101' : '3005550102');

  // Otro navegador, sin la sesión de quien reservó: solo cuenta el enlace.
  const otro = await browser.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota' });
  const gestion = await otro.newPage();
  const base = info.project.use.baseURL!;
  await gestion.goto(base + enlace);
  await expect(gestion.getByRole('heading', { name: 'Tu reserva' })).toBeVisible();
  expect(gestion.url()).not.toContain('#');
  await exigirAccesible(gestion);

  const antes = await fechaDeLaReserva(gestion);
  await gestion.getByRole('button', { name: 'Cambiar fecha' }).click();
  await gestion.getByRole('button', { name: 'Semana siguiente' }).click();
  await gestion.getByRole('button', { name: 'Semana siguiente' }).click();
  await elegirPrimeraHora(gestion);
  await gestion.getByRole('button', { name: 'Confirmar cambio' }).click();
  await expect(gestion.getByText('Fecha cambiada')).toBeVisible();
  expect(await fechaDeLaReserva(gestion)).not.toBe(antes);

  await gestion.getByRole('button', { name: 'Cancelar reserva' }).click();
  await gestion.getByLabel('Motivo (opcional)').fill('Viaje');
  await gestion.getByRole('button', { name: 'Confirmar cancelación' }).click();
  await expect(gestion.getByText('Tu reserva fue cancelada.')).toBeVisible();
  await expect(gestion.getByRole('button', { name: /Cancelar reserva|Cambiar fecha/ })).toHaveCount(0);
  await otro.close();

  // El enlace es de un solo uso.
  const tercero = await browser.newContext({ locale: 'es-CO' });
  const repetido = await tercero.newPage();
  await repetido.goto(base + enlace);
  await expect(repetido.getByRole('heading', { name: 'Este enlace ya se usó o venció' })).toBeVisible();
  await expect(repetido.getByRole('button', { name: 'Pedir nuevo enlace' })).toBeVisible();
  await tercero.close();
});

test('si la sede no permite cancelar en línea, no se ofrece en ninguna parte', async ({ page, browser }, info) => {
  const panel = await browser.newContext({ baseURL: info.project.use.baseURL!, locale: 'es-CO' });
  const duena = await panel.newPage();
  await entrar(duena);
  const permitir = async (cancelableEnLinea: boolean) => {
    const { sedes } = (await (await duena.request.get('/v1/sedes')).json()) as {
      sedes: { id: string; version: number }[];
    };
    const sede = sedes[0];
    const r = await duena.request.patch(`/v1/sedes/${sede!.id}`, {
      data: { version: sede!.version, cancelableEnLinea },
    });
    expect(r.status()).toBe(200);
  };
  await permitir(false);
  try {
    await reservar(page, 'Mariana', info.project.name === 'celular' ? '3005550103' : '3005550104');
    await page.getByRole('link', { name: 'Ver o cambiar mi reserva' }).click();
    await expect(page.getByRole('button', { name: 'Cambiar fecha' })).toBeVisible();
    await expect(page.getByText(/cancelar/i)).toHaveCount(0);
    const reserva = (await (await page.request.get('/v1/gestion')).json()) as {
      version: number;
      cancelable: boolean;
    };
    expect(reserva.cancelable).toBe(false);
  } finally {
    await permitir(true);
    await panel.close();
  }
});
