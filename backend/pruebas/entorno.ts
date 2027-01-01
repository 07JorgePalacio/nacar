import { randomBytes } from 'node:crypto';
import type { InjectOptions } from 'fastify';
import { expect } from 'vitest';
import { crearApp } from '../src/api/app.ts';
import type { Deps } from '../src/aplicacion/puertos/index.ts';
import { crearCasos } from '../src/contenedor.ts';
import { crearBd } from '../src/infraestructura/bd/bd.ts';
import { conectar } from '../src/infraestructura/bd/conexion.ts';
import { CLAVE_DEMO, type Semilla } from '../src/infraestructura/bd/semilla.ts';
import { crearBusLocal, crearNotificadorFalso, pasarelaManual } from '../src/infraestructura/externos/locales.ts';
import { crearSeguridad } from '../src/infraestructura/externos/seguridad.ts';
import { administrar, urlDe } from './preparar.ts';

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Rol = 'duena' | 'recepcion' | 'profesional';

/**
 * API real contra una base propia, con reloj controlable.
 * Ahora: lunes 4 de enero de 2027, 08:00 en Bogotá.
 */
export const crearEntorno = async () => {
  const base = `nacar_t_${randomBytes(6).toString('hex')}`;
  await administrar(`create database ${base} template ${process.env.NACAR_PLANTILLA}`);
  const db = conectar(urlDe(base), 8);
  const semilla = JSON.parse(process.env.NACAR_SEMILLA!) as Semilla;
  let ahora = new Date('2027-01-04T13:00:00Z');
  const notificador = crearNotificadorFalso();
  const eventos = crearBusLocal();
  const deps: Deps = {
    bd: crearBd(db),
    reloj: { ahora: () => new Date(ahora) },
    eventos,
    notificador,
    pasarela: pasarelaManual,
    seguridad: crearSeguridad(1024),
    ajustes: { modoPrueba: true, duracionSesionMin: 720 },
  };
  const casos = crearCasos(deps);
  const app = await crearApp({
    casos,
    eventos,
    cookieSegura: false,
    registro: false,
    limitarPeticiones: false,
    confiarEnProxy: false,
  });

  /** Petición cruda. Falla la prueba si la API responde 500: nunca es una respuesta válida. */
  const pedir = async (method: Metodo, url: string, cuerpo?: unknown, cabeceras: Record<string, string> = {}) => {
    const opciones: InjectOptions = { method, url, headers: cabeceras };
    if (cuerpo !== undefined) opciones.payload = cuerpo as Record<string, unknown>;
    const r = await app.inject(opciones);
    expect(r.statusCode, `${method} ${url}: ${r.body}`).toBeLessThan(500);
    return {
      estado: r.statusCode,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      cuerpo: (r.headers['content-type']?.toString().includes('json') ? r.json() : r.body) as any,
      cookies: r.cookies,
    };
  };
  const cookies = new Map<Rol, string>();
  /** Cliente con la sesión de un rol: `await e.como('duena')('GET', '/v1/sedes')`. */
  const como =
    (rol: Rol) =>
    async (method: Metodo, url: string, cuerpo?: unknown, cabeceras: Record<string, string> = {}) => {
      if (!cookies.has(rol)) {
        const r = await pedir('POST', '/v1/sesion', { correo: `${rol}@example.com`, clave: CLAVE_DEMO });
        cookies.set(rol, `nacar_sesion=${r.cookies[0]!.value}`);
      }
      return pedir(method, url, cuerpo, { cookie: cookies.get(rol)!, ...cabeceras });
    };
  return {
    app,
    casos,
    db,
    deps,
    notificador,
    semilla,
    pedir,
    como,
    ponerHora: (iso: string) => {
      ahora = new Date(iso);
    },
    cerrar: async () => {
      await app.close();
      await db.destroy();
      await administrar(`drop database if exists ${base} with (force)`);
    },
  };
};
export type Entorno = Awaited<ReturnType<typeof crearEntorno>>;
