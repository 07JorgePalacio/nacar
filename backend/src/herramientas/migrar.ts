import { leerConfiguracion } from '../configuracion.ts';
import { migrar } from '../infraestructura/bd/migraciones.ts';

const aplicadas = await migrar(leerConfiguracion().bdUrl);
console.log(aplicadas.length > 0 ? `Migraciones aplicadas: ${aplicadas.join(', ')}` : 'La base ya está al día.');
