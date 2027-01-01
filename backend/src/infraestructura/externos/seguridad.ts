import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { Seguridad } from '../../aplicacion/puertos/index.ts';

const LARGO = 32;
// Parámetros recomendados por OWASP para scrypt: N=2^17, r=8, p=1.
const COSTO = 2 ** 17;
const derivar = (clave: string, sal: Buffer, costo: number) =>
  new Promise<Buffer>((ok, falla) =>
    scrypt(clave, sal, LARGO, { N: costo, r: 8, p: 1, maxmem: 256 * costo * 8 }, (e, k) => (e ? falla(e) : ok(k))),
  );
const sha256 = (texto: string) => createHash('sha256').update(texto).digest('base64url');

/** JSON con las llaves ordenadas: dos cuerpos iguales dan la misma huella. */
const canonico = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(canonico).join()}]`;
  if (v !== null && typeof v === 'object')
    return `{${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, x]) => `${JSON.stringify(k)}:${canonico(x)}`)
      .join()}}`;
  return JSON.stringify(v) ?? 'null';
};

export const crearSeguridad = (costo = COSTO): Seguridad => ({
  async cifrarClave(clave) {
    const sal = randomBytes(16);
    return `scrypt$${costo}$${sal.toString('base64url')}$${(await derivar(clave, sal, costo)).toString('base64url')}`;
  },
  async verificarClave(clave, hash) {
    const [, n, sal, esperado] = hash.split('$');
    if (!n || !sal || !esperado) return false;
    const obtenido = await derivar(clave, Buffer.from(sal, 'base64url'), Number(n));
    return timingSafeEqual(obtenido, Buffer.from(esperado, 'base64url'));
  },
  crearToken() {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: sha256(token) };
  },
  hashToken: sha256,
  huella: (valor) => sha256(canonico(valor)),
});
