import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';

const CARPETA = new URL('../../../migraciones/', import.meta.url);

/** Aplica en orden los `.sql` que falten, cada uno en su transacción. */
export const migrar = async (url: string): Promise<string[]> => {
  const cliente = new pg.Client({ connectionString: url });
  await cliente.connect();
  try {
    await cliente.query('select pg_advisory_lock(727001)');
    await cliente.query(
      'create table if not exists migraciones (nombre text primary key, aplicada_en timestamptz not null default now())',
    );
    const hechas = new Set(
      (await cliente.query<{ nombre: string }>('select nombre from migraciones')).rows.map((r) => r.nombre),
    );
    const pendientes = (await readdir(CARPETA)).filter((n) => n.endsWith('.sql') && !hechas.has(n)).sort();
    for (const nombre of pendientes) {
      try {
        await cliente.query('begin');
        await cliente.query(await readFile(new URL(nombre, CARPETA), 'utf8'));
        await cliente.query('insert into migraciones (nombre) values ($1)', [nombre]);
        await cliente.query('commit');
      } catch (error) {
        await cliente.query('rollback');
        throw error;
      }
    }
    return pendientes;
  } finally {
    await cliente.end();
  }
};
