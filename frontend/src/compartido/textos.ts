import type { EstadoCita, Nicho, Rol } from '@nacar/contratos';

const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
export const cop = (valor: number): string => pesos.format(valor);

export const NICHOS: Record<Nicho, { nombre: string; color: string; fondo: string }> = {
  cejas: { nombre: 'Cejas', color: '#7a4b00', fondo: '#faedd2' },
  pestanas: { nombre: 'Pestañas', color: '#4a3a8c', fondo: '#e9e6f7' },
  unas: { nombre: 'Uñas', color: '#9a2a55', fondo: '#f9e3ec' },
  labios: { nombre: 'Labios', color: '#a8402f', fondo: '#f8e6e1' },
  otro: { nombre: 'Otros', color: '#2f5d73', fondo: '#e0edf3' },
};
export const nichoDe = (nicho: string) => NICHOS[nicho as Nicho] ?? NICHOS.otro;

export const ESTADOS: Record<EstadoCita, string> = {
  pendiente_anticipo: 'Falta anticipo',
  reservada: 'Reservada',
  confirmada: 'Confirmada',
  llego: 'Ya llegó',
  en_servicio: 'En servicio',
  finalizada: 'Finalizada',
  cancelada: 'Cancelada',
  no_asistio: 'No asistió',
  anticipo_vencido: 'Anticipo vencido',
};
export const ROLES: Record<Rol, string> = { duena: 'Dueña', recepcion: 'Recepción', profesional: 'Profesional' };
export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const nombreCompleto = (p: { nombre: string; apellido: string }): string => `${p.nombre} ${p.apellido}`.trim();
