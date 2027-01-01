import pg from 'pg';
import { conectar } from '../backend/src/infraestructura/bd/conexion.ts';
import { migrar } from '../backend/src/infraestructura/bd/migraciones.ts';
import { sembrar } from '../backend/src/infraestructura/bd/semilla.ts';
import { crearSeguridad } from '../backend/src/infraestructura/externos/seguridad.ts';

/** Deja la base de las pruebas E2E recién creada y con los datos de ejemplo. */
const url = new URL(process.env.BD_URL!);
const base = url.pathname.slice(1);
// ! Borra la base. Solo acepta un nombre de pruebas para no tocar nunca la de desarrollo.
if (!/^nacar_e2e\w*$/.test(base)) throw new Error(`"${base}" no es una base de pruebas E2E.`);
const cliente = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: '/postgres' }).toString() });
await cliente.connect();
await cliente.query(`drop database if exists ${base} with (force)`);
await cliente.query(`create database ${base}`);
await cliente.end();
await migrar(url.toString());
const db = conectar(url.toString(), 1);
await sembrar(db, crearSeguridad());
await db.destroy();
