import { z } from 'zod';

const Entorno = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PUERTO: z.coerce.number().int().default(3100),
  HOST: z.string().default('127.0.0.1'),
  BD_URL: z.string().default('postgres://nacar:nacar_local@127.0.0.1:5544/nacar'),
  MODO_PRUEBA: z.enum(['true', 'false']).default('true'),
  PROXY_DE_CONFIANZA: z.string().default(''),
});

export const leerConfiguracion = (env: NodeJS.ProcessEnv = process.env) => {
  const e = Entorno.parse(env);
  const produccion = e.NODE_ENV === 'production';
  if (produccion && !env.BD_URL) throw new Error('Falta BD_URL en producción.');
  // ! Solo existe el notificador falso. Salir de modo prueba sin uno real haría creer que los avisos llegan.
  if (e.MODO_PRUEBA === 'false') throw new Error('MODO_PRUEBA=false necesita un notificador real, que aún no existe.');
  return {
    produccion,
    puerto: e.PUERTO,
    host: e.HOST,
    bdUrl: e.BD_URL,
    modoPrueba: true,
    proxyDeConfianza: e.PROXY_DE_CONFIANZA === '' ? (false as const) : e.PROXY_DE_CONFIANZA,
  };
};
