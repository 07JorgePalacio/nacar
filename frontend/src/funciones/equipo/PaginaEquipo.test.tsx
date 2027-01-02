import type { Recurso, Sede, Servicio, SesionActual, Usuario } from '@nacar/contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { PaginaEquipo } from './PaginaEquipo.tsx';

const SEDE_ID = '00000000-0000-4000-8000-000000000001';
const PROF_ID = '00000000-0000-4000-8000-000000000011';
const CABINA_ID = '00000000-0000-4000-8000-000000000012';
const SERV_ID = '00000000-0000-4000-8000-000000000021';
const DUENA_ID = '00000000-0000-4000-8000-000000000031';
const OTRO_ID = '00000000-0000-4000-8000-000000000032';

const sedeBase: Sede = {
  id: SEDE_ID,
  nombre: 'Sede Norte',
  slug: 'sede-norte',
  direccion: 'Calle 100',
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
  minutosVenceAnticipo: 30,
  textoPolitica: 'Llegar puntual.',
  versionPolitica: 'v1',
};

const recursosBase: Recurso[] = [
  {
    id: PROF_ID,
    sedeId: SEDE_ID,
    tipo: 'profesional',
    nombre: 'Camila',
    color: '#123b3a',
    enLinea: true,
    activo: true,
    version: 3,
    servicios: [{ servicioId: SERV_ID, minutosExtra: 0 }],
  },
  {
    id: CABINA_ID,
    sedeId: SEDE_ID,
    tipo: 'cabina',
    nombre: 'Cabina 1',
    color: '#a8402f',
    enLinea: false,
    activo: true,
    version: 1,
    servicios: [],
  },
];

const serviciosBase: Servicio[] = [
  {
    id: SERV_ID,
    nicho: 'cejas',
    nombre: 'Diseño de cejas',
    descripcion: '',
    precioCop: 45000,
    anticipo: { tipo: 'ninguno' },
    margenAntesMin: 0,
    margenDespuesMin: 0,
    enLinea: true,
    fases: [{ nombre: 'Diseño', minutos: 45, ocupaProfesional: true, tipoRecurso: null }],
    duracionMin: 45,
    activo: true,
    version: 1,
  },
];

const sesionConRol = (rol: Usuario['rol']): SesionActual => ({
  usuario: {
    id: DUENA_ID,
    nombre: 'Ana Dueña',
    correo: 'ana@example.com',
    rol,
    profesionalId: null,
    activo: true,
  },
  empresa: { id: '00000000-0000-4000-8000-000000000099', nombre: 'Nácar Demo', slug: 'nacar-demo' },
  modoPrueba: true,
});

