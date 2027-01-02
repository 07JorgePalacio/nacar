import type { Hueco, ReservaPublica, RespuestaHuecos } from '@nacar/contratos';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { PaginaGestion } from './PaginaGestion.tsx';

const ID_S1 = '11111111-1111-4111-8111-111111111111';
const ID_P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const reservaDemo = (parcial: Partial<ReservaPublica> = {}): ReservaPublica => ({
  estado: 'confirmada',
  negocio: 'Estudio Nácar',
  sede: 'Sede Norte',
  slug: 'estudio-nacar',
  direccion: 'Calle 100 # 15-20',
  zonaHoraria: 'America/Bogota',
  desde: '2027-01-05T15:00:00.000Z',
  hasta: '2027-01-05T15:30:00.000Z',
  servicios: [{ servicioId: ID_S1, nombre: 'Diseño de cejas', profesionalId: ID_P1, profesional: 'Laura' }],
  precioTotalCop: 45000,
  anticipoCop: 15000,
  anticipoVenceEn: null,
  cancelable: true,
  modificable: true,
  cambiosRestantes: 2,
  version: 3,
  ...parcial,
});

const huecoNuevo: Hueco = {
  fecha: '2027-01-07',
  hora: '14:30',
  desde: '2027-01-07T19:30:00.000Z',
  hasta: '2027-01-07T20:00:00.000Z',
  servicios: [],
};

const huecosGestion: RespuestaHuecos = {
  zonaHoraria: 'America/Bogota',
  dias: [{ fecha: '2027-01-07', disponible: true, huecos: [huecoNuevo] }],
};

const renderGestion = (ruta = '/gestion', estricto = false) => {
  const contenido = (
    <Routes>
      <Route path="/gestion" element={<PaginaGestion />} />
      <Route path="/r/:slug" element={<p>Portal negocio</p>} />
    </Routes>
  );
  return mostrar(estricto ? <StrictMode>{contenido}</StrictMode> : contenido, ruta);
};

