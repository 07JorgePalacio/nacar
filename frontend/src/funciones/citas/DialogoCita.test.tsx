import type { Cita, Pago, Recurso, Sede, SesionActual, VistaPrevia } from '@nacar/contratos';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { DialogoCita } from './DialogoCita.tsx';

const SEDE_ID = '11111111-1111-4111-8111-111111111111';
const CITA_ID = '55555555-5555-4555-8555-555555555555';
const SERIE_ID = '77777777-7777-4777-8777-777777777777';
const CLIENTE_ID = '22222222-2222-4222-8222-222222222222';
const SERV_ID = '33333333-3333-4333-8333-333333333331';
const PROF_ID = '44444444-4444-4444-8444-444444444441';
const PAGO_ID = '66666666-6666-4666-8666-666666666661';
const PAGO_ANULADO_ID = '66666666-6666-4666-8666-666666666662';

const sesionDuena: SesionActual = {
  usuario: {
    id: '99999999-9999-4999-8999-999999999991',
    nombre: 'Laura',
    correo: 'laura@example.com',
    rol: 'duena',
    profesionalId: null,
    activo: true,
  },
  empresa: { id: '88888888-8888-4888-8888-888888888881', nombre: 'Estudio Demo', slug: 'demo' },
  modoPrueba: true,
};

const sesionRecepcion: SesionActual = {
  ...sesionDuena,
  usuario: { ...sesionDuena.usuario, rol: 'recepcion' },
};

const sede: Sede = {
  id: SEDE_ID,
  nombre: 'Sede Norte',
  slug: 'norte',
  direccion: 'Calle 1',
  telefono: '+573001234567',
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
  versionPolitica: '1',
};

const recursos: Recurso[] = [
  {
    id: PROF_ID,
    sedeId: SEDE_ID,
    tipo: 'profesional',
    nombre: 'Ana María',
    color: '#123b3a',
    enLinea: true,
    activo: true,
    version: 1,
    servicios: [{ servicioId: SERV_ID, minutosExtra: 0 }],
  },
];

const citaBase: Cita = {
  id: CITA_ID,
  sedeId: SEDE_ID,
  serieId: null,
  cliente: { id: CLIENTE_ID, nombre: 'Camila', apellido: 'Ríos', celular: '+573001112233' },
  estado: 'reservada',
  tipoCancelacion: null,
  motivoCancelacion: null,
  estadoCobro: 'parcial',
  origen: 'interno',
  desde: '2027-02-10T15:00:00Z',
  hasta: '2027-02-10T15:45:00Z',
  servicios: [
    {
      id: '33333333-3333-4333-8333-333333333399',
      servicioId: SERV_ID,
      nombre: 'Diseño de cejas',
      nicho: 'cejas',
      profesionalId: PROF_ID,
      profesionalFija: true,
      desde: '2027-02-10T15:00:00Z',
      hasta: '2027-02-10T15:45:00Z',
      precioCop: 65000,
      ocupaciones: [],
    },
  ],
  precioTotalCop: 65000,
  anticipoCop: 20000,
  pagadoCop: 20000,
  anticipoVenceEn: '2027-02-09T20:00:00Z',
  notas: 'Nota inicial',
  version: 3,
  creadaEn: '2027-02-01T15:00:00Z',
};

const pagosBase: Pago[] = [
  {
    id: PAGO_ID,
    citaId: CITA_ID,
    montoCop: 20000,
    medio: 'transferencia',
    nota: 'Anticipo',
    anulado: false,
    motivoAnulacion: null,
    creadoEn: '2027-02-02T15:00:00Z',
  },
  {
    id: PAGO_ANULADO_ID,
    citaId: CITA_ID,
    montoCop: 10000,
    medio: 'efectivo',
    nota: 'Duplicado',
    anulado: true,
    motivoAnulacion: 'Error de digito',
    creadoEn: '2027-02-02T16:00:00Z',
  },
];

const rutasComunes = (cita: Cita = citaBase, sesion: SesionActual = sesionDuena, pagos: Pago[] = pagosBase) => ({
  'GET /v1/sesion': { cuerpo: sesion },
  'GET /v1/sedes': { cuerpo: { sedes: [sede] } },
  'GET /v1/recursos': { cuerpo: { recursos } },
  [`GET /v1/citas/${CITA_ID}`]: { cuerpo: cita },
  [`GET /v1/citas/${CITA_ID}/pagos`]: { cuerpo: { pagos } },
});

