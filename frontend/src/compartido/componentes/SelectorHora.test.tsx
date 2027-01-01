import type { Hueco } from '@nacar/contratos';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { SelectorHora } from './SelectorHora.tsx';

const hueco = (fecha: string, hora: string): Hueco => ({
  fecha,
  hora,
  desde: `${fecha}T${hora}:00.000Z`,
  hasta: `${fecha}T${hora}:30.000Z`,
  servicios: [],
});
const dias = [
  { fecha: '2027-01-04', disponible: false, huecos: [] },
  { fecha: '2027-01-05', disponible: true, huecos: [hueco('2027-01-05', '09:00'), hueco('2027-01-05', '14:30')] },
  { fecha: '2027-01-06', disponible: true, huecos: [hueco('2027-01-06', '10:15')] },
];

test('abre el primer día con horas y deja elegir otro', async () => {
  const alElegir = vi.fn();
  render(<SelectorHora dias={dias} elegido={null} alElegir={alElegir} />);
  expect(screen.getByRole('radio', { name: /lunes.*sin horas libres/i })).toBeDisabled();
  expect(screen.getByRole('radio', { name: /martes/i })).toBeChecked();
  expect(screen.getByRole('group', { name: 'Tarde' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('radio', { name: /miércoles/i }));
  await userEvent.click(screen.getByRole('radio', { name: /10:15/ }));
  expect(alElegir).toHaveBeenCalledWith(dias[2]!.huecos[0]);
});

test('sin horas libres lo dice', () => {
  render(<SelectorHora dias={[dias[0]!]} elegido={null} alElegir={vi.fn()} />);
  expect(screen.getByRole('status')).toHaveTextContent('No hay horas libres');
});
