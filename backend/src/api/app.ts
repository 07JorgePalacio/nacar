import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyRequest } from 'fastify';
import { jsonSchemaTransform, serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { BusEventos } from '../aplicacion/puertos/index.ts';
import type { Casos } from '../contenedor.ts';
import { registrarErrores } from './errores.ts';
import { rechazarTextoInvalido } from './texto.ts';
import { rutasEventos } from './eventos.ts';
import { protegerRutas, rutasSesion } from './sesion.ts';
import { rutasSedes } from './sedes.ts';
import { rutasRecursos } from './recursos.ts';
import { rutasServicios } from './servicios.ts';
import { rutasClientes } from './clientes.ts';
import { rutasUsuarios } from './usuarios.ts';
import { rutasDisponibilidad } from './disponibilidad.ts';
import { rutasCitas } from './citas.ts';
import { rutasPagos } from './pagos.ts';
import { rutasSeries } from './series.ts';
import { rutasBloqueos } from './bloqueos.ts';
import { rutasPublico } from './publico.ts';

export type OpcionesApp = {
  casos: Casos;
  eventos: BusEventos;
  cookieSegura: boolean;
  registro: boolean;
  limitarPeticiones: boolean;
  confiarEnProxy: string | false;
};

export const crearApp = async (o: OpcionesApp) => {
  const app = Fastify({
    bodyLimit: 256 * 1024,
    trustProxy: o.confiarEnProxy,
    logger: o.registro
      ? {
          // ! La ruta puede llevar datos de búsqueda; se registra sin la consulta y sin cuerpo ni cookies.
          serializers: { req: (r: FastifyRequest) => ({ method: r.method, url: r.url?.split('?')[0] }) },
        }
      : false,
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registrarErrores(app);
  await app.register(helmet);
  await app.register(cookie);
  if (o.limitarPeticiones) await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });
  await app.register(swagger, {
    openapi: {
      info: { title: 'API de Nácar', version: '1.0.0', description: 'Instantes en UTC. Errores con `codigo` estable.' },
    },
    transform: jsonSchemaTransform,
  });
  protegerRutas(app, o.casos);
  rechazarTextoInvalido(app);
  await app.register(swaggerUi, { routePrefix: '/documentacion' });
  app.get(
    '/salud',
    { config: { publica: true }, schema: { response: { 200: z.object({ ok: z.literal(true) }) } } },
    async () => ({ ok: true as const }),
  );
  await app.register(
    async (v1) => {
      await v1.register(rutasSesion(o.casos, o.cookieSegura));
      await v1.register(rutasEventos(o.eventos));
      await v1.register(rutasSedes(o.casos));
      await v1.register(rutasRecursos(o.casos));
      await v1.register(rutasServicios(o.casos));
      await v1.register(rutasClientes(o.casos));
      await v1.register(rutasUsuarios(o.casos));
      await v1.register(rutasDisponibilidad(o.casos));
      await v1.register(rutasCitas(o.casos));
      await v1.register(rutasPagos(o.casos));
      await v1.register(rutasSeries(o.casos));
      await v1.register(rutasBloqueos(o.casos));
      await v1.register(rutasPublico(o.casos, o.cookieSegura));
    },
    { prefix: '/v1' },
  );
  await app.ready();
  return app;
};
export type App = Awaited<ReturnType<typeof crearApp>>;
