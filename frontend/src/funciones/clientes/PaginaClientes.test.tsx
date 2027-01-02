import type { Cliente, Consentimiento, Sede, SesionActual } from '@nacar/contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { DialogoCliente } from './DialogoCliente.tsx';
import { PaginaClientes } from './PaginaClientes.tsx';

const sesionDuena: SesionActual = {
  usuario: {
    id: '00000000-0000-4000-8000-000000000001',
    nombre: 'Dueña',
    correo: 'd@example.com',
    rol: 'duena',
    profesionalId: null,
    activo: true,
  },
  empresa: { id: '00000000-0000-4000-8000-000000000002', nombre: 'Demo', slug: 'demo' },
  modoPrueba: true,
};

const sedeDemo: Sede = {
  id: '00000000-0000-4000-8000-000000000010',
  nombre: 'Sede Norte',
  slug: 'sede-norte',
  direccion: '',
  telefono: '',
  zonaHoraria: 'America/Bogota',
  activa: true,
  version: 1,
  pasoGrillaMin: 15,
  anticipacionMinimaMin: 60,
  anticipacionMaximaDias: 30,
  reservaEnLinea: true,
  cancelableEnLinea: true,
  modificableEnLinea: true,
  horasLimiteCambio: 12,
  maxCambiosCliente: 2,
  minutosVenceAnticipo: 30,
  textoPolitica: '',
  versionPolitica: 'v1',
};

const ana: Cliente = {
  id: '00000000-0000-4000-8000-000000000101',
  nombre: 'Ana',
  apellido: 'Gómez',
  celular: '+573001234567',
  correo: 'ana@example.com',
  notas: 'Prefiere tardes',
  aceptaWhatsapp: true,
  aceptaCorreo: false,
  activo: true,
  version: 2,
};

const luisaInactiva: Cliente = {
  id: '00000000-0000-4000-8000-000000000102',
  nombre: 'Luisa',
  apellido: 'Mora',
  celular: null,
  correo: null,
  notas: '',
  aceptaWhatsapp: false,
  aceptaCorreo: false,
  activo: false,
  version: 1,
};

const Ubicacion = () => {
  const loc = useLocation();
  return <output data-testid="ubicacion">{loc.search}</output>;
};

it('distingue entre sin clientas y búsqueda sin resultados, sincronizando ?q= tras 250 ms', async () => {
  const llamadas = simularApi({
    'GET /v1/sesion': { cuerpo: sesionDuena },
    'GET /v1/clientes': (_, url) => ({
      cuerpo: { clientes: [], total: 0, q: url.searchParams.get('q') },
    }),
  });

  const u = userEvent.setup();
  mostrar(
    <>
      <PaginaClientes />
      <Ubicacion />
    </>,
    '/clientes',
  );

  expect(await screen.findByText('Aún no hay clientas')).toBeVisible();

  await u.type(screen.getByRole('searchbox', { name: 'Buscar clienta' }), 'zoe');

  await waitFor(() => expect(screen.getByTestId('ubicacion')).toHaveTextContent('?q=zoe'));
  expect(await screen.findByText('Nadie coincide con la búsqueda')).toBeVisible();
  expect(llamadas.some((l) => l.ruta === '/v1/clientes' && l.url.searchParams.get('q') === 'zoe')).toBe(true);
});

