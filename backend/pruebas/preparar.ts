import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { conectar } from '../src/infraestructura/bd/conexion.ts';
import { migrar } from '../src/infraestructura/bd/migraciones.ts';
import { sembrar } from '../src/infraestructura/bd/semilla.ts';
import { crearSeguridad } from '../src/infraestructura/externos/seguridad.ts';

const SERVIDOR = process.env.BD_PRUEBAS_URL ?? 'postgres://nacar:nacar_local@127.0.0.1:5544/postgres';
export const urlDe = (base: string) => Object.assign(new URL(SERVIDOR), { pathname: `/${base}` }).toString();
export const administrar = async (consulta: string) => {
  const c = new pg.Client({ connectionString: SERVIDOR });
  await c.connect();
  try {
    await c.query(consulta);
  } finally {
    await c.end();
  }
};

/** Crea una base plantilla migrada y sembrada. Cada archivo de prueba la clona, lo que tarda milisegundos. */
export default async () => {
  const plantilla = `nacar_p_${randomBytes(5).toString('hex')}`;
  await administrar(`create database ${plantilla}`);
  await migrar(urlDe(plantilla));
  const db = conectar(urlDe(plantilla), 1);
  const semilla = await sembrar(db, crearSeguridad(1024));
  await db.destroy();
  process.env.NACAR_PLANTILLA = plantilla;
  process.env.NACAR_SEMILLA = JSON.stringify(semilla);
  return () => administrar(`drop database if exists ${plantilla} with (force)`);
};
