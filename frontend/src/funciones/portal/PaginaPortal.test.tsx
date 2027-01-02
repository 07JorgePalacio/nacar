import type { Hueco, NegocioPublico, ReservaPublica, RespuestaHuecos } from '@nacar/contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { PaginaPortal } from './PaginaPortal.tsx';

const ID_S1 = '11111111-1111-4111-8111-111111111111';
const ID_S2 = '22222222-2222-4222-8222-222222222222';
const ID_ASESORIA = '33333333-3333-4333-8333-333333333333';
const ID_P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ID_P2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const negocioDemo = (parcial: Partial<NegocioPublico> = {}): NegocioPublico => ({
  nombre: 'Estudio Nácar',
  sede: {
    nombre: 'Sede Norte',
    slug: 'estudio-nacar',
    direccion: 'Calle 100 # 15-20',
    telefono: '+573001112233',
    zonaHoraria: 'America/Bogota',
    anticipacionMaximaDias: 10,
    textoPolitica: 'Cancela con 12 horas de anticipación para conservar tu anticipo.',
    versionPolitica: 'v1',
    cancelableEnLinea: true,
    modificableEnLinea: true,
    horasLimiteCambio: 12,
  },
  servicios: [
    {
      id: ID_S1,
      nicho: 'cejas',
      nombre: 'Diseño de cejas',
      descripcion: 'Perfilado con hilo',
      precioCop: 45000,
      anticipoCop: 15000,
      duracionMin: 30,
      profesionalIds: [ID_P1, ID_P2],
    },
    {
      id: ID_S2,
      nicho: 'pestanas',
      nombre: 'Lifting de pestañas',
      descripcion: '',
      precioCop: 95000,
      anticipoCop: 30000,
      duracionMin: 60,
      profesionalIds: [ID_P1],
    },
    {
      id: ID_ASESORIA,
      nicho: 'otro',
      nombre: 'Asesoría de cejas',
      descripcion: 'Te ayudamos a elegir',
      precioCop: 0,
      anticipoCop: 0,
      duracionMin: 15,
      profesionalIds: [ID_P1, ID_P2],
    },
  ],
  profesionales: [
    { id: ID_P1, nombre: 'Laura' },
    { id: ID_P2, nombre: 'Camila' },
  ],
  modoPrueba: true,
  ...parcial,
});

const hueco1: Hueco = {
  fecha: '2027-01-05',
  hora: '10:00',
  desde: '2027-01-05T15:00:00.000Z',
  hasta: '2027-01-05T15:30:00.000Z',
  servicios: [],
};

const respuestaHuecosConHora: RespuestaHuecos = {
  zonaHoraria: 'America/Bogota',
  dias: [
    { fecha: '2027-01-04', disponible: false, huecos: [] },
    { fecha: '2027-01-05', disponible: true, huecos: [hueco1] },
  ],
};

const reservaConfirmada: ReservaPublica = {
  estado: 'pendiente_anticipo',
  negocio: 'Estudio Nácar',
  sede: 'Sede Norte',
  slug: 'estudio-nacar',
  direccion: 'Calle 100 # 15-20',
  zonaHoraria: 'America/Bogota',
  desde: '2027-01-05T15:00:00.000Z',
  hasta: '2027-01-05T15:30:00.000Z',
  servicios: [{ servicioId: ID_S1, nombre: 'Diseño de cejas', profesionalId: ID_P2, profesional: 'Camila' }],
  precioTotalCop: 45000,
  anticipoCop: 15000,
  anticipoVenceEn: '2027-01-04T23:00:00.000Z',
  cancelable: true,
  modificable: true,
  cambiosRestantes: 2,
  version: 1,
};

const renderPortal = (ruta = '/r/estudio-nacar') =>
  mostrar(
    <Routes>
      <Route path="/r/:slug" element={<PaginaPortal />} />
      <Route path="/gestion" element={<p>Vista gestión</p>} />
    </Routes>,
    ruta,
  );

