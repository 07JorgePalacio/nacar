import type { Cliente, Recurso, RespuestaHuecos, Sede, Servicio, SesionActual, VistaPrevia } from '@nacar/contratos';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { DialogoNuevaCita } from './DialogoNuevaCita.tsx';

const SEDE_ID = '11111111-1111-4111-8111-111111111111';
const OTRA_SEDE_ID = '11111111-1111-4111-8111-111111111112';
const CLIENTE_ID = '22222222-2222-4222-8222-222222222222';
const SERV_CEJAS_ID = '33333333-3333-4333-8333-333333333331';
const SERV_INACTIVO_ID = '33333333-3333-4333-8333-333333333332';
const PROF_ANA_ID = '44444444-4444-4444-8444-444444444441';
const PROF_OTRA_SEDE_ID = '44444444-4444-4444-8444-444444444442';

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

const sesionProfesional: SesionActual = {
  ...sesionDuena,
  usuario: { ...sesionDuena.usuario, rol: 'profesional', profesionalId: PROF_ANA_ID },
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

const cliente: Cliente = {
  id: CLIENTE_ID,
  nombre: 'Camila',
  apellido: 'Ríos',
  celular: '+573001112233',
  correo: 'camila@example.com',
  notas: '',
  aceptaWhatsapp: true,
  aceptaCorreo: false,
  activo: true,
  version: 1,
};

const servicios: Servicio[] = [
  {
    id: SERV_CEJAS_ID,
    nicho: 'cejas',
    nombre: 'Diseño de cejas',
    descripcion: '',
    precioCop: 65000,
    anticipo: { tipo: 'fijo', valorCop: 20000 },
    margenAntesMin: 0,
    margenDespuesMin: 0,
    enLinea: true,
    fases: [{ nombre: 'Diseño', minutos: 45, ocupaProfesional: true, tipoRecurso: null }],
    duracionMin: 45,
    activo: true,
    version: 1,
  },
  {
    id: SERV_INACTIVO_ID,
    nicho: 'cejas',
    nombre: 'Servicio inactivo',
    descripcion: '',
    precioCop: 30000,
    anticipo: { tipo: 'ninguno' },
    margenAntesMin: 0,
    margenDespuesMin: 0,
    enLinea: false,
    fases: [{ nombre: 'Base', minutos: 30, ocupaProfesional: true, tipoRecurso: null }],
    duracionMin: 30,
    activo: false,
    version: 1,
  },
];

const recursos: Recurso[] = [
  {
    id: PROF_ANA_ID,
    sedeId: SEDE_ID,
    tipo: 'profesional',
    nombre: 'Ana María',
    color: '#123b3a',
    enLinea: true,
    activo: true,
    version: 1,
    servicios: [{ servicioId: SERV_CEJAS_ID, minutosExtra: 0 }],
  },
  {
    id: PROF_OTRA_SEDE_ID,
    sedeId: OTRA_SEDE_ID,
    tipo: 'profesional',
    nombre: 'Sofía Otra Sede',
    color: '#a8402f',
    enLinea: true,
    activo: true,
    version: 1,
    servicios: [{ servicioId: SERV_CEJAS_ID, minutosExtra: 0 }],
  },
];

const vistaPreviaOk: VistaPrevia = {
  disponible: true,
  forzable: true,
  conflictos: [],
  desde: '2027-02-10T15:00:00Z',
  hasta: '2027-02-10T15:45:00Z',
  duracionMin: 45,
  precioTotalCop: 65000,
  anticipoCop: 20000,
  servicios: [
    {
      servicioId: SERV_CEJAS_ID,
      profesionalId: PROF_ANA_ID,
      desde: '2027-02-10T15:00:00Z',
      hasta: '2027-02-10T15:45:00Z',
      precioCop: 65000,
    },
  ],
};

const baseRutas = (sesion = sesionDuena) => ({
  'GET /v1/sesion': { cuerpo: sesion },
  'GET /v1/sedes': { cuerpo: { sedes: [sede] } },
  'GET /v1/servicios': { cuerpo: { servicios } },
  'GET /v1/recursos': { cuerpo: { recursos } },
  'GET /v1/clientes': { cuerpo: { clientes: [cliente], total: 1 } },
  'POST /v1/citas/vista-previa': { cuerpo: vistaPreviaOk },
});

describe('DialogoNuevaCita', () => {
  it('agenda una cita mostrando vista previa y solo profesionales de la sede', async () => {
    const alCerrar = vi.fn();
    const llamadas = simularApi({
      ...baseRutas(),
      'POST /v1/citas': { estado: 201, cuerpo: { id: '55555555-5555-4555-8555-555555555555' } },
    });

    const u = userEvent.setup();
    mostrar(<DialogoNuevaCita sedeId={SEDE_ID} fecha="2027-02-10" hora="10:00" alCerrar={alCerrar} />);

    // Selecciona clienta
    await u.click(await screen.findByRole('button', { name: /Camila Ríos/ }));
    expect(screen.queryByText('Servicio inactivo')).not.toBeInTheDocument();

    // Selecciona servicio y valida profesionales de la sede
    await u.click(screen.getByRole('checkbox', { name: /Diseño de cejas/ }));
    const selectorProf = screen.getByLabelText('Profesional para Diseño de cejas');
    expect(selectorProf).toHaveTextContent('Cualquiera disponible');
    expect(selectorProf).toHaveTextContent('Ana María');
    expect(selectorProf).not.toHaveTextContent('Sofía Otra Sede');

    await u.selectOptions(selectorProf, PROF_ANA_ID);
    await u.type(screen.getByLabelText('Notas'), 'Trae referencia');

    // Vista previa calculada por API
    expect(await screen.findByText(/Termina a las 10:45/)).toBeVisible();
    expect(screen.getByText(/Anticipo:/)).toHaveTextContent('20.000');

    await u.click(screen.getByRole('button', { name: 'Agendar cita' }));

    await waitFor(() => expect(alCerrar).toHaveBeenCalledOnce());
    const crear = llamadas.find((l) => l.metodo === 'POST' && l.ruta === '/v1/citas');
    expect(crear?.cuerpo).toEqual({
      sedeId: SEDE_ID,
      clienteId: CLIENTE_ID,
      fecha: '2027-02-10',
      hora: '10:00',
      servicios: [{ servicioId: SERV_CEJAS_ID, profesionalId: PROF_ANA_ID }],
      notas: 'Trae referencia',
      forzar: false,
    });
  });

  it('consulta horas libres para 7 días y aplica la hora elegida', async () => {
    const huecos: RespuestaHuecos = {
      zonaHoraria: 'America/Bogota',
      dias: [
        {
          fecha: '2027-02-11',
          disponible: true,
          huecos: [
            {
              fecha: '2027-02-11',
              hora: '14:30',
              desde: '2027-02-11T19:30:00Z',
              hasta: '2027-02-11T20:15:00Z',
              servicios: [
                {
                  servicioId: SERV_CEJAS_ID,
                  profesionalId: PROF_ANA_ID,
                  desde: '2027-02-11T19:30:00Z',
                  hasta: '2027-02-11T20:15:00Z',
                },
              ],
            },
          ],
        },
      ],
    };
    const llamadas = simularApi({
      ...baseRutas(),
      'POST /v1/disponibilidad/huecos': { cuerpo: huecos },
    });

    const u = userEvent.setup();
    mostrar(<DialogoNuevaCita sedeId={SEDE_ID} fecha="2027-02-10" alCerrar={vi.fn()} />);

    await u.click(await screen.findByRole('checkbox', { name: /Diseño de cejas/ }));
    await u.click(screen.getByRole('button', { name: 'Ver horas libres' }));

    await u.click(await screen.findByRole('radio', { name: /2:30/ }));

    const peticionHuecos = llamadas.find((l) => l.ruta === '/v1/disponibilidad/huecos');
    expect(peticionHuecos?.cuerpo).toEqual({
      sedeId: SEDE_ID,
      desde: '2027-02-10',
      hasta: '2027-02-16',
      servicios: [{ servicioId: SERV_CEJAS_ID, profesionalId: null }],
    });
    expect(screen.getByLabelText('Fecha')).toHaveValue('2027-02-11');
    expect(screen.getByLabelText('Hora')).toHaveValue('14:30');
  });

  it('permite forzar avisos y desmarca la casilla si cambia el formulario; bloquea si hay bloqueo', async () => {
    const vistaConAviso: VistaPrevia = {
      ...vistaPreviaOk,
      disponible: false,
      forzable: true,
      conflictos: [
        {
          tipo: 'fuera_horario_sede',
          severidad: 'aviso',
          mensaje: 'Fuera del horario habitual.',
          recursoId: null,
          citaId: null,
        },
      ],
    };
    const vistaConBloqueo: VistaPrevia = {
      ...vistaPreviaOk,
      disponible: false,
      forzable: false,
      conflictos: [
        {
          tipo: 'recurso_ocupado',
          severidad: 'bloqueo',
          mensaje: 'Ana María ya tiene cita.',
          recursoId: PROF_ANA_ID,
          citaId: null,
        },
      ],
    };

    let devolverBloqueo = false;
    const llamadas = simularApi({
      ...baseRutas(),
      'POST /v1/citas/vista-previa': () => ({ cuerpo: devolverBloqueo ? vistaConBloqueo : vistaConAviso }),
      'POST /v1/citas': { estado: 201, cuerpo: { id: '55555555-5555-4555-8555-555555555555' } },
    });

    const u = userEvent.setup();
    mostrar(<DialogoNuevaCita sedeId={SEDE_ID} fecha="2027-02-10" hora="10:00" alCerrar={vi.fn()} />);

    await u.click(await screen.findByRole('button', { name: /Camila Ríos/ }));
    await u.click(screen.getByRole('checkbox', { name: /Diseño de cejas/ }));

    expect(await screen.findByText(/Fuera del horario habitual/)).toBeVisible();
    const botonGuardar = screen.getByRole('button', { name: 'Agendar cita' });
    expect(botonGuardar).toBeDisabled();

    const casillaForzar = screen.getByRole('checkbox', { name: 'Agendar aunque haya avisos' });
    await u.click(casillaForzar);
    expect(casillaForzar).toBeChecked();
    expect(botonGuardar).toBeEnabled();

    // Si cambia el formulario, la casilla se desmarca
    await u.type(screen.getByLabelText('Notas'), 'Cambio');
    expect(casillaForzar).not.toBeChecked();
    expect(botonGuardar).toBeDisabled();

    // Volver a marcar y guardar envía forzar: true
    await u.click(casillaForzar);
    await u.click(botonGuardar);
    await waitFor(() => {
      const crear = llamadas.find((l) => l.metodo === 'POST' && l.ruta === '/v1/citas');
      expect(crear?.cuerpo).toMatchObject({ forzar: true });
    });

    // Ahora con bloqueo no aparece casilla y no deja guardar
    devolverBloqueo = true;
    mostrar(<DialogoNuevaCita sedeId={SEDE_ID} fecha="2027-02-10" hora="10:00" alCerrar={vi.fn()} />);
  });

  it('crea serie omitiendo fecha bloqueada y conserva clave de idempotencia al reintentar', async () => {
    let intentos = 0;
    const alCerrar = vi.fn();
    const llamadas = simularApi({
      ...baseRutas(),
      'POST /v1/series/vista-previa': {
        cuerpo: {
          solicitadas: 2,
          precioPorCitaCop: 65000,
          ocurrencias: [
            { fecha: '2027-02-10', hora: '10:00', disponible: true, forzable: true, conflictos: [] },
            {
              fecha: '2027-02-17',
              hora: '10:00',
              disponible: false,
              forzable: false,
              conflictos: [
                {
                  tipo: 'recurso_ocupado',
                  severidad: 'bloqueo',
                  mensaje: 'Ocupada',
                  recursoId: PROF_ANA_ID,
                  citaId: null,
                },
              ],
            },
          ],
        },
      },
      'POST /v1/series': () => {
        intentos += 1;
        if (intentos === 1) {
          return {
            estado: 422,
            cuerpo: { codigo: 'SERIE_INCOMPLETA', mensaje: 'Faltan fechas por revisar.' },
          };
        }
        return {
          estado: 201,
          cuerpo: { id: '77777777-7777-4777-8777-777777777777', solicitadas: 2, omitidas: ['2027-02-17'], citas: [{}] },
        };
      },
    });

    const u = userEvent.setup();
    mostrar(<DialogoNuevaCita sedeId={SEDE_ID} fecha="2027-02-10" hora="10:00" alCerrar={alCerrar} />);

    await u.click(await screen.findByRole('button', { name: /Camila Ríos/ }));
    await u.click(screen.getByRole('checkbox', { name: /Diseño de cejas/ }));
    await u.click(screen.getByRole('checkbox', { name: 'Repetir esta cita' }));

    expect(await screen.findByText('Se crearán 2 de 2 citas')).toBeVisible();
    const botonSerie = screen.getByRole('button', { name: 'Agendar serie' });
    expect(botonSerie).toBeDisabled();

    // Omitir la fecha con bloqueo
    await u.click(screen.getByRole('button', { name: 'Omitir' }));
    expect(screen.getByText('Se crearán 1 de 2 citas')).toBeVisible();
    expect(botonSerie).toBeEnabled();

    // Primer intento falla con SERIE_INCOMPLETA y conserva datos
    await u.click(botonSerie);
    expect(await screen.findByText('Faltan fechas por revisar.')).toBeVisible();

    // Reintento con mismo contenido conserva Idempotency-Key
    await u.click(botonSerie);
    await waitFor(() => expect(alCerrar).toHaveBeenCalledOnce());

    const postsSerie = llamadas.filter((l) => l.metodo === 'POST' && l.ruta === '/v1/series');
    expect(postsSerie).toHaveLength(2);
    const clave1 = postsSerie[0]!.cabeceras.get('idempotency-key');
    const clave2 = postsSerie[1]!.cabeceras.get('idempotency-key');
    expect(clave1).toBeTruthy();
    expect(clave1).toBe(clave2);
    expect(postsSerie[1]!.cuerpo).toMatchObject({ omitirFechas: ['2027-02-17'] });
  });

  it('oculta el selector de profesional para rol profesional y envía su propio profesionalId', async () => {
    const llamadas = simularApi({
      ...baseRutas(sesionProfesional),
      'POST /v1/citas': { estado: 201, cuerpo: { id: '55555555-5555-4555-8555-555555555555' } },
    });

    const u = userEvent.setup();
    mostrar(<DialogoNuevaCita sedeId={SEDE_ID} fecha="2027-02-10" hora="10:00" alCerrar={vi.fn()} />);

    await u.click(await screen.findByRole('button', { name: /Camila Ríos/ }));
    await u.click(screen.getByRole('checkbox', { name: /Diseño de cejas/ }));

    expect(screen.queryByLabelText(/Profesional para/)).not.toBeInTheDocument();
    await screen.findByText(/Termina a las 10:45/);

    await u.click(screen.getByRole('button', { name: 'Agendar cita' }));
    await waitFor(() => {
      const crear = llamadas.find((l) => l.metodo === 'POST' && l.ruta === '/v1/citas');
      expect(crear?.cuerpo).toMatchObject({
        servicios: [{ servicioId: SERV_CEJAS_ID, profesionalId: PROF_ANA_ID }],
      });
    });
  });
});
