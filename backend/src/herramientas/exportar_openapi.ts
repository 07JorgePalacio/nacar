import { crearApp } from '../api/app.ts';
import type { Casos } from '../contenedor.ts';
import { crearBusLocal } from '../infraestructura/externos/locales.ts';

// Los casos no se llaman al describir las rutas: basta un objeto que acepte cualquier tema.
const casos = new Proxy({}, { get: () => ({}) }) as Casos;
const app = await crearApp({
  casos,
  eventos: crearBusLocal(),
  cookieSegura: false,
  registro: false,
  limitarPeticiones: false,
  confiarEnProxy: false,
});
console.log(JSON.stringify(app.swagger(), null, 2));
await app.close();
