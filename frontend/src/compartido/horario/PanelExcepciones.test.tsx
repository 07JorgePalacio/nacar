import type { Excepcion } from '@nacar/contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { PanelExcepciones } from './PanelExcepciones.tsx';

const SEDE_ID = '00000000-0000-4000-8000-000000000001';
const PROF_ID = '00000000-0000-4000-8000-000000000002';

const excepcionesBase: Excepcion[] = [
  {
    id: '00000000-0000-4000-8000-000000000010',
    sedeId: SEDE_ID,
    recursoId: null,
    fecha: '2027-01-01',
    tramos: [],
    motivo: 'Año nuevo',
  },
  {
    id: '00000000-0000-4000-8000-000000000011',
    sedeId: SEDE_ID,
    recursoId: PROF_ID,
    fecha: '2027-02-10',
    tramos: [],
    motivo: 'Cita médica',
  },
];

it('lista excepciones de la sede, agrega jornada distinta, borra con confirmación y carga festivos', async () => {
  const u = userEvent.setup();
  let lista = [...excepcionesBase];

  const llamadas = simularApi({
    [`GET /v1/sedes/${SEDE_ID}/excepciones`]: () => ({ cuerpo: { excepciones: lista } }),
    [`POST /v1/sedes/${SEDE_ID}/excepciones`]: (cuerpo) => {
      const nueva: Excepcion = {
        id: '00000000-0000-4000-8000-000000000012',
        sedeId: SEDE_ID,
        ...(cuerpo as Omit<Excepcion, 'id' | 'sedeId'>),
      };
      lista = [...lista, nueva];
      return { estado: 201, cuerpo: nueva };
    },
    [`DELETE /v1/sedes/${SEDE_ID}/excepciones/00000000-0000-4000-8000-000000000010`]: () => {
      lista = lista.filter((e) => e.id !== '00000000-0000-4000-8000-000000000010');
      return { cuerpo: { ok: true } };
    },
    [`POST /v1/sedes/${SEDE_ID}/festivos`]: () => ({
      estado: 201,
      cuerpo: {
        excepciones: [
          {
            id: '00000000-0000-4000-8000-000000000013',
            sedeId: SEDE_ID,
            recursoId: null,
            fecha: '2027-07-20',
            tramos: [],
            motivo: 'Independencia',
          },
        ],
      },
    }),
  });

  mostrar(<PanelExcepciones sedeId={SEDE_ID} zonaHoraria="America/Bogota" recursoId={null} mostrarFestivos={true} />);

  expect(await screen.findByText('Año nuevo')).toBeVisible();
  expect(screen.queryByText('Cita médica')).not.toBeInTheDocument();

  await u.click(screen.getByRole('button', { name: 'Agregar fecha especial' }));
  const dialogo = screen.getByRole('dialog', { name: 'Agregar fecha especial' });
  const fechaInput = within(dialogo).getByLabelText('Fecha');
  await u.clear(fechaInput);
  await u.type(fechaInput, '2027-03-15');
  await u.click(within(dialogo).getByLabelText('Jornada distinta'));
  await u.type(within(dialogo).getByLabelText('Motivo'), 'Inventario');
  await u.click(within(dialogo).getByRole('button', { name: 'Guardar fecha' }));

  const postExc = llamadas.find((l) => l.metodo === 'POST' && l.ruta.endsWith('/excepciones'));
  expect(postExc?.cuerpo).toEqual({
    fecha: '2027-03-15',
    recursoId: null,
    tramos: [{ desde: '09:00', hasta: '14:00' }],
    motivo: 'Inventario',
  });
  expect(await screen.findByText('Inventario')).toBeVisible();

  await u.click(screen.getAllByRole('button', { name: /Eliminar fecha especial/ })[0]!);
  const dialogoBorrar = screen.getByRole('dialog', { name: 'Eliminar fecha especial' });
  await u.click(within(dialogoBorrar).getByRole('button', { name: 'Sí, eliminar' }));
  expect(llamadas.some((l) => l.metodo === 'DELETE')).toBe(true);

  await u.click(screen.getByRole('button', { name: 'Cargar festivos de Colombia' }));
  const postFestivos = llamadas.find((l) => l.metodo === 'POST' && l.ruta.endsWith('/festivos'));
  expect(postFestivos?.cuerpo).toEqual({ anio: 2027 });
});