it('agrupa recursos por tipo y oculta edición y usuarios a quien no tiene permiso', async () => {
  simularApi({
    'GET /v1/sesion': { cuerpo: sesionConRol('recepcion') },
    'GET /v1/sedes': { cuerpo: { sedes: [sedeBase] } },
    'GET /v1/recursos': { cuerpo: { recursos: recursosBase } },
  });

  mostrar(<PaginaEquipo />);

  expect(await screen.findByRole('heading', { name: 'Profesionales' })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Cabinas' })).toBeVisible();
  expect(screen.getByText('Camila')).toBeVisible();
  expect(screen.getByText('Cabina 1')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Nuevo recurso' })).not.toBeInTheDocument();
  expect(screen.queryByRole('tab', { name: 'Usuarios' })).not.toBeInTheDocument();
});

it('crea recurso y muestra cuántas citas futuras bloquean la desactivación', async () => {
  const u = userEvent.setup();
  const llamadas = simularApi({
    'GET /v1/sesion': { cuerpo: sesionConRol('duena') },
    'GET /v1/sedes': { cuerpo: { sedes: [sedeBase] } },
    'GET /v1/recursos': { cuerpo: { recursos: recursosBase } },
    'POST /v1/recursos': (cuerpo) => ({
      estado: 201,
      cuerpo: {
        id: '00000000-0000-4000-8000-000000000019',
        ...(cuerpo as Omit<Recurso, 'id' | 'activo' | 'version' | 'servicios'>),
        activo: true,
        version: 1,
        servicios: [],
      },
    }),
    [`PATCH /v1/recursos/${PROF_ID}`]: {
      estado: 422,
      cuerpo: {
        codigo: 'REGLA_NEGOCIO',
        mensaje: 'El recurso tiene citas futuras.',
        detalle: { citas: 4 },
      },
    },
  });

  mostrar(<PaginaEquipo />);
  await screen.findByText('Camila');

  await u.click(screen.getByRole('button', { name: 'Nuevo recurso' }));
  const dialogoCrear = screen.getByRole('dialog', { name: 'Nuevo recurso' });
  await u.selectOptions(within(dialogoCrear).getByLabelText('Tipo'), 'equipo');
  await u.type(within(dialogoCrear).getByLabelText('Nombre'), 'Lámpara LED');
  await u.click(within(dialogoCrear).getByRole('button', { name: 'Crear recurso' }));

  const post = llamadas.find((l) => l.metodo === 'POST' && l.ruta === '/v1/recursos');
  expect(post?.cuerpo).toEqual({
    sedeId: SEDE_ID,
    tipo: 'equipo',
    nombre: 'Lámpara LED',
    color: '#8a5a6b',
    enLinea: true,
  });

  await u.click(screen.getByRole('button', { name: 'Editar Camila' }));
  const dialogoEditar = screen.getByRole('dialog', { name: 'Editar Camila' });
  await u.click(within(dialogoEditar).getByLabelText('Recurso activo'));
  await u.click(within(dialogoEditar).getByRole('button', { name: 'Guardar cambios' }));

  const patch = llamadas.find((l) => l.metodo === 'PATCH' && l.ruta === `/v1/recursos/${PROF_ID}`);
  expect(patch?.cuerpo).toEqual({ version: 3, activo: false });
  expect(await within(dialogoEditar).findByRole('alert')).toHaveTextContent(
    'hay 4 citas futuras que debes mover o cancelar antes',
  );
});

it('asigna servicios con minutos extra negativos y guarda horario de la profesional', async () => {
  const u = userEvent.setup();
  const llamadas = simularApi({
    'GET /v1/sesion': { cuerpo: sesionConRol('duena') },
    'GET /v1/sedes': { cuerpo: { sedes: [sedeBase] } },
    'GET /v1/recursos': { cuerpo: { recursos: recursosBase } },
    'GET /v1/servicios': { cuerpo: { servicios: serviciosBase } },
    [`PUT /v1/recursos/${PROF_ID}/servicios`]: { cuerpo: recursosBase[0] },
    [`GET /v1/recursos/${PROF_ID}/horario`]: {
      cuerpo: { turnos: [{ diaSemana: 1, desde: '09:00', hasta: '17:00' }] },
    },
    [`PUT /v1/recursos/${PROF_ID}/horario`]: (cuerpo) => ({ cuerpo }),
  });

  mostrar(<PaginaEquipo />);
  await screen.findByText('Camila');

  await u.click(screen.getByRole('button', { name: 'Servicios y horario' }));
  const dialogo = screen.getByRole('dialog', { name: 'Configurar a Camila' });
  const extraInput = await within(dialogo).findByLabelText('Minutos extra para Diseño de cejas');
  await u.clear(extraInput);
  await u.type(extraInput, '-10');
  await u.click(within(dialogo).getByRole('button', { name: 'Guardar servicios' }));

  const putServ = llamadas.find((l) => l.metodo === 'PUT' && l.ruta.endsWith('/servicios'));
  expect(putServ?.cuerpo).toEqual({ servicios: [{ servicioId: SERV_ID, minutosExtra: -10 }] });

  await u.click(within(dialogo).getByRole('tab', { name: 'Horario semanal' }));
  await within(dialogo).findByLabelText('Lunes abierto');
  await u.click(within(dialogo).getByRole('button', { name: 'Guardar horario' }));

  const putHor = llamadas.find((l) => l.metodo === 'PUT' && l.ruta.endsWith('/horario'));
  expect(putHor?.cuerpo).toEqual({ turnos: [{ diaSemana: 1, desde: '09:00', hasta: '17:00' }] });
});

it('gestiona usuarios: exige profesional vinculada, protege cuenta propia y avisa al cambiar clave propia', async () => {
  const u = userEvent.setup();
  const usuariosBase: Usuario[] = [
    {
      id: DUENA_ID,
      nombre: 'Ana Dueña',
      correo: 'ana@example.com',
      rol: 'duena',
      profesionalId: null,
      activo: true,
    },
    {
      id: OTRO_ID,
      nombre: 'Laura',
      correo: 'laura@example.com',
      rol: 'recepcion',
      profesionalId: null,
      activo: true,
    },
  ];

  const llamadas = simularApi({
    'GET /v1/sesion': { cuerpo: sesionConRol('duena') },
    'GET /v1/sedes': { cuerpo: { sedes: [sedeBase] } },
    'GET /v1/recursos': { cuerpo: { recursos: recursosBase } },
    'GET /v1/usuarios': { cuerpo: { usuarios: usuariosBase } },
    'POST /v1/usuarios': (cuerpo) => ({
      estado: 201,
      cuerpo: {
        id: '00000000-0000-4000-8000-000000000039',
        nombre: (cuerpo as { nombre: string }).nombre,
        correo: (cuerpo as { correo: string }).correo,
        rol: (cuerpo as { rol: Usuario['rol'] }).rol,
        profesionalId: (cuerpo as { profesionalId: string | null }).profesionalId,
        activo: true,
      },
    }),
    [`PATCH /v1/usuarios/${DUENA_ID}`]: { cuerpo: usuariosBase[0] },
  });

  mostrar(<PaginaEquipo />);
  await u.click(await screen.findByRole('tab', { name: 'Usuarios' }));
  await screen.findByText('Ana Dueña');

  // La persona actual no puede desactivarse ni cambiar su propio rol
  const filaPropia = screen.getByText('Ana Dueña').closest('li')!;
  expect(within(filaPropia).getByRole('button', { name: 'Desactivar' })).toBeDisabled();

  await u.click(within(filaPropia).getByRole('button', { name: 'Editar' }));
  const dialogoEditar = screen.getByRole('dialog', { name: 'Editar a Ana Dueña' });
  expect(within(dialogoEditar).getByLabelText('Rol')).toBeDisabled();
  await u.click(within(dialogoEditar).getByRole('button', { name: 'Cancelar' }));

  // Cambiar su propia clave usa autocomplete="new-password" y avisa que debe volver a entrar
  await u.click(within(filaPropia).getByRole('button', { name: 'Cambiar clave' }));
  const dialogoClave = screen.getByRole('dialog', { name: 'Cambiar clave de Ana Dueña' });
  expect(dialogoClave).toHaveTextContent('tendrás que volver a entrar');
  const campoClave = within(dialogoClave).getByLabelText('Nueva clave');
  expect(campoClave).toHaveAttribute('autocomplete', 'new-password');
  await u.type(campoClave, 'clave-nueva-1234');
  await u.click(within(dialogoClave).getByRole('button', { name: 'Guardar clave' }));

  const patchClave = llamadas.find((l) => l.metodo === 'PATCH' && l.ruta === `/v1/usuarios/${DUENA_ID}`);
  expect(patchClave?.cuerpo).toEqual({ clave: 'clave-nueva-1234' });
  expect(await screen.findByText(/Tendrás que volver a entrar/)).toBeVisible();

  // Crear usuario profesional exige profesional vinculada
  await u.click(screen.getByRole('button', { name: 'Nuevo usuario' }));
  const dialogoNuevo = screen.getByRole('dialog', { name: 'Nuevo usuario' });
  await u.type(within(dialogoNuevo).getByLabelText('Nombre'), 'Sofía');
  await u.type(within(dialogoNuevo).getByLabelText('Correo'), 'sofia@example.com');
  const claveNueva = within(dialogoNuevo).getByLabelText('Clave');
  expect(claveNueva).toHaveAttribute('autocomplete', 'new-password');
  await u.type(claveNueva, 'clave-segura-2027');
  await u.selectOptions(within(dialogoNuevo).getByLabelText('Rol'), 'profesional');
  await u.click(within(dialogoNuevo).getByRole('button', { name: 'Crear usuario' }));

  expect(within(dialogoNuevo).getByText('Elige la profesional vinculada.')).toBeVisible();

  await u.selectOptions(within(dialogoNuevo).getByLabelText('Profesional vinculada'), PROF_ID);
  await u.click(within(dialogoNuevo).getByRole('button', { name: 'Crear usuario' }));

  const postUsuario = llamadas.find((l) => l.metodo === 'POST' && l.ruta === '/v1/usuarios');
  expect(postUsuario?.cuerpo).toEqual({
    nombre: 'Sofía',
    correo: 'sofia@example.com',
    clave: 'clave-segura-2027',
    rol: 'profesional',
    profesionalId: PROF_ID,
  });
});