it('lista clientas con total, marca inactivas y pagina de a 30', async () => {
  const llamadas = simularApi({
    'GET /v1/sesion': { cuerpo: sesionDuena },
    'GET /v1/clientes': (_, url) => {
      const desp = Number(url.searchParams.get('desplazamiento') ?? 0);
      return {
        cuerpo: {
          clientes:
            desp === 0
              ? [ana, luisaInactiva]
              : [{ ...ana, id: '00000000-0000-4000-8000-000000000103', nombre: 'Sofía' }],
          total: 35,
        },
      };
    },
  });

  const u = userEvent.setup();
  mostrar(<PaginaClientes />, '/clientes');

  expect(await screen.findByText('35 resultados')).toBeVisible();
  const tabla = screen.getByRole('table');
  expect(within(tabla).getByText('Ana Gómez')).toBeVisible();
  expect(within(tabla).getByText('300 123 4567')).toBeVisible();
  expect(within(tabla).getByText('Inactiva')).toBeVisible();

  const btnAnterior = screen.getByRole('button', { name: 'Anterior' });
  const btnSiguiente = screen.getByRole('button', { name: 'Siguiente' });
  expect(btnAnterior).toBeDisabled();
  expect(btnSiguiente).toBeEnabled();

  await u.click(btnSiguiente);
  expect(await within(screen.getByRole('table')).findByText('Sofía Gómez')).toBeVisible();
  expect(llamadas.some((l) => l.ruta === '/v1/clientes' && l.url.searchParams.get('desplazamiento') === '30')).toBe(
    true,
  );

  await u.click(screen.getByRole('button', { name: 'Anterior' }));
  expect(await within(screen.getByRole('table')).findByText('Ana Gómez')).toBeVisible();
});

it('crea clienta convirtiendo celular colombiano a E.164 y ocultando avisos sin contacto', async () => {
  const alGuardar = vi.fn();
  const llamadas = simularApi({
    'POST /v1/clientes': { estado: 201, cuerpo: ana },
  });

  const u = userEvent.setup();
  mostrar(<DialogoCliente alGuardar={alGuardar} alCerrar={vi.fn()} />);

  expect(screen.queryByRole('checkbox', { name: 'Acepta avisos por WhatsApp' })).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox', { name: 'Acepta avisos por correo' })).not.toBeInTheDocument();

  await u.type(screen.getByLabelText('Nombre'), 'Ana');
  await u.type(screen.getByLabelText('Apellido'), 'Gómez');
  await u.type(screen.getByLabelText('Celular'), '300 123 4567');

  const chkWa = await screen.findByRole('checkbox', { name: 'Acepta avisos por WhatsApp' });
  expect(screen.queryByRole('checkbox', { name: 'Acepta avisos por correo' })).not.toBeInTheDocument();
  await u.click(chkWa);

  await u.click(screen.getByRole('button', { name: 'Crear clienta' }));

  await waitFor(() => expect(alGuardar).toHaveBeenCalledWith(ana));
  expect(llamadas.at(-1)!.cuerpo).toEqual({
    nombre: 'Ana',
    apellido: 'Gómez',
    celular: '+573001234567',
    correo: null,
    notas: '',
    aceptaWhatsapp: true,
    aceptaCorreo: false,
  });
});

it('al editar envía version y solo lo cambiado, y muestra YA_EXISTE junto al celular', async () => {
  const alGuardar = vi.fn();
  let intento = 0;
  const llamadas = simularApi({
    'PATCH /v1/clientes/00000000-0000-4000-8000-000000000101': () => {
      intento += 1;
      if (intento === 1) {
        return {
          estado: 409,
          cuerpo: { codigo: 'YA_EXISTE', mensaje: 'Duplicado' },
        };
      }
      return { cuerpo: { ...ana, celular: '+15551234567', version: 3 } };
    },
  });

  const u = userEvent.setup();
  mostrar(<DialogoCliente cliente={ana} alGuardar={alGuardar} alCerrar={vi.fn()} />);

  const campoCel = screen.getByLabelText('Celular');
  expect(campoCel).toHaveValue('300 123 4567');

  await u.clear(campoCel);
  await u.type(campoCel, '+1 555 123 4567');
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));

  expect(await screen.findByText('Ya hay una clienta con ese celular.')).toBeVisible();
  expect(llamadas[0]!.cuerpo).toEqual({
    version: 2,
    celular: '+15551234567',
  });

  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(alGuardar).toHaveBeenCalled());
});