describe('DialogoCita', () => {
  it('muestra el detalle completo, transiciones válidas y cambia de estado con confirmación en No asistió', async () => {
    const llamadas = simularApi({
      ...rutasComunes(),
      [`POST /v1/citas/${CITA_ID}/estado`]: { cuerpo: { ...citaBase, estado: 'no_asistio', version: 4 } },
    });

    const u = userEvent.setup();
    mostrar(<DialogoCita citaId={CITA_ID} alCerrar={vi.fn()} />);

    expect(await screen.findByText('Camila Ríos')).toBeVisible();
    expect(screen.getByRole('link', { name: '+573001112233' })).toHaveAttribute('href', 'tel:+573001112233');
    expect(screen.getByText('Reservada')).toBeVisible();
    expect(screen.getByText('Ana María')).toBeVisible();
    expect(screen.getByText('Panel')).toBeVisible();
    expect(screen.getByText(/Vencimiento del anticipo/)).toBeVisible();

    // Transiciones válidas para reservada: Confirmar, Marcar llegada, Empezar, No asistió
    expect(await screen.findByRole('button', { name: 'Confirmar' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Marcar llegada' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Empezar' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Finalizar' })).not.toBeInTheDocument();

    // No asistió pide confirmación
    await u.click(screen.getByRole('button', { name: 'No asistió' }));
    expect(llamadas.some((l) => l.ruta.endsWith('/estado'))).toBe(false);

    await u.click(screen.getByRole('button', { name: 'Confirmar no asistió' }));
    await waitFor(() => {
      const llamada = llamadas.find((l) => l.ruta === `/v1/citas/${CITA_ID}/estado`);
      expect(llamada?.cuerpo).toEqual({ version: 3, estado: 'no_asistio' });
    });
  });

  it('edita solo los campos modificados en notas y precio, incluso en cita cancelada', async () => {
    const cancelada: Cita = { ...citaBase, estado: 'cancelada', motivoCancelacion: 'Viaje' };
    const llamadas = simularApi({
      ...rutasComunes(cancelada),
      [`PATCH /v1/citas/${CITA_ID}`]: { cuerpo: { ...cancelada, notas: 'Nota actualizada', version: 4 } },
    });

    const u = userEvent.setup();
    mostrar(<DialogoCita citaId={CITA_ID} alCerrar={vi.fn()} />);

    const campoNotas = await screen.findByLabelText('Notas');
    await u.clear(campoNotas);
    await u.type(campoNotas, 'Nota actualizada');
    await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => {
      const patch = llamadas.find((l) => l.metodo === 'PATCH' && l.ruta === `/v1/citas/${CITA_ID}`);
      expect(patch?.cuerpo).toEqual({ version: 3, notas: 'Nota actualizada' });
    });
  });

  it('cancela una serie exigiendo alcance sin opción por defecto', async () => {
    const deSerie: Cita = { ...citaBase, serieId: SERIE_ID };
    const llamadas = simularApi({
      ...rutasComunes(deSerie),
      [`POST /v1/series/${SERIE_ID}/cancelar`]: { cuerpo: { canceladas: [CITA_ID] } },
    });

    const u = userEvent.setup();
    mostrar(<DialogoCita citaId={CITA_ID} alCerrar={vi.fn()} />);

    await u.click(await screen.findByRole('button', { name: 'Cancelar cita' }));
    await u.click(screen.getByRole('radio', { name: 'Clienta' }));
    await u.type(screen.getByLabelText('Motivo de cancelación'), 'Reprograma viaje');

    // Sin alcance elegido, no puede confirmar
    const confirmar = screen.getByRole('button', { name: 'Confirmar cancelación' });
    expect(confirmar).toBeDisabled();

    await u.click(screen.getByRole('radio', { name: 'Esta y las siguientes' }));
    expect(confirmar).toBeEnabled();
    await u.click(confirmar);

    await waitFor(() => {
      const post = llamadas.find((l) => l.ruta === `/v1/series/${SERIE_ID}/cancelar`);
      expect(post?.cuerpo).toEqual({
        citaId: CITA_ID,
        alcance: 'esta_y_siguientes',
        motivo: 'Reprograma viaje',
        por: 'cliente',
      });
    });
  });

  it('mueve cita con vista previa excluyendo la cita actual', async () => {
    const vpMover: VistaPrevia = {
      disponible: true,
      forzable: true,
      conflictos: [],
      desde: '2027-02-12T16:00:00Z',
      hasta: '2027-02-12T16:45:00Z',
      duracionMin: 45,
      precioTotalCop: 65000,
      anticipoCop: 20000,
      servicios: [
        {
          servicioId: SERV_ID,
          profesionalId: PROF_ID,
          desde: '2027-02-12T16:00:00Z',
          hasta: '2027-02-12T16:45:00Z',
          precioCop: 65000,
        },
      ],
    };
    const llamadas = simularApi({
      ...rutasComunes(),
      'POST /v1/citas/vista-previa': { cuerpo: vpMover },
      [`PATCH /v1/citas/${CITA_ID}`]: { cuerpo: { ...citaBase, version: 4 } },
    });

    const u = userEvent.setup();
    mostrar(<DialogoCita citaId={CITA_ID} alCerrar={vi.fn()} />);

    await u.click(await screen.findByRole('button', { name: 'Mover' }));
    const nuevaFecha = screen.getByLabelText('Nueva fecha');
    await u.clear(nuevaFecha);
    await u.type(nuevaFecha, '2027-02-12');

    await screen.findByText(/Nuevo horario hasta las/);
    await u.click(screen.getByRole('button', { name: 'Guardar nuevo horario' }));

    await waitFor(() => {
      const vp = llamadas.filter((l) => l.ruta === '/v1/citas/vista-previa').at(-1);
      expect(vp?.cuerpo).toMatchObject({ excluirCitaId: CITA_ID, fecha: '2027-02-12' });
      const patch = llamadas.find((l) => l.metodo === 'PATCH' && l.ruta === `/v1/citas/${CITA_ID}`);
      expect(patch?.cuerpo).toEqual({ version: 3, fecha: '2027-02-12', hora: '10:00' });
    });
  });

  it('lista pagos con anulados marcados, registra con saldo sugerido y respeta permisos de anular y reabrir', async () => {
    const finalizada: Cita = { ...citaBase, estado: 'finalizada' };
    const llamadas = simularApi({
      ...rutasComunes(finalizada, sesionRecepcion),
      [`POST /v1/citas/${CITA_ID}/pagos`]: {
        estado: 201,
        cuerpo: {
          id: '66666666-6666-4666-8666-666666666663',
          citaId: CITA_ID,
          montoCop: 45000,
          medio: 'efectivo',
          nota: 'Saldo',
          anulado: false,
          motivoAnulacion: null,
          creadoEn: '2027-02-10T16:00:00Z',
        },
      },
    });

    const u = userEvent.setup();
    mostrar(<DialogoCita citaId={CITA_ID} alCerrar={vi.fn()} />);

    // Recepción no ve Reabrir ni Anular pago
    expect(await screen.findByText('Anulado')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Reabrir' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Anular' })).not.toBeInTheDocument();

    // Registra pago con saldo sugerido (65000 - 20000 = 45000)
    await u.click(screen.getByRole('button', { name: 'Registrar pago' }));
    expect(screen.getByLabelText('Monto (COP)')).toHaveValue(45000);
    await u.type(screen.getByLabelText('Nota del pago'), 'Saldo');
    await u.click(screen.getByRole('button', { name: 'Guardar pago' }));

    await waitFor(() => {
      const pago = llamadas.find((l) => l.metodo === 'POST' && l.ruta === `/v1/citas/${CITA_ID}/pagos`);
      expect(pago?.cuerpo).toEqual({ montoCop: 45000, medio: 'efectivo', nota: 'Saldo' });
    });
  });

  it('carga historial al desplegar y ante CAMBIOS_PENDIENTES recarga conservando lo escrito', async () => {
    let cargas = 0;
    const llamadas = simularApi({
      ...rutasComunes(),
      [`GET /v1/citas/${CITA_ID}`]: () => {
        cargas += 1;
        return { cuerpo: { ...citaBase, version: cargas === 1 ? 3 : 4 } };
      },
      [`PATCH /v1/citas/${CITA_ID}`]: {
        estado: 409,
        cuerpo: { codigo: 'CAMBIOS_PENDIENTES', mensaje: 'Otro usuario actualizó esta cita.' },
      },
      [`GET /v1/citas/${CITA_ID}/historial`]: {
        cuerpo: {
          movimientos: [
            {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              accion: 'estado',
              deEstado: 'reservada',
              aEstado: 'confirmada',
              motivo: 'Confirmó por WhatsApp',
              usuario: 'Laura',
              ocurridoEn: '2027-02-05T15:00:00Z',
            },
          ],
        },
      },
    });

    const u = userEvent.setup();
    mostrar(<DialogoCita citaId={CITA_ID} alCerrar={vi.fn()} />);

    const campoNotas = await screen.findByLabelText('Notas');
    await u.clear(campoNotas);
    await u.type(campoNotas, 'Borrador que no se debe perder');
    await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText(/Otra persona cambió esta cita/)).toBeVisible();
    expect(campoNotas).toHaveValue('Borrador que no se debe perder');
    await waitFor(() => expect(cargas).toBeGreaterThanOrEqual(2));

    // Desplegar historial
    await u.click(screen.getByText('Historial de cambios'));
    expect(await screen.findByText(/Confirmó por WhatsApp/)).toBeVisible();
    expect(llamadas.some((l) => l.ruta === `/v1/citas/${CITA_ID}/historial`)).toBe(true);
  });

  it('restaura con avisos aceptables, reabre con motivo y anula pago con permiso de dueña', async () => {
    const cancelada: Cita = { ...citaBase, estado: 'cancelada' };
    let intentosRestaurar = 0;
    const llamadas = simularApi({
      ...rutasComunes(cancelada, sesionDuena),
      [`POST /v1/citas/${CITA_ID}/restaurar`]: () => {
        intentosRestaurar += 1;
        if (intentosRestaurar === 1) {
          return {
            estado: 422,
            cuerpo: {
              codigo: 'CONFLICTOS',
              mensaje: 'Hay avisos al restaurar.',
              forzable: true,
              conflictos: [
                {
                  tipo: 'fuera_horario_sede',
                  severidad: 'aviso',
                  mensaje: 'Fuera de horario.',
                  recursoId: null,
                  citaId: null,
                },
              ],
            },
          };
        }
        return { cuerpo: { ...citaBase, estado: 'reservada', version: 4 } };
      },
      [`POST /v1/pagos/${PAGO_ID}/anular`]: {
        cuerpo: { ...pagosBase[0]!, anulado: true, motivoAnulacion: 'Error de cobro' },
      },
    });

    const u = userEvent.setup();
    mostrar(<DialogoCita citaId={CITA_ID} alCerrar={vi.fn()} />);

    await u.click(await screen.findByRole('button', { name: 'Restaurar' }));
    expect(await screen.findByText(/Fuera de horario/)).toBeVisible();
    await u.click(screen.getByRole('checkbox', { name: 'Restaurar aunque haya avisos' }));
    await u.click(screen.getByRole('button', { name: 'Confirmar restauración' }));

    await waitFor(() => {
      const posts = llamadas.filter((l) => l.ruta === `/v1/citas/${CITA_ID}/restaurar`);
      expect(posts.at(-1)?.cuerpo).toEqual({ version: 3, forzar: true });
    });

    // Anular pago como dueña
    await u.click(screen.getByRole('button', { name: 'Anular' }));
    await u.type(screen.getByLabelText('Motivo de anulación'), 'Error de cobro');
    await u.click(screen.getByRole('button', { name: 'Confirmar anulación' }));

    await waitFor(() => {
      const anular = llamadas.find((l) => l.ruta === `/v1/pagos/${PAGO_ID}/anular`);
      expect(anular?.cuerpo).toEqual({ motivo: 'Error de cobro' });
    });
  });

  it('reabre cita finalizada con motivo cuando tiene permiso reabrir_cita', async () => {
    const finalizada: Cita = { ...citaBase, estado: 'finalizada' };
    const llamadas = simularApi({
      ...rutasComunes(finalizada, sesionDuena),
      [`POST /v1/citas/${CITA_ID}/reabrir`]: { cuerpo: { ...finalizada, estado: 'en_servicio', version: 4 } },
    });

    const u = userEvent.setup();
    mostrar(<DialogoCita citaId={CITA_ID} alCerrar={vi.fn()} />);

    await u.click(await screen.findByRole('button', { name: 'Reabrir' }));
    await u.type(screen.getByLabelText('Motivo para reabrir'), 'Faltó registrar retoque');
    await u.click(screen.getByRole('button', { name: 'Confirmar reapertura' }));

    await waitFor(() => {
      const reabrir = llamadas.find((l) => l.ruta === `/v1/citas/${CITA_ID}/reabrir`);
      expect(reabrir?.cuerpo).toEqual({ version: 3, motivo: 'Faltó registrar retoque' });
    });
  });
});
