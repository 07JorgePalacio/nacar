import { expect, test, type Page } from '@playwright/test';
import { diaFuturo, entrar, exigirAccesible } from './ayudas.ts';

const abrirNueva = async (page: Page, fecha: string, clienta: string) => {
  await page.goto(`/agenda?fecha=${fecha}`);
  await page.getByRole('button', { name: 'Nueva cita' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Nueva cita' });
  await dialogo.getByLabel('Clienta', { exact: true }).fill(clienta);
  await dialogo
    .getByRole('list', { name: 'Resultados de clientas' })
    .getByRole('button', { name: new RegExp(clienta) })
    .click();
  await dialogo.getByLabel(/^Diseño de cejas/).check();
  await dialogo.getByLabel('Profesional para Diseño de cejas').selectOption({ label: 'Ana' });
  return dialogo;
};

test('agenda una cita, la mueve y la cancela con motivo', async ({ page }, info) => {
  const fecha = diaFuturo(info.project.name === 'celular' ? 4 : 3, 2);
  await entrar(page, 'recepcion');
  const nueva = await abrirNueva(page, fecha, 'Sofía');
  await nueva.getByLabel('Hora', { exact: true }).fill('10:00');
  await exigirAccesible(page);
  await nueva.getByRole('button', { name: 'Agendar cita' }).click();
  await expect(nueva).toBeHidden();

  const bloque = page.getByRole('button', { name: /Sofía.*Diseño de cejas/ });
  await expect(bloque).toHaveAccessibleName(/^10:00/);
  await exigirAccesible(page);
  await bloque.click();
  const detalle = page.getByRole('dialog', { name: 'Detalle de la cita' });
  await detalle.getByRole('button', { name: 'Mover', exact: true }).click();
  await detalle.getByLabel('Nueva hora').fill('11:30');
  await detalle.getByRole('button', { name: 'Guardar nuevo horario' }).click();
  await expect(page.getByText('Cita movida')).toBeVisible();
  await exigirAccesible(page);

  await detalle.getByRole('button', { name: 'Cancelar cita' }).click();
  const confirmar = detalle.getByRole('button', { name: 'Confirmar cancelación' });
  await expect(confirmar).toBeDisabled();
  await detalle.getByLabel('Clienta', { exact: true }).check();
  await detalle.getByLabel('Motivo de cancelación').fill('Se enfermó');
  await confirmar.click();
  await expect(detalle.getByText('Se enfermó').first()).toBeVisible();
  await expect(detalle.getByRole('button', { name: 'Restaurar' })).toBeVisible();
});

test('una serie crea las fechas de la vista previa y se cancela desde la mitad', async ({ page }, info) => {
  const celular = info.project.name === 'celular';
  const fecha = diaFuturo(celular ? 8 : 6, 3);
  await entrar(page);
  const nueva = await abrirNueva(page, fecha, 'Valentina');
  await nueva.getByLabel('Hora', { exact: true }).fill(celular ? '16:00' : '14:00');
  await nueva.getByLabel('Repetir esta cita').check();
  await nueva.getByLabel('Frecuencia').selectOption('dia');
  await nueva.getByLabel('Cada cuánto').fill('2');
  await nueva.getByLabel('Cantidad de citas').fill('4');
  // Miércoles, viernes, domingo (cerrado) y martes.
  await expect(nueva.getByText('Se crearán 4 de 4 citas')).toBeVisible();
  const agendar = nueva.getByRole('button', { name: 'Agendar serie' });
  await expect(agendar).toBeDisabled();
  await nueva.getByRole('button', { name: 'Omitir' }).click();
  await expect(nueva.getByText('Se crearán 3 de 4 citas')).toBeVisible();
  await exigirAccesible(page);
  const respuesta = page.waitForResponse((r) => r.url().endsWith('/v1/series') && r.request().method() === 'POST');
  await agendar.click();
  const serie = (await (await respuesta).json()) as {
    solicitadas: number;
    omitidas: string[];
    citas: { desde: string }[];
  };
  const sumar = (dias: number) => {
    const d = new Date(`${fecha}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  };
  expect(serie.citas.map((c) => c.desde.slice(0, 10))).toEqual([fecha, sumar(2), sumar(6)]);
  expect(serie.omitidas).toEqual([sumar(4)]);
  await expect(nueva).toBeHidden();

  await page.goto(`/agenda?fecha=${sumar(2)}`);
  await page.getByRole('button', { name: /Valentina.*Diseño de cejas/ }).click();
  const detalle = page.getByRole('dialog', { name: 'Detalle de la cita' });
  await detalle.getByRole('button', { name: 'Cancelar cita' }).click();
  await detalle.getByLabel('Negocio', { exact: true }).check();
  await detalle.getByLabel('Motivo de cancelación').fill('Cambio de plan');
  await expect(detalle.getByRole('button', { name: 'Confirmar cancelación' })).toBeDisabled();
  await detalle.getByLabel('Esta y las siguientes').check();
  await detalle.getByRole('button', { name: 'Confirmar cancelación' }).click();
  await expect(page.getByText('Se cancelaron 2 citas')).toBeVisible();
  await page.goto(`/agenda?fecha=${fecha}`);
  await expect(page.getByRole('button', { name: /Valentina.*Diseño de cejas.*Reservada/ })).toBeVisible();
});
