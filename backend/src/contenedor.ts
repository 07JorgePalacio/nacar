import { crearCasosSesion } from './aplicacion/sesion.ts';
import { crearCasosSedes } from './aplicacion/sedes.ts';
import { crearCasosRecursos } from './aplicacion/recursos.ts';
import { crearCasosServicios } from './aplicacion/servicios.ts';
import { crearCasosClientes } from './aplicacion/clientes.ts';
import { crearCasosUsuarios } from './aplicacion/usuarios.ts';
import { crearCasosDisponibilidad } from './aplicacion/disponibilidad.ts';
import { crearCasosCitas } from './aplicacion/citas.ts';
import { crearCasosPagos } from './aplicacion/pagos.ts';
import { crearCasosSeries } from './aplicacion/series.ts';
import { crearCasosBloqueos } from './aplicacion/bloqueos.ts';
import { crearCasosPublico } from './aplicacion/publico.ts';
import { crearCasosAvisos } from './aplicacion/avisos.ts';
import type { Deps } from './aplicacion/puertos/index.ts';

/** Único lugar donde se arman los casos de uso. Las implementaciones externas llegan en `deps`. */
export const crearCasos = (deps: Deps) => ({
  sesion: crearCasosSesion(deps),
  sedes: crearCasosSedes(deps),
  recursos: crearCasosRecursos(deps),
  servicios: crearCasosServicios(deps),
  clientes: crearCasosClientes(deps),
  usuarios: crearCasosUsuarios(deps),
  disponibilidad: crearCasosDisponibilidad(deps),
  citas: crearCasosCitas(deps),
  pagos: crearCasosPagos(deps),
  series: crearCasosSeries(deps),
  bloqueos: crearCasosBloqueos(deps),
  publico: crearCasosPublico(deps),
  avisos: crearCasosAvisos(deps),
});
export type Casos = ReturnType<typeof crearCasos>;