describe('PaginaGestion', () => {
  it('canjea #token una sola vez incluso en StrictMode y limpia el fragmento con replaceState', async () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    const llamadas = simularApi({
      'POST /v1/gestion/sesion': { cuerpo: reservaDemo() },
    });

    renderGestion('/gestion#token-de-prueba-123456789012345', true);

    expect(await screen.findByText('Diseño de cejas')).toBeVisible();
    const canjes = llamadas.filter((l) => l.ruta === '/v1/gestion/sesion');
    expect(canjes).toHaveLength(1);
    expect(canjes[0]!.cuerpo).toEqual({ token: 'token-de-prueba-123456789012345' });
    expect(replaceSpy).toHaveBeenCalled();
    replaceSpy.mockRestore();
  });

  it('oculta los botones si modificable y cancelable son falsos y no sugiere cambios en línea', async () => {
    simularApi({
      'GET /v1/gestion': { cuerpo: reservaDemo({ modificable: false, cancelable: false }) },
    });

    renderGestion('/gestion');

    expect(await screen.findByText('Diseño de cejas')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Cambiar fecha' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar reserva' })).not.toBeInTheDocument();
  });

  it('permite cambiar fecha mostrando cambios restantes, antes y después, y envía cuerpo exacto', async () => {
    const llamadas = simularApi({
      'GET /v1/gestion': { cuerpo: reservaDemo() },
      'GET /v1/gestion/huecos': { cuerpo: huecosGestion },
      'POST /v1/gestion/mover': {
        cuerpo: reservaDemo({ desde: huecoNuevo.desde, hasta: huecoNuevo.hasta, cambiosRestantes: 1, version: 4 }),
      },
    });

    const u = userEvent.setup();
    renderGestion('/gestion');

    await u.click(await screen.findByRole('button', { name: 'Cambiar fecha' }));
    expect(screen.getByText('Te quedan 2 cambios disponibles.')).toBeVisible();

    await u.click(await screen.findByRole('radio', { name: /2:30/ }));
    expect(screen.getByText('Antes')).toBeVisible();
    expect(screen.getByText('Después')).toBeVisible();

    await u.click(screen.getByRole('button', { name: 'Confirmar cambio' }));

    const llamadaMover = llamadas.find((l) => l.ruta === '/v1/gestion/mover')!;
    expect(llamadaMover.cuerpo).toEqual({ version: 3, fecha: '2027-01-07', hora: '14:30' });
  });

  it('permite cancelar con motivo opcional y ofrece reservar de nuevo', async () => {
    const llamadas = simularApi({
      'GET /v1/gestion': { cuerpo: reservaDemo() },
      'POST /v1/gestion/cancelar': {
        cuerpo: reservaDemo({ estado: 'cancelada', cancelable: false, modificable: false, version: 4 }),
      },
    });

    const u = userEvent.setup();
    renderGestion('/gestion');

    await u.click(await screen.findByRole('button', { name: 'Cancelar reserva' }));
    await u.type(screen.getByLabelText('Motivo (opcional)'), 'Surgió un imprevisto');
    await u.click(screen.getByRole('button', { name: 'Confirmar cancelación' }));

    expect(await screen.findByText('Tu reserva fue cancelada.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Reservar de nuevo' })).toHaveAttribute('href', '/r/estudio-nacar');

    const llamadaCancelar = llamadas.find((l) => l.ruta === '/v1/gestion/cancelar')!;
    expect(llamadaCancelar.cuerpo).toEqual({ version: 3, motivo: 'Surgió un imprevisto' });
  });

  it('con ENLACE_INVALIDO y ?negocio pide celular y responde el mensaje uniforme', async () => {
    const llamadas = simularApi({
      'GET /v1/gestion': {
        estado: 401,
        cuerpo: { codigo: 'ENLACE_INVALIDO', mensaje: 'Enlace vencido.' },
      },
      'POST /v1/publico/estudio-nacar/enlaces': { cuerpo: { ok: true } },
    });

    const u = userEvent.setup();
    renderGestion('/gestion?negocio=estudio-nacar');

    expect(await screen.findByRole('heading', { name: 'Este enlace ya se usó o venció' })).toBeVisible();
    await u.type(screen.getByLabelText('Celular'), '300 555 0199');
    await u.click(screen.getByRole('button', { name: 'Pedir nuevo enlace' }));

    expect(
      await screen.findByText('Si hay una reserva con ese celular, te enviamos un enlace por WhatsApp.'),
    ).toBeVisible();
    expect(llamadas.at(-1)!.cuerpo).toEqual({ celular: '+573005550199' });
  });

  it('con ENLACE_INVALIDO sin ?negocio pide escribir al negocio sin formulario de celular', async () => {
    simularApi({
      'GET /v1/gestion': {
        estado: 401,
        cuerpo: { codigo: 'ENLACE_INVALIDO', mensaje: 'Enlace vencido.' },
      },
    });

    renderGestion('/gestion');

    expect(await screen.findByRole('heading', { name: 'Este enlace ya se usó o venció' })).toBeVisible();
    expect(screen.getByText(/Escríbele al negocio/i)).toBeVisible();
    expect(screen.queryByLabelText('Celular')).not.toBeInTheDocument();
  });

  it('ante CAMBIOS_PENDIENTES recarga la reserva y avisa', async () => {
    let cargas = 0;
    simularApi({
      'GET /v1/gestion': () => {
        cargas += 1;
        return { cuerpo: reservaDemo({ version: cargas === 1 ? 3 : 4 }) };
      },
      'POST /v1/gestion/cancelar': {
        estado: 409,
        cuerpo: { codigo: 'CAMBIOS_PENDIENTES', mensaje: 'La reserva cambió.' },
      },
    });

    const u = userEvent.setup();
    renderGestion('/gestion');

    await u.click(await screen.findByRole('button', { name: 'Cancelar reserva' }));
    await u.click(screen.getByRole('button', { name: 'Confirmar cancelación' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Tu reserva cambió/i);
    expect(cargas).toBeGreaterThanOrEqual(2);
  });
});
