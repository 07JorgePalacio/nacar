import type { Recurso, Servicio, SesionActual } from '@nacar/contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { DialogoServicio } from './DialogoServicio.tsx';
import { PaginaServicios } from './PaginaServicios.tsx';

const sesionConRol = (rol: 'duena' | 'recepcion' | 'profesional'): SesionActual => ({
  usuario: {
    id: '00000000-0000-4000-8000-000000000001',
    nombre: 'Usuario',
    correo: 'u@example.com',
    rol,
    profesionalId: null,
    activo: true,
  },
  empresa: { id: '00000000-0000-4000-8000-000000000002', nombre: 'Demo', slug: 'demo' },
  modoPrueba: true,
});

const recursosDemo: Recurso[] = [
  {
    id: '00000000-0000-4000-8000-000000000301',
    sedeId: '00000000-0000-4000-8000-000000000010',
    tipo: 'cabina',
    nombre: 'Camilla 1',
    color: '#8a5a6b',
    enLinea: true,
    activo: true,
    version: 1,
    servicios: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000302',
    sedeId: '00000000-0000-4000-8000-000000000010',
    tipo: 'equipo',
    nombre: 'Lámpara UV',
    color: '#2f5d73',
    enLinea: true,
    activo: true,
    version: 1,
    servicios: [],
  },
];

const laminado: Servicio = {
  id: '00000000-0000-4000-8000-000000000401',
  nicho: 'cejas',
  nombre: 'Laminado de cejas',
  descripcion: 'Incluye diseño',
  precioCop: 95000,
  anticipo: { tipo: 'fijo', valorCop: 30000 },
  margenAntesMin: 5,
  margenDespuesMin: 10,
  enLinea: true,
  fases: [
    { nombre: 'Aplicación', minutos: 20, ocupaProfesional: true, tipoRecurso: 'cabina' },
    { nombre: 'Pose', minutos: 25, ocupaProfesional: false, tipoRecurso: 'cabina' },
  ],
  duracionMin: 45,
  activo: true,
  version: 2,
};

const pestanasInactivo: Servicio = {
  id: '00000000-0000-4000-8000-000000000402',
  nicho: 'pestanas',
  nombre: 'Lifting clásico',
  descripcion: '',
  precioCop: 120000,
  anticipo: { tipo: 'porcentaje', porcentaje: 50 },
  margenAntesMin: 0,
  margenDespuesMin: 0,
  enLinea: false,
  fases: [{ nombre: 'Atención', minutos: 60, ocupaProfesional: true, tipoRecurso: null }],
  duracionMin: 60,
  activo: false,
  version: 1,
};

