import { Kysely, PostgresDialect, type Transaction } from 'kysely';
import pg from 'pg';
import type { BaseDatos } from './esquema.ts';

export type Db = Kysely<BaseDatos> | Transaction<BaseDatos>;
export const conectar = (url: string, max = 10): Kysely<BaseDatos> =>
  new Kysely<BaseDatos>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url, max }) }) });
