import type { ReservaPublica } from '@nacar/contratos';
import { CalendarDays, CheckCircle2, MapPin } from 'lucide-react';
import type { RefObject } from 'react';
import { Link } from 'react-router';
import { textoInstante } from '../../compartido/fechas.ts';
import { cop, ESTADOS } from '../../compartido/textos.ts';

type Props = {
  reserva: ReservaPublica;
  tituloRef: RefObject<HTMLHeadingElement | null>;
};

export const PasoConfirmacion = ({ reserva, tituloRef }: Props) => (
  <section className="border-linea bg-papel rounded-pieza grid gap-5 border p-5">
    <div className="flex items-start gap-3">
      <CheckCircle2 aria-hidden size={28} className="text-bien mt-0.5 shrink-0" />
      <div className="grid gap-1">
        <h2 ref={tituloRef} tabIndex={-1} className="text-2xl font-bold outline-none">
          {reserva.estado === 'pendiente_anticipo' ? 'Falta pagar el anticipo' : 'Tu reserva quedó lista'}
        </h2>
        <p className="text-bien bg-bien-claro inline-flex w-fit items-center rounded-full px-3 py-0.5 text-sm font-semibold">
          {ESTADOS[reserva.estado]}
        </p>
      </div>
    </div>

    <dl className="grid gap-3 text-sm">
      <div className="relative pl-7">
        <dt className="text-tenue font-medium">
          <CalendarDays aria-hidden size={18} className="text-mar absolute top-0.5 left-0" />
          Fecha y hora
        </dt>
        <dd className="text-base font-semibold">{textoInstante(reserva.desde, reserva.zonaHoraria)}</dd>
      </div>

      <div className="relative pl-7">
        <dt className="text-tenue font-medium">
          <MapPin aria-hidden size={18} className="text-mar absolute top-0.5 left-0" />
          Lugar
        </dt>
        <dd className="font-semibold">
          {reserva.negocio} · {reserva.sede}
        </dd>
        <dd className="text-tenue">{reserva.direccion}</dd>
      </div>

      <div className="border-linea grid gap-1.5 border-t pt-3">
        <dt className="text-tenue font-medium">Servicios</dt>
        <dd>
          <ul className="grid gap-1">
            {reserva.servicios.map((s) => (
              <li key={`${s.servicioId}-${s.profesionalId}`} className="flex justify-between gap-2">
                <span className="font-medium">{s.nombre}</span>
                <span className="text-tenue">{s.profesional}</span>
              </li>
            ))}
          </ul>
        </dd>
      </div>

      <div className="border-linea flex justify-between gap-2 border-t pt-3 text-base font-bold">
        <dt>Total</dt>
        <dd>{cop(reserva.precioTotalCop)}</dd>
      </div>
    </dl>
    {reserva.anticipoCop > 0 && (
      <div className="bg-ambar-claro text-ambar rounded-pieza grid gap-1 p-3 text-sm">
        <p className="font-semibold">Anticipo: {cop(reserva.anticipoCop)}</p>
        {reserva.anticipoVenceEn && (
          <p className="text-sm">Págalo antes del {textoInstante(reserva.anticipoVenceEn, reserva.zonaHoraria)}.</p>
        )}
      </div>
    )}

    <div className="pt-1">
      <Link
        to={`/gestion?negocio=${encodeURIComponent(reserva.slug)}`}
        className="bg-mar hover:bg-mar/90 rounded-pieza inline-flex min-h-11 w-full items-center justify-center px-4 font-semibold text-white transition-colors"
      >
        Ver o cambiar mi reserva
      </Link>
    </div>
  </section>
);
