import { crearApp } from './api/app.ts';
import { leerConfiguracion } from './configuracion.ts';
import { crearCasos } from './contenedor.ts';
import { crearBd } from './infraestructura/bd/bd.ts';
import { conectar } from './infraestructura/bd/conexion.ts';
import { crearBusLocal, crearNotificadorFalso, pasarelaManual, relojReal } from './infraestructura/externos/locales.ts';
import { crearSeguridad } from './infraestructura/externos/seguridad.ts';

const config = leerConfiguracion();
const db = conectar(config.bdUrl);
const eventos = crearBusLocal();
const casos = crearCasos({
  bd: crearBd(db),
  reloj: relojReal,
  eventos,
  notificador: crearNotificadorFalso(),
  pasarela: pasarelaManual,
  seguridad: crearSeguridad(),
  ajustes: { modoPrueba: config.modoPrueba, duracionSesionMin: 12 * 60 },
});
const app = await crearApp({
  casos,
  eventos,
  cookieSegura: config.produccion,
  registro: true,
  limitarPeticiones: true,
  confiarEnProxy: config.proxyDeConfianza,
});

/** Con más de una instancia sigue siendo seguro: cada tarea bloquea las filas que toma. */
const tareas = setInterval(async () => {
  try {
    await casos.citas.limpiarVencidas();
    await casos.avisos.enviarPendientes();
  } catch (error) {
    app.log.error(error, 'Falló una tarea periódica');
  }
}, 30_000);

const cerrar = async () => {
  clearInterval(tareas);
  await app.close();
  await db.destroy();
};
process.once('SIGINT', cerrar);
process.once('SIGTERM', cerrar);
await app.listen({ port: config.puerto, host: config.host });