it('recupera CAMBIOS_PENDIENTES recargando la clienta sin perder lo escrito', async () => {
  const alGuardar = vi.fn();
  let intentos = 0;
  const llamadas = simularApi({
    'PATCH /v1/clientes/00000000-0000-4000-8000-000000000101': () => {
      intentos += 1;
      if (intentos === 1) {
        return { estado: 409, cuerpo: { codigo: 'CAMBIOS_PENDIENTES', mensaje: 'Cambió.' } };
      }
      return { cuerpo: { ...ana, notas: 'Nota nueva', version: 4 } };
    },
    'GET /v1/clientes/00000000-0000-4000-8000-000000000101': {
      cuerpo: { ...ana, version: 3 },
    },
  });

  const u = userEvent.setup();
  mostrar(<DialogoCliente cliente={ana} alGuardar={alGuardar} alCerrar={vi.fn()} />);

  const campoNotas = screen.getByLabelText('Notas');
  await u.clear(campoNotas);
  await u.type(campoNotas, 'Nota nueva');
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Otra persona cambió los datos');
  expect(campoNotas).toHaveValue('Nota nueva');

  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(alGuardar).toHaveBeenCalled());
  expect(llamadas.at(-1)!.cuerpo).toEqual({ version: 3, notas: 'Nota nueva' });
});

it('abre ficha de clienta, muestra consentimientos y registra uno presencial', async () => {
  const listaConsentimientos: z.infer<typeof Consentimiento>[] = [
    {
      id: '00000000-0000-4000-8000-000000000201',
      tipo: 'datos_personales',
      versionTexto: 'v1.0',
      canal: 'en_linea',
      aceptadoEn: '2027-01-01T15:00:00Z',
    },
  ];
  const llamadas = simularApi({
    'GET /v1/sesion': { cuerpo: sesionDuena },
    'GET /v1/sedes': { cuerpo: { sedes: [sedeDemo] } },
    'GET /v1/clientes': { cuerpo: { clientes: [ana], total: 1 } },
    'GET /v1/clientes/00000000-0000-4000-8000-000000000101/consentimientos': () => ({
      cuerpo: { consentimientos: listaConsentimientos },
    }),
    'POST /v1/clientes/00000000-0000-4000-8000-000000000101/consentimientos': (cuerpo) => {
      const creado: z.infer<typeof Consentimiento> = {
        id: '00000000-0000-4000-8000-000000000202',
        tipo: (cuerpo as { tipo: 'datos_personales' | 'politica_reserva' }).tipo,
        versionTexto: (cuerpo as { versionTexto: string }).versionTexto,
        canal: 'presencial',
        aceptadoEn: '2027-01-01T18:00:00Z',
      };
      listaConsentimientos.push(creado);
      return { estado: 201, cuerpo: creado };
    },
  });

  const u = userEvent.setup();
  mostrar(<PaginaClientes />, '/clientes');

  const tabla = await screen.findByRole('table');
  await u.click(within(tabla).getByRole('button', { name: 'Ver ficha' }));

  const dialogo = await screen.findByRole('dialog');
  expect(within(dialogo).getByText('Datos personales')).toBeVisible();
  expect(within(dialogo).getByText('En línea')).toBeVisible();
  expect(within(dialogo).getByText(/Versión v1\.0/)).toBeVisible();

  await u.click(within(dialogo).getByRole('button', { name: 'Registrar consentimiento' }));
  await u.selectOptions(within(dialogo).getByLabelText('Tipo de consentimiento'), 'politica_reserva');
  await u.type(within(dialogo).getByLabelText('Versión del texto'), 'v2.1');
  await u.click(within(dialogo).getByRole('button', { name: 'Guardar consentimiento' }));

  expect(await within(dialogo).findByText('Política de reserva')).toBeVisible();
  expect(within(dialogo).getByText('Presencial')).toBeVisible();
  const post = llamadas.find((l) => l.metodo === 'POST');
  expect(post?.cuerpo).toEqual({ tipo: 'politica_reserva', versionTexto: 'v2.1' });
});
