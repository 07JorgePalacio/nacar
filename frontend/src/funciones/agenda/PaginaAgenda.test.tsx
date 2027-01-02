import type { Bloqueo, Cita, HorarioSemanal, Recurso, Sede, SesionActual } from '@nacar/contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { PaginaAgenda } from './PaginaAgenda.tsx';

const SEDE_1: Sede = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Sede Norte',
  slug: 'sede-norte',
  direccion: 'Calle 100',
  telefono: '+573001112233',
  zonaHoraria: 'America/Bogota',
  activa: true,
  version: 1,
  pasoGrillaMin: 15,
  anticipacionMinimaMin: 60,
  anticipacionMaximaDias: 60,
  reservaEnLinea: true,
  cancelableEnLinea: true,
  modificableEnLinea: true,
  horasLimiteCambio: 24,
  maxCambiosCliente: 2,
  minutosVenceAnticipo: 60,
  textoPolitica: '',
  versionPolitica: 'v1',
};

const SEDE_2: Sede = {
  ...SEDE_1,
  id: '11111111-1111-4111-8111-222222222222',
  nombre: 'Sede Sur',
  slug: 'sede-sur',
};

const PROF_1: Recurso = {
  id: '22222222-2222-4222-8222-111111111111',
  sedeId: SEDE_1.id,
  tipo: 'profesional',
  nombre: 'Laura Gómez',
  color: '#123b3a',
  enLinea: true,
  activo: true,
  version: 1,
  servicios: [],
};

const PROF_2: Recurso = {
  ...PROF_1,
  id: '22222222-2222-4222-8222-222222222222',
  nombre: 'Camila Ruiz',
  color: '#a8402f',
};

const CABINA_1: Recurso = {
  ...PROF_1,
  id: '22222222-2222-4222-8222-333333333333',
  tipo: 'cabina',
  nombre: 'Cabina 1',
};

const SESION_DUENA: SesionActual = {
  usuario: {
    id: '33333333-3333-4333-8333-111111111111',
    nombre: 'Ana Dueña',
    correo: 'ana@example.com',
    rol: 'duena',
    profesionalId: null,
    activo: true,
  },
  empresa: { id: '44444444-4444-4444-8444-111111111111', nombre: 'Estudio Demo', slug: 'demo' },
  modoPrueba: true,
};

const SESION_PROF: SesionActual = {
  ...SESION_DUENA,
  usuario: {
    ...SESION_DUENA.usuario,
    nombre: 'Laura Gómez',
    rol: 'profesional',
    profesionalId: PROF_1.id,
  },
};

const HORARIO: HorarioSemanal = {
  turnos: [
    { diaSemana: 1, desde: '09:00', hasta: '18:00' },
    { diaSemana: 2, desde: '09:00', hasta: '18:00' },
  ],
};

// Lunes 2027-01-04 en America/Bogota (UTC-5): 10:00 local = 15:00Z
const CITA_MULTI: Cita = {
  id: '55555555-5555-4555-8555-111111111111',
  sedeId: SEDE_1.id,
  serieId: null,
  cliente: {
    id: '66666666-6666-4666-8666-111111111111',
    nombre: 'María',
    apellido: 'López',
    celular: '+573001234567',
  },
  estado: 'confirmada',
  tipoCancelacion: null,
  motivoCancelacion: null,
  estadoCobro: 'sin_pagar',
  origen: 'interno',
  desde: '2027-01-04T15:00:00.000Z',
  hasta: '2027-01-04T17:00:00.000Z',
  servicios: [
    {
      id: '77777777-7777-4777-8777-111111111111',
      servicioId: '88888888-8888-4888-8888-111111111111',
      nombre: 'Laminado de cejas',
      nicho: 'cejas',
      profesionalId: PROF_1.id,
      profesionalFija: false,
      desde: '2027-01-04T15:00:00.000Z',
      hasta: '2027-01-04T16:00:00.000Z',
      precioCop: 90000,
      ocupaciones: [],
    },
    {
      id: '77777777-7777-4777-8777-222222222222',
      servicioId: '88888888-8888-4888-8888-222222222222',
      nombre: 'Lifting de pestañas',
      nicho: 'pestanas',
      profesionalId: PROF_2.id,
      profesionalFija: false,
      desde: '2027-01-04T16:00:00.000Z',
      hasta: '2027-01-04T17:00:00.000Z',
      precioCop: 110000,
      ocupaciones: [],
    },
  ],
  precioTotalCop: 200000,
  anticipoCop: 0,
  pagadoCop: 0,
  anticipoVenceEn: null,
  notas: '',
  version: 1,
  creadaEn: '2027-01-01T12:00:00.000Z',
};

const BLOQUEO_1: Bloqueo = {
  id: '99999999-9999-4999-8999-111111111111',
  sedeId: SEDE_1.id,
  recursoId: PROF_1.id,
  desde: '2027-01-04T17:00:00.000Z', // 12:00 local
  hasta: '2027-01-04T18:00:00.000Z', // 13:00 local
  motivo: 'Almuerzo',
};

const apiBase = (opciones?: {
  sesion?: SesionActual;
  sedes?: Sede[];
  citas?: Cita[];
  bloqueos?: Bloqueo[];
  horario?: HorarioSemanal;
}) =>
  simularApi({
    'GET /v1/sesion': { cuerpo: opciones?.sesion ?? SESION_DUENA },
    'GET /v1/sedes': { cuerpo: { sedes: opciones?.sedes ?? [SEDE_1] } },
    'GET /v1/recursos': { cuerpo: { recursos: [PROF_1, PROF_2, CABINA_1] } },
    [`GET /v1/sedes/${SEDE_1.id}/horario`]: { cuerpo: opciones?.horario ?? HORARIO },
    'GET /v1/citas': { cuerpo: { citas: opciones?.citas ?? [CITA_MULTI] } },
    'GET /v1/bloqueos': { cuerpo: { bloqueos: opciones?.bloqueos ?? [BLOQUEO_1] } },
    'POST /v1/bloqueos': { estado: 201, cuerpo: BLOQUEO_1 },
    [`DELETE /v1/bloqueos/${BLOQUEO_1.id}`]: { cuerpo: { ok: true } },
  });

