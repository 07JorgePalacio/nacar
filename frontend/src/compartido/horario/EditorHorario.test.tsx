import type { HorarioSemanal } from '@nacar/contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { mostrar } from '../../../pruebas/ayudas.tsx';
import { EditorHorario } from './EditorHorario.tsx';

it('valida hora final posterior a la inicial y cruces antes de guardar', async () => {
  const alGuardar = vi.fn();
  const u = userEvent.setup();
  mostrar(<EditorHorario turnosIniciales={[{ diaSemana: 1, desde: '09:00', hasta: '18:00' }]} alGuardar={alGuardar} />);

  const hasta = screen.getByLabelText('Hasta, Lunes, turno 1');
  await u.clear(hasta);
  await u.type(hasta, '08:00');
  await u.click(screen.getByRole('button', { name: 'Guardar horario' }));

  expect(screen.getByText('La hora final debe ser posterior a la inicial.')).toBeVisible();
  expect(alGuardar).not.toHaveBeenCalled();

  await u.clear(hasta);
  await u.type(hasta, '14:00');
  const lunes = screen.getByRole('group', { name: 'Lunes' });
  await u.click(within(lunes).getByRole('button', { name: 'Agregar turno' }));

  const desde2 = screen.getByLabelText('Desde, Lunes, turno 2');
  const hasta2 = screen.getByLabelText('Hasta, Lunes, turno 2');
  await u.clear(desde2);
  await u.type(desde2, '13:00');
  await u.clear(hasta2);
  await u.type(hasta2, '18:00');
  await u.click(screen.getByRole('button', { name: 'Guardar horario' }));

  expect(screen.getByText('Hay turnos que se cruzan en el mismo día.')).toBeVisible();
  expect(alGuardar).not.toHaveBeenCalled();
});

it('copia turnos a otros días y envía la semana completa', async () => {
  const alGuardar = vi.fn<(h: HorarioSemanal) => void>();
  const u = userEvent.setup();
  mostrar(
    <EditorHorario
      turnosIniciales={[
        { diaSemana: 1, desde: '09:00', hasta: '12:00' },
        { diaSemana: 1, desde: '14:00', hasta: '18:00' },
      ]}
      alGuardar={alGuardar}
    />,
  );

  await u.click(screen.getByRole('button', { name: 'Copiar horario de Lunes a otros días' }));
  const dialogo = screen.getByRole('dialog', { name: 'Copiar horario de Lunes' });
  await u.click(within(dialogo).getByLabelText('Martes'));
  await u.click(within(dialogo).getByLabelText('Miércoles'));
  await u.click(within(dialogo).getByRole('button', { name: 'Aplicar copia' }));

  await u.click(screen.getByRole('button', { name: 'Guardar horario' }));

  expect(alGuardar).toHaveBeenCalledWith({
    turnos: [
      { diaSemana: 1, desde: '09:00', hasta: '12:00' },
      { diaSemana: 1, desde: '14:00', hasta: '18:00' },
      { diaSemana: 2, desde: '09:00', hasta: '12:00' },
      { diaSemana: 2, desde: '14:00', hasta: '18:00' },
      { diaSemana: 3, desde: '09:00', hasta: '12:00' },
      { diaSemana: 3, desde: '14:00', hasta: '18:00' },
    ],
  });
});
