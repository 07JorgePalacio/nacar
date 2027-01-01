import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { expect, it } from 'vitest';
import { mostrar, simularApi } from '../../../pruebas/ayudas.tsx';
import { PaginaEntrar } from './PaginaEntrar.tsx';

const sesion = {
  usuario: { id: '1', nombre: 'Dueña', correo: 'd@example.com', rol: 'duena', profesionalId: null, activo: true },
  empresa: { id: '1', nombre: 'Demo', slug: 'demo' },
  modoPrueba: true,
};
const pagina = (
  <Routes>
    <Route path="/" element={<PaginaEntrar />} />
    <Route path="/agenda" element={<p>Mi agenda</p>} />
  </Routes>
);
const enviar = async () => {
  const u = userEvent.setup();
  await u.type(await screen.findByLabelText('Correo'), 'd@example.com');
  await u.type(screen.getByLabelText('Clave'), 'una-clave-larga');
  await u.click(screen.getByRole('button', { name: 'Entrar' }));
};
const sinSesion = { estado: 401, cuerpo: { codigo: 'SIN_SESION', mensaje: 'Inicia sesión.' } };

it('entra y lleva a la agenda', async () => {
  const llamadas = simularApi({ 'GET /v1/sesion': sinSesion, 'POST /v1/sesion': { cuerpo: sesion } });
  mostrar(pagina);
  await enviar();
  expect(await screen.findByText('Mi agenda')).toBeVisible();
  expect(llamadas.at(-1)!.cuerpo).toEqual({ correo: 'd@example.com', clave: 'una-clave-larga' });
});
it('muestra el motivo si la API rechaza la clave', async () => {
  simularApi({
    'GET /v1/sesion': sinSesion,
    'POST /v1/sesion': {
      estado: 401,
      cuerpo: { codigo: 'CREDENCIALES_INVALIDAS', mensaje: 'Correo o clave incorrectos.' },
    },
  });
  mostrar(pagina);
  await enviar();
  expect(await screen.findByRole('alert')).toHaveTextContent('Correo o clave incorrectos.');
});