describe('PaginaAgenda', () => {
  it('muestra citas por profesional, oculta selector de sede si solo hay una y abre diálogos', async () => {
    const llamadas = apiBase();
    mostrar(<PaginaAgenda />, '/agenda?fecha=2027-01-04');

    expect(await screen.findAllByText('Laminado de cejas')).not.toHaveLength(0);
    expect(screen.getAllByText('Lifting de pestañas')).not.toHaveLength(0);
    expect(screen.getAllByText('Confirmada')).not.toHaveLength(0);
    expect(screen.queryByLabelText('Sede')).not.toBeInTheDocument();

    const llamadaCitas = llamadas.find((l) => l.ruta === '/v1/citas')!;
    expect(llamadaCitas.url.searchParams.get('sedeId')).toBe(SEDE_1.id);
    expect(llamadaCitas.url.searchParams.get('desde')).toBe('2027-01-04');
    expect(llamadaCitas.url.searchParams.get('hasta')).toBe('2027-01-04');

    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Nueva cita' }));
    expect(screen.getByRole('heading', { name: 'Nueva cita' })).toBeVisible();
    await u.click(screen.getByRole('button', { name: 'Cerrar' }));

    await u.click(screen.getAllByRole('button', { name: /María López, Laminado de cejas, Confirmada/ })[0]!);
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(llamadas.some((l) => l.ruta === `/v1/citas/${CITA_MULTI.id}`)).toBe(true);
  });

  it('muestra selector de sede con varias sedes y cambia a vista semana pidiendo lunes a domingo', async () => {
    const llamadas = apiBase({ sedes: [SEDE_1, SEDE_2] });
    mostrar(<PaginaAgenda />, '/agenda?fecha=2027-01-06&sede=invalida&vista=otra');

    expect(await screen.findByLabelText('Sede')).toBeVisible();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Semana' }));

    const semanaCitas = llamadas.filter((l) => l.ruta === '/v1/citas').at(-1)!;
    expect(semanaCitas.url.searchParams.get('desde')).toBe('2027-01-04');
    expect(semanaCitas.url.searchParams.get('hasta')).toBe('2027-01-10');
  });

  it('crea un bloqueo enviando el cuerpo exacto y quita un bloqueo con confirmación', async () => {
    const llamadas = apiBase();
    mostrar(<PaginaAgenda />, '/agenda?fecha=2027-01-04');
    await screen.findAllByText('Laminado de cejas');

    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Bloquear horario' }));
    const dialogo = screen.getByRole('dialog');
    await u.selectOptions(within(dialogo).getByLabelText('Profesional o recurso'), CABINA_1.id);
    await u.type(within(dialogo).getByLabelText('Motivo'), 'Limpieza profunda');
    await u.click(within(dialogo).getByRole('button', { name: 'Guardar bloqueo' }));

    const postBloqueo = llamadas.find((l) => l.metodo === 'POST' && l.ruta === '/v1/bloqueos');
    expect(postBloqueo?.cuerpo).toEqual({
      recursoId: CABINA_1.id,
      fecha: '2027-01-04',
      desde: '09:00',
      hasta: '10:00',
      motivo: 'Limpieza profunda',
    });

    await u.click(screen.getAllByRole('button', { name: /Bloqueo .* Laura Gómez, Almuerzo/ })[0]!);
    const detalle = screen.getByRole('dialog');
    await u.click(within(detalle).getByRole('button', { name: 'Quitar bloqueo' }));
    expect(within(detalle).getByText(/¿Seguro que quieres quitar este bloqueo\?/)).toBeVisible();
    await u.click(within(detalle).getByRole('button', { name: 'Sí, quitar bloqueo' }));

    const deleteBloqueo = llamadas.find((l) => l.metodo === 'DELETE' && l.ruta === `/v1/bloqueos/${BLOQUEO_1.id}`);
    expect(deleteBloqueo).toBeDefined();
  });

  it('restringe el rol profesional a su propia columna y solo le deja bloquear su agenda', async () => {
    const llamadas = apiBase({ sesion: SESION_PROF });
    mostrar(<PaginaAgenda />, `/agenda?fecha=2027-01-04&profesional=${PROF_2.id}`);

    await screen.findAllByText('Laminado de cejas');
    expect(screen.queryByLabelText('Profesional')).not.toBeInTheDocument();
    expect(screen.queryByText('Camila Ruiz')).not.toBeInTheDocument();

    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Bloquear horario' }));
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).queryByLabelText('Profesional o recurso')).not.toBeInTheDocument();
    await u.click(within(dialogo).getByRole('button', { name: 'Guardar bloqueo' }));

    const postBloqueo = llamadas.find((l) => l.metodo === 'POST' && l.ruta === '/v1/bloqueos');
    expect(postBloqueo?.cuerpo).toMatchObject({ recursoId: PROF_1.id });
  });

  it('muestra "Cerrado" en un día sin turnos pero mantiene visibles las citas', async () => {
    apiBase({ horario: { turnos: [] } });
    mostrar(<PaginaAgenda />, '/agenda?fecha=2027-01-04');

    expect(await screen.findByText(/Cerrado — la sede no tiene turnos este día/)).toBeVisible();
    expect(screen.getAllByText('Laminado de cejas')).not.toHaveLength(0);
  });
});
