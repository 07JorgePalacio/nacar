import { leerConfiguracion } from '../configuracion.ts';
import { conectar } from '../infraestructura/bd/conexion.ts';
import { CLAVE_DEMO, sembrar } from '../infraestructura/bd/semilla.ts';
import { crearSeguridad } from '../infraestructura/externos/seguridad.ts';

const config = leerConfiguracion();
if (config.produccion) throw new Error('Los datos de ejemplo no se cargan en producción.');
const db = conectar(config.bdUrl, 2);
try {
  const existe = await db.selectFrom('empresas').select('id').where('slug', '=', 'estudio-demo').executeTakeFirst();
  if (existe) console.log('El negocio de ejemplo ya existe; no se cambió nada.');
  else {
    await sembrar(db, crearSeguridad());
    console.log(
      `Listo. Entra con duena@example.com, recepcion@example.com o profesional@example.com y la clave ${CLAVE_DEMO}`,
    );
  }
} finally {
  await db.destroy();
}