it('agrupa por nicho, filtra inactivos y oculta acciones sin permiso configurar', async () => {
  simularApi({
    'GET /v1/sesion': { cuerpo: sesionConRol('recepcion') },
    'GET /v1/servicios': { cuerpo: { servicios: [laminado, pestanasInactivo] } },
  });

  const u = userEvent.setup();
  mostrar(<PaginaServicios />);

  expect(await screen.findByRole('heading', { name: 'Cejas' })).toBeVisible();
  expect(screen.getByText('Laminado de cejas')).toBeVisible();
  expect(screen.getByText('En línea')).toBeVisible();
  expect(screen.queryByText('Lifting clásico')).not.toBeInTheDocument();

  expect(screen.queryByRole('button', { name: 'Nuevo servicio' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();

  await u.click(screen.getByRole('checkbox', { name: 'Mostrar inactivos' }));
  expect(await screen.findByRole('heading', { name: 'Pestañas' })).toBeVisible();
  expect(screen.getByText('Lifting clásico')).toBeVisible();
  expect(screen.getByText('Inactivo')).toBeVisible();
  expect(screen.getByText('Solo en el negocio')).toBeVisible();
});

it(
  'crea servicio con precio formateado, fases con tiempo de espera y recursos físicos',
  { timeout: 20_000 },
  async () => {
    const alGuardar = vi.fn();
    const llamadas = simularApi({
      'GET /v1/recursos': { cuerpo: { recursos: recursosDemo } },
      'POST /v1/servicios': { estado: 201, cuerpo: laminado },
    });

    const u = userEvent.setup();
    mostrar(<DialogoServicio alGuardar={alGuardar} alCerrar={vi.fn()} />);

    await u.selectOptions(screen.getByLabelText('Categoría'), 'cejas');
    await u.type(screen.getByLabelText('Nombre del servicio'), 'Laminado de cejas');
    await u.type(screen.getByLabelText('Descripción'), 'Incluye diseño');

    const campoPrecio = screen.getByLabelText('Precio (COP)');
    await u.clear(campoPrecio);
    await u.type(campoPrecio, '95000');
    expect(campoPrecio).toHaveValue('95.000');

    await u.selectOptions(screen.getByLabelText('Anticipo'), 'fijo');
    const campoAnticipo = await screen.findByLabelText('Valor del anticipo (COP)');
    await u.type(campoAnticipo, '30000');
    expect(campoAnticipo).toHaveValue('30.000');

    // Fase 1
    const nombreFase1 = screen.getByLabelText('Nombre de la fase 1');
    await u.clear(nombreFase1);
    await u.type(nombreFase1, 'Aplicación');
    const minFase1 = screen.getByLabelText('Minutos fase 1');
    await u.clear(minFase1);
    await u.type(minFase1, '20');

    // Verifica que aparecen los recursos físicos de useRecursos
    const recursoFase1 = screen.getByLabelText('Recurso físico fase 1');
    expect(await within(recursoFase1).findByRole('option', { name: 'Cabina (Camilla 1)' })).toBeInTheDocument();
    await u.selectOptions(recursoFase1, 'cabina');

    // Agrega fase 2 de tiempo de espera
    await u.click(screen.getByRole('button', { name: 'Agregar fase' }));
    await u.type(screen.getByLabelText('Nombre de la fase 2'), 'Pose');
    const minFase2 = screen.getByLabelText('Minutos fase 2');
    await u.clear(minFase2);
    await u.type(minFase2, '25');
    const esperas = screen.getAllByRole('checkbox', { name: 'Tiempo de espera: la profesional queda libre' });
    await u.click(esperas[1]!);
    await u.selectOptions(screen.getByLabelText('Recurso físico fase 2'), 'cabina');

    expect(screen.getByText('Duración total: 45 min')).toBeVisible();

    const margenAntes = screen.getByLabelText('Margen antes (min)');
    await u.clear(margenAntes);
    await u.type(margenAntes, '5');
    const margenDespues = screen.getByLabelText('Margen después (min)');
    await u.clear(margenDespues);
    await u.type(margenDespues, '10');

    await u.click(screen.getByRole('button', { name: 'Crear servicio' }));

    await waitFor(() => expect(alGuardar).toHaveBeenCalledWith(laminado));
    const post = llamadas.find((l) => l.metodo === 'POST');
    expect(post?.cuerpo).toEqual({
      nicho: 'cejas',
      nombre: 'Laminado de cejas',
      descripcion: 'Incluye diseño',
      precioCop: 95000,
      anticipo: { tipo: 'fijo', valorCop: 30000 },
      margenAntesMin: 5,
      margenDespuesMin: 10,
      enLinea: true,
      fases: [
        { nombre: 'Aplicación', minutos: 20, ocupaProfesional: true, tipoRecurso: 'cabina' },
        { nombre: 'Pose', minutos: 25, ocupaProfesional: false, tipoRecurso: 'cabina' },
      ],
    });
  },
);

it('pide confirmación antes de desactivar y envía version con activo false', async () => {
  const servicios = [laminado];
  const llamadas = simularApi({
    'GET /v1/sesion': { cuerpo: sesionConRol('duena') },
    'GET /v1/servicios': () => ({ cuerpo: { servicios } }),
    'PATCH /v1/servicios/00000000-0000-4000-8000-000000000401': () => {
      servicios[0] = { ...laminado, activo: false, version: 3 };
      return { cuerpo: servicios[0] };
    },
  });

  const u = userEvent.setup();
  mostrar(<PaginaServicios />);

  await u.click(await screen.findByRole('button', { name: 'Desactivar' }));
  const dialogo = await screen.findByRole('dialog');
  expect(within(dialogo).getByText(/ya no se podrá reservar más/i)).toBeVisible();
  expect(within(dialogo).getByText(/citas ya agendadas siguen/i)).toBeVisible();

  await u.click(within(dialogo).getByRole('button', { name: 'Desactivar servicio' }));

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const patch = llamadas.find((l) => l.metodo === 'PATCH');
  expect(patch?.cuerpo).toEqual({ version: 2, activo: false });
});

it('recupera CAMBIOS_PENDIENTES al editar servicio sin perder lo escrito', async () => {
  const alGuardar = vi.fn();
  let intentos = 0;
  const llamadas = simularApi({
    'GET /v1/recursos': { cuerpo: { recursos: recursosDemo } },
    'PATCH /v1/servicios/00000000-0000-4000-8000-000000000401': () => {
      intentos += 1;
      if (intentos === 1) {
        return { estado: 409, cuerpo: { codigo: 'CAMBIOS_PENDIENTES', mensaje: 'Cambió.' } };
      }
      return { cuerpo: { ...laminado, precioCop: 110000, version: 4 } };
    },
    'GET /v1/servicios/00000000-0000-4000-8000-000000000401': {
      cuerpo: { ...laminado, version: 3 },
    },
  });

  const u = userEvent.setup();
  mostrar(<DialogoServicio servicio={laminado} alGuardar={alGuardar} alCerrar={vi.fn()} />);

  const campoPrecio = screen.getByLabelText('Precio (COP)');
  await u.clear(campoPrecio);
  await u.type(campoPrecio, '110000');
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Otra persona cambió este servicio');
  expect(campoPrecio).toHaveValue('110.000');

  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(alGuardar).toHaveBeenCalled());
  expect(llamadas.at(-1)!.cuerpo).toEqual({ version: 3, precioCop: 110000 });
});
