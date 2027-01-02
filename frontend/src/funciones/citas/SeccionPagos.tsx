import type { Cita, MedioPago } from '@nacar/contratos';
import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { errorDeCampo } from '../../compartido/api.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo, Seleccion } from '../../compartido/componentes/Campo.tsx';
import { ConDatos, Fallo } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { textoInstante } from '../../compartido/fechas.ts';
import { cop } from '../../compartido/textos.ts';
import { usePuede } from '../sesion/index.ts';
import { useAnularPago, usePagosCita, useRegistrarPago } from './hooks.ts';

type Medio = z.infer<typeof MedioPago>;

const MEDIOS: Record<Medio, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  otro: 'Otro',
};

type Props = {
  cita: Cita;
  zona: string;
};

/** Lista los pagos de una cita y permite registrar o anular según permisos. */
export const SeccionPagos = ({ cita, zona }: Props) => {
  const notificar = useNotas();
  const puedeRegistrar = usePuede('registrar_pagos');
  const puedeAnular = usePuede('anular_pagos');

  const consultaPagos = usePagosCita(cita.id);
  const mutRegistrar = useRegistrarPago(cita.id);
  const mutAnular = useAnularPago();

  const saldo = Math.max(0, cita.precioTotalCop - cita.pagadoCop);
  const [registrando, setRegistrando] = useState(false);
  const [monto, setMonto] = useState('');
  const [medio, setMedio] = useState<Medio>('efectivo');
  const [nota, setNota] = useState('');

  const [anulandoId, setAnulandoId] = useState<string | null>(null);
  const [motivoAnulacion, setMotivoAnulacion] = useState('');

  const abrirRegistro = () => {
    setMonto(saldo > 0 ? String(saldo) : '');
    setMedio('efectivo');
    setNota('');
    mutRegistrar.reset();
    setRegistrando(true);
  };

  const enviarPago = (e: FormEvent) => {
    e.preventDefault();
    const montoCop = Math.round(Number(monto));
    if (!Number.isFinite(montoCop) || montoCop < 1) return;
    mutRegistrar.mutate(
      { montoCop, medio, nota },
      {
        onSuccess: () => {
          notificar('Pago registrado');
          setRegistrando(false);
        },
      },
    );
  };

  const enviarAnulacion = (e: FormEvent, pagoId: string) => {
    e.preventDefault();
    if (!motivoAnulacion.trim()) return;
    mutAnular.mutate(
      { pagoId, datos: { motivo: motivoAnulacion.trim() } },
      {
        onSuccess: () => {
          notificar('Pago anulado');
          setAnulandoId(null);
          setMotivoAnulacion('');
        },
      },
    );
  };

  return (
    <section aria-label="Pagos" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold">Pagos</h3>
        {puedeRegistrar && !registrando && (
          <Boton tipo="secundario" onClick={abrirRegistro}>
            <Plus aria-hidden size={18} />
            Registrar pago
          </Boton>
        )}
      </div>

      {registrando && (
        <form onSubmit={enviarPago} className="border-linea bg-fondo rounded-pieza grid gap-3 border p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Campo
              etiqueta="Monto (COP)"
              type="number"
              min={1}
              step={1}
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              error={errorDeCampo(mutRegistrar.error, 'montoCop')}
            />
            <Seleccion
              etiqueta="Medio de pago"
              value={medio}
              onChange={(e) => setMedio(e.target.value as Medio)}
              error={errorDeCampo(mutRegistrar.error, 'medio')}
            >
              {(Object.entries(MEDIOS) as [Medio, string][]).map(([valor, etiqueta]) => (
                <option key={valor} value={valor}>
                  {etiqueta}
                </option>
              ))}
            </Seleccion>
          </div>
          <Campo
            etiqueta="Nota del pago"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            error={errorDeCampo(mutRegistrar.error, 'nota')}
          />
          {mutRegistrar.error && <Fallo error={mutRegistrar.error} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Boton tipo="secundario" onClick={() => setRegistrando(false)}>
              Cancelar
            </Boton>
            <Boton type="submit" ocupado={mutRegistrar.isPending} disabled={Number(monto) < 1}>
              Guardar pago
            </Boton>
          </div>
        </form>
      )}

      <ConDatos consulta={consultaPagos}>
        {(pagos) =>
          pagos.length === 0 ? (
            <p className="text-tenue text-sm">Aún no hay pagos registrados.</p>
          ) : (
            <ul className="grid gap-2">
              {pagos.map((p) => (
                <li key={p.id} className="border-linea rounded-pieza grid gap-2 border p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="grid gap-0.5">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className={p.anulado ? 'text-tenue font-semibold line-through' : 'font-semibold'}>
                          {cop(p.montoCop)} · {MEDIOS[p.medio]}
                        </span>
                        {p.anulado && (
                          <span className="bg-coral-claro text-coral rounded px-2 py-0.5 text-xs font-semibold">
                            Anulado
                          </span>
                        )}
                      </p>
                      <p className="text-tenue text-xs">{textoInstante(p.creadoEn, zona)}</p>
                      {p.nota && <p className={p.anulado ? 'text-tenue line-through' : ''}>{p.nota}</p>}
                      {p.anulado && p.motivoAnulacion && (
                        <p className="text-tenue text-xs">Motivo: {p.motivoAnulacion}</p>
                      )}
                    </div>
                    {!p.anulado && puedeAnular && anulandoId !== p.id && (
                      <Boton
                        tipo="discreto"
                        onClick={() => {
                          setAnulandoId(p.id);
                          setMotivoAnulacion('');
                          mutAnular.reset();
                        }}
                      >
                        Anular
                      </Boton>
                    )}
                  </div>

                  {anulandoId === p.id && (
                    <form onSubmit={(e) => enviarAnulacion(e, p.id)} className="grid gap-2 pt-1">
                      <Campo
                        etiqueta="Motivo de anulación"
                        value={motivoAnulacion}
                        onChange={(e) => setMotivoAnulacion(e.target.value)}
                        error={errorDeCampo(mutAnular.error, 'motivo')}
                      />
                      {mutAnular.error && <Fallo error={mutAnular.error} />}
                      <div className="flex flex-wrap justify-end gap-2">
                        <Boton tipo="secundario" onClick={() => setAnulandoId(null)}>
                          Volver
                        </Boton>
                        <Boton
                          type="submit"
                          tipo="peligro"
                          ocupado={mutAnular.isPending}
                          disabled={!motivoAnulacion.trim()}
                        >
                          Confirmar anulación
                        </Boton>
                      </div>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </ConDatos>
    </section>
  );
};
