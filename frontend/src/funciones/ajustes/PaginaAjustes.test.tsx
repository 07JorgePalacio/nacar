import type { Sede, SesionActual, Usuario } from '@nacar/contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { PaginaAjustes } from './PaginaAjustes.tsx';

const SEDE_ID = '00000000-0000-4000-8000-000000000001';

const sedeBase: Sede = {
  id: SEDE_ID,
  nombre: 'Sede Norte',
  slug: 'sede-norte',
  direccion: 'Calle 100',
  telefono: '+573001234567',
  zonaHoraria: 'America/Bogota',
  activa: true,
  version: 2,
  pasoGrillaMin: 15,
  anticipacionMinimaMin: 60,
  anticipacionMaximaDias: 60,
  reservaEnLinea: true,
  cancelableEnLinea: true,
  modificableEnLinea: true,
  horasLimiteCambio: 24,
  maxCambiosCliente: 2,
  minutosVenceAnticipo: 30,
  textoPolitica: 'Llegar 10 minutos antes.',
  versionPolitica: 'v1',
};

const sesionConRol = (rol: Usuario['rol']): SesionActual => ({
  usuario: {
    id: '00000000-0000-4000-8000-000000000031',
    nombre: 'Ana',
    correo: 'ana@example.com',
    rol,
    profesionalId: null,
    activo: true,
  },
  empresa: { id: '00000000-0000-4000-8000-000000000099', nombre: 'Nácar Demo', slug: 'nacar-demo' },
  modoPrueba: true,
});

it('niega acceso a quien no tiene permiso configurar', async () => {
  simularApi({ 'GET /v1/sesion': { cuerpo: sesionConRol('recepcion') } });
  mostrar(<PaginaAjustes />);
  expect(await screen.findByRole('heading', { name: 'No tienes acceso a ajustes' })).toBeVisible();
});

it('crea sede nueva proponiendo slug desde el nombre y permitiendo editarlo', async () => {
  const u = userEvent.setup();
  const llamadas = simularApi({
    'GET /v1/sesion': { cuerpo: sesionConRol('duena') },
    'GET /v1/sedes': { cuerpo: { sedes: [sedeBase] } },
    'POST /v1/sedes': (cuerpo) => ({
      estado: 201,
      cuerpo: { ...sedeBase, id: '00000000-0000-4000-8000-000000000002', ...(cuerpo as Partial<Sede>) },
    }),
  });

  mostrar(<PaginaAjustes />);
  await screen.findByLabelText('Nombre de la sede');

  await u.click(screen.getByRole('button', { name: 'Nueva sede' }));
  const dialogo = screen.getByRole('dialog', { name: 'Nueva sede' });
  await u.type(within(dialogo).getByLabelText('Nombre'), 'Estudio Chapinero Alto');
  const slugInput = within(dialogo).getByLabelText('Enlace público (slug)');
  expect(slugInput).toHaveValue('estudio-chapinero-alto');

  await u.clear(slugInput);
  await u.type(slugInput, 'chapinero');
  await u.click(within(dialogo).getByRole('button', { name: 'Crear sede' }));

  const post = llamadas.find((l) => l.metodo === 'POST' && l.ruta === '/v1/sedes');
  expect(post?.cuerpo).toEqual({
    nombre: 'Estudio Chapinero Alto',
    slug: 'chapinero',
    direccion: '',
    telefono: '',
    zonaHoraria: 'America/Bogota',
  });
});

it('envía PATCH solo con lo cambiado, maneja CAMBIOS_PENDIENTES conservando texto y pregunta antes de perder cambios', async () => {
  const u = userEvent.setup();
  let versionActual = 2;

  const llamadas = simularApi({
    'GET /v1/sesion': { cuerpo: sesionConRol('duena') },
    'GET /v1/sedes': () => ({ cuerpo: { sedes: [{ ...sedeBase, version: versionActual }] } }),
    [`PATCH /v1/sedes/${SEDE_ID}`]: () => {
      versionActual = 3;
      return {
        estado: 409,
        cuerpo: { codigo: 'CAMBIOS_PENDIENTES', mensaje: 'Otra persona cambió esta sede.' },
      };
    },
  });

  mostrar(<PaginaAjustes />);
  const campoNombre = await screen.findByLabelText('Nombre de la sede');
  await u.clear(campoNombre);
  await u.type(campoNombre, 'Sede Norte Renovada');

  // Al intentar cambiar de sección con cambios sin guardar, pregunta antes
  await u.click(screen.getByRole('tab', { name: 'Reservas en línea' }));
  const dialogoSalir = screen.getByRole('dialog', { name: 'Cambios sin guardar' });
  await u.click(within(dialogoSalir).getByRole('button', { name: 'Seguir editando' }));
  expect(campoNombre).toHaveValue('Sede Norte Renovada');

  // Guardar envía solo version + nombre; ante 409 recarga, avisa y conserva lo escrito
  await u.click(screen.getByRole('button', { name: 'Guardar datos' }));

  const patch = llamadas.find((l) => l.metodo === 'PATCH' && l.ruta === `/v1/sedes/${SEDE_ID}`);
  expect(patch?.cuerpo).toEqual({ version: 2, nombre: 'Sede Norte Renovada' });
  expect(await screen.findByRole('alert')).toHaveTextContent('Otra persona cambió los datos de esta sede');
  expect(campoNombre).toHaveValue('Sede Norte Renovada');
});

it('en reservas en línea copia el enlace público, exige nueva versión si cambia la política y envía solo lo cambiado', async () => {
  const u = userEvent.setup();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

  const llamadas = simularApi({
    'GET /v1/sesion': { cuerpo: sesionConRol('duena') },
    'GET /v1/sedes': { cuerpo: { sedes: [sedeBase] } },
    [`PATCH /v1/sedes/${SEDE_ID}`]: (cuerpo) => ({ cuerpo: { ...sedeBase, ...(cuerpo as Partial<Sede>), version: 3 } }),
  });

  mostrar(<PaginaAjustes />);
  await u.click(await screen.findByRole('tab', { name: 'Reservas en línea' }));

  expect(screen.getByText('/r/sede-norte')).toBeVisible();
  await u.click(screen.getByRole('button', { name: 'Copiar enlace' }));
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/r/sede-norte'));

  const campoPolitica = screen.getByLabelText('Texto de la política');
  await u.clear(campoPolitica);
  await u.type(campoPolitica, 'Cancelar con 12 horas de aviso.');
  await u.click(screen.getByRole('button', { name: 'Guardar reservas en línea' }));

  expect(screen.getByText('Escribe una versión nueva porque cambiaste el texto de la política.')).toBeVisible();
  expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false);

  const campoVersion = screen.getByLabelText('Versión de la política');
  await u.clear(campoVersion);
  await u.type(campoVersion, 'v2');
  await u.click(screen.getByRole('button', { name: 'Guardar reservas en línea' }));

  const patch = llamadas.find((l) => l.metodo === 'PATCH' && l.ruta === `/v1/sedes/${SEDE_ID}`);
  expect(patch?.cuerpo).toEqual({
    version: 2,
    textoPolitica: 'Cancelar con 12 horas de aviso.',
    versionPolitica: 'v2',
  });
});