describe('PaginaPortal', () => {
  it('muestra mensaje claro cuando el slug no existe', async () => {
    simularApi({
      'GET /v1/publico/no-existe': {
        estado: 404,
        cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: 'No existe.' },
      },
    });
    renderPortal('/r/no-existe');
    expect(await screen.findByRole('heading', { name: 'No encontramos esta página de reservas' })).toBeVisible();
  });

  it('completa una reserva, envía cuerpo exacto con E.164 e idempotencia, y nunca muestra el token', async () => {
    const llamadas = simularApi({
      'GET /v1/publico/estudio-nacar': { cuerpo: negocioDemo() },
      'POST /v1/publico/estudio-nacar/huecos': { cuerpo: respuestaHuecosConHora },
      'POST /v1/publico/estudio-nacar/reservas': {
        estado: 201,
        cuerpo: { reserva: reservaConfirmada, enlaceGestion: '/gestion#token-secreto-no-mostrar-1234567890' },
      },
    });

    const u = userEvent.setup();
    renderPortal();

    // Cabecera, franja de prueba y enlace "Ya tengo una reserva"
    expect(await screen.findByRole('heading', { name: 'Estudio Nácar' })).toBeVisible();
    expect(screen.getByText('Modo de prueba: las reservas no son reales')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ya tengo una reserva' })).toHaveAttribute(
      'href',
      '/gestion?negocio=estudio-nacar',
    );

    // Solo nichos con servicios (no muestra Uñas ni Labios)
    expect(screen.queryByRole('button', { name: 'Uñas' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cejas' })).toBeVisible();

    // Paso 1: elegir servicio
    await u.click(screen.getByRole('button', { name: /Diseño de cejas/i }));
    const resumen = screen.getByRole('complementary', { name: 'Resumen de tu reserva' });
    expect(within(resumen).getByText('Diseño de cejas')).toBeVisible();
    await u.click(screen.getByRole('button', { name: 'Continuar' }));

    // Paso 2: elegir profesional (por defecto Cualquiera disponible)
    const tituloPaso2 = await screen.findByRole('heading', { name: 'Con quién' });
    expect(tituloPaso2).toHaveFocus();
    expect(screen.getByRole('radio', { name: /Cualquiera disponible/i })).toBeChecked();
    await u.click(screen.getByRole('radio', { name: 'Camila' }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));

    // Paso 3: elegir fecha y hora
    expect(await screen.findByRole('heading', { name: 'Cuándo' })).toHaveFocus();
    await u.click(await screen.findByRole('radio', { name: /10:00/ }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));

    // Paso 4: datos y consentimientos
    expect(await screen.findByRole('heading', { name: 'Tus datos' })).toHaveFocus();
    expect(screen.getByText(/Cancela con 12 horas de anticipación/)).toBeVisible();
    expect(screen.queryByLabelText(/avisos de mi reserva por correo/i)).not.toBeInTheDocument();

    await u.type(screen.getByLabelText('Nombre'), 'Ana');
    await u.type(screen.getByLabelText('Apellido'), 'Gómez');
    await u.type(screen.getByLabelText('Celular'), '300 555 0199');
    await u.type(screen.getByLabelText('Correo (opcional)'), 'ANA@example.com');

    expect(screen.getByLabelText(/avisos de mi reserva por correo/i)).toBeVisible();
    await u.click(screen.getByLabelText('Acepto la política de reserva'));
    await u.click(screen.getByLabelText('Autorizo el tratamiento de mis datos personales'));
    await u.click(screen.getByLabelText(/WhatsApp/i));
    await u.click(screen.getByLabelText(/por correo/i));

    await u.click(screen.getByRole('button', { name: 'Reservar' }));

    // Confirmación
    expect(await screen.findByRole('heading', { name: 'Falta pagar el anticipo' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver o cambiar mi reserva' })).toHaveAttribute(
      'href',
      '/gestion?negocio=estudio-nacar',
    );
    expect(screen.queryByText(/token-secreto/)).not.toBeInTheDocument();

    const llamadaReserva = llamadas.find((l) => l.ruta === '/v1/publico/estudio-nacar/reservas')!;
    expect(llamadaReserva.cabeceras.get('idempotency-key')).toBeTruthy();
    expect(llamadaReserva.cuerpo).toEqual({
      fecha: '2027-01-05',
      hora: '10:00',
      servicios: [{ servicioId: ID_S1, profesionalId: ID_P2 }],
      cliente: {
        nombre: 'Ana',
        apellido: 'Gómez',
        celular: '+573005550199',
        correo: 'ana@example.com',
      },
      aceptaPolitica: true,
      aceptaDatos: true,
      versionPolitica: 'v1',
      aceptaWhatsapp: true,
      aceptaCorreo: true,
    });
  });

  it('salta el paso de profesional si solo hay una opción y muestra teléfono si no hay asesoría', async () => {
    const sinAsesoria = negocioDemo({
      servicios: negocioDemo().servicios.filter((s) => s.id !== ID_ASESORIA),
    });
    simularApi({
      'GET /v1/publico/estudio-nacar': { cuerpo: sinAsesoria },
      'POST /v1/publico/estudio-nacar/huecos': { cuerpo: respuestaHuecosConHora },
    });

    const u = userEvent.setup();
    renderPortal();

    await screen.findByRole('heading', { name: 'Estudio Nácar' });
    await u.click(screen.getByRole('button', { name: 'No sé cuál elegir' }));
    expect(screen.getByRole('link', { name: '+573001112233' })).toBeVisible();

    await u.click(screen.getByRole('button', { name: 'Pestañas' }));
    await u.click(screen.getByRole('button', { name: /Lifting de pestañas/i }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));

    // Debe saltar el paso "Con quién" e ir directo a "Cuándo"
    expect(await screen.findByRole('heading', { name: 'Cuándo' })).toBeVisible();
  });

  it('propone servicio de asesoría en "No sé cuál elegir" y ofrece semana siguiente si está llena', async () => {
    let llamadasHuecos = 0;
    simularApi({
      'GET /v1/publico/estudio-nacar': { cuerpo: negocioDemo() },
      'POST /v1/publico/estudio-nacar/huecos': () => {
        llamadasHuecos += 1;
        if (llamadasHuecos === 1) {
          return {
            cuerpo: {
              zonaHoraria: 'America/Bogota',
              dias: [{ fecha: '2027-01-04', disponible: false, huecos: [] }],
            },
          };
        }
        return { cuerpo: respuestaHuecosConHora };
      },
    });

    const u = userEvent.setup();
    renderPortal();

    await screen.findByRole('heading', { name: 'Estudio Nácar' });
    await u.click(screen.getByRole('button', { name: 'No sé cuál elegir' }));
    await u.click(screen.getByRole('button', { name: 'Elegir Asesoría de cejas' }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('No hay horas libres esta semana.')).toBeVisible();
    await u.click(screen.getByRole('button', { name: 'Ver semana siguiente' }));
    expect(await screen.findByRole('radio', { name: /10:00/ })).toBeVisible();
  });

  it('ante CONFLICTOS vuelve al paso de hora, recarga huecos y conserva los datos escritos', async () => {
    let llamadasHuecos = 0;
    simularApi({
      'GET /v1/publico/estudio-nacar': { cuerpo: negocioDemo() },
      'POST /v1/publico/estudio-nacar/huecos': () => {
        llamadasHuecos += 1;
        return { cuerpo: respuestaHuecosConHora };
      },
      'POST /v1/publico/estudio-nacar/reservas': {
        estado: 422,
        cuerpo: { codigo: 'CONFLICTOS', mensaje: 'La hora ya se ocupó.' },
      },
    });

    const u = userEvent.setup();
    renderPortal();

    await u.click(await screen.findByRole('button', { name: /Diseño de cejas/i }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await u.click(await screen.findByRole('radio', { name: /10:00/ }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));

    await u.type(screen.getByLabelText('Nombre'), 'Sofía');
    await u.type(screen.getByLabelText('Celular'), '3001234567');
    await u.click(screen.getByLabelText('Acepto la política de reserva'));
    await u.click(screen.getByLabelText('Autorizo el tratamiento de mis datos personales'));
    await u.click(screen.getByRole('button', { name: 'Reservar' }));

    expect(await screen.findByRole('heading', { name: 'Cuándo' })).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent(/Esa hora ya se ocupó/i);
    expect(llamadasHuecos).toBeGreaterThanOrEqual(2);

    // Al volver a elegir hora, conserva el nombre escrito
    await u.click(await screen.findByRole('radio', { name: /10:00/ }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByLabelText('Nombre')).toHaveValue('Sofía');
  });

  it('ante CAMBIOS_PENDIENTES recarga la ficha y pide aceptar la política de nuevo', async () => {
    let version = 1;
    simularApi({
      'GET /v1/publico/estudio-nacar': () => ({
        cuerpo: negocioDemo({
          sede: {
            ...negocioDemo().sede,
            versionPolitica: `v${version}`,
            textoPolitica: version === 1 ? 'Política v1' : 'Política v2 actualizada',
          },
        }),
      }),
      'POST /v1/publico/estudio-nacar/huecos': { cuerpo: respuestaHuecosConHora },
      'POST /v1/publico/estudio-nacar/reservas': () => {
        version = 2;
        return {
          estado: 409,
          cuerpo: { codigo: 'CAMBIOS_PENDIENTES', mensaje: 'La política cambió.' },
        };
      },
    });

    const u = userEvent.setup();
    renderPortal();

    await u.click(await screen.findByRole('button', { name: /Diseño de cejas/i }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await u.click(await screen.findByRole('radio', { name: /10:00/ }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));

    await u.type(screen.getByLabelText('Nombre'), 'Valeria');
    await u.type(screen.getByLabelText('Celular'), '3001234567');
    await u.click(screen.getByLabelText('Acepto la política de reserva'));
    await u.click(screen.getByLabelText('Autorizo el tratamiento de mis datos personales'));
    await u.click(screen.getByRole('button', { name: 'Reservar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/política de reserva cambió/i);
    expect(await screen.findByText('Política v2 actualizada')).toBeVisible();
    expect(screen.getByLabelText('Acepto la política de reserva')).not.toBeChecked();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Valeria');
  });

  it('vuelve al paso anterior sin perder lo elegido y reutiliza la clave de idempotencia al reintentar', async () => {
    let intentos = 0;
    const llamadas = simularApi({
      'GET /v1/publico/estudio-nacar': { cuerpo: negocioDemo() },
      'POST /v1/publico/estudio-nacar/huecos': { cuerpo: respuestaHuecosConHora },
      'POST /v1/publico/estudio-nacar/reservas': () => {
        intentos += 1;
        if (intentos === 1) {
          return { estado: 500, cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'Fallo temporal.' } };
        }
        return { estado: 201, cuerpo: { reserva: reservaConfirmada, enlaceGestion: '/gestion#secreto' } };
      },
    });

    const u = userEvent.setup();
    renderPortal();

    await u.click(await screen.findByRole('button', { name: /Diseño de cejas/i }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await u.click(screen.getByRole('radio', { name: 'Camila' }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));

    // Volver al paso 2 conserva a Camila elegida
    await u.click(screen.getByRole('button', { name: 'Volver' }));
    expect(await screen.findByRole('heading', { name: 'Con quién' })).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Camila' })).toBeChecked();

    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await u.click(await screen.findByRole('radio', { name: /10:00/ }));
    await u.click(screen.getByRole('button', { name: 'Continuar' }));

    await u.type(screen.getByLabelText('Nombre'), 'Laura');
    await u.type(screen.getByLabelText('Celular'), '+573001234567');
    await u.click(screen.getByLabelText('Acepto la política de reserva'));
    await u.click(screen.getByLabelText('Autorizo el tratamiento de mis datos personales'));

    // Primer intento falla (500), reintento envía la misma Idempotency-Key
    await u.click(screen.getByRole('button', { name: 'Reservar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Fallo temporal.');

    await u.click(screen.getByRole('button', { name: 'Reservar' }));
    expect(await screen.findByRole('heading', { name: 'Falta pagar el anticipo' })).toBeVisible();

    const reservas = llamadas.filter((l) => l.ruta === '/v1/publico/estudio-nacar/reservas');
    expect(reservas).toHaveLength(2);
    expect(reservas[0]!.cabeceras.get('idempotency-key')).toBe(reservas[1]!.cabeceras.get('idempotency-key'));
  });
});
