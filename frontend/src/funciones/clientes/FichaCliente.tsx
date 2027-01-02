import type { Cliente, RegistrarConsentimiento } from '@nacar/contratos';
import { Pencil, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { errorDeCampo } from '../../compartido/api.ts';
import { useSedes } from '../../compartido/catalogo/hooks.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo, Seleccion } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { ConDatos, Fallo, Vacio } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { textoInstante } from '../../compartido/fechas.ts';
import { nombreCompleto } from '../../compartido/textos.ts';
import { usePuede } from '../sesion/index.ts';
import { formatearCelular } from './celular.ts';
import { useConsentimientos, useRegistrarConsentimiento } from './hooks.ts';

type TipoConsentimiento = z.input<typeof RegistrarConsentimiento>['tipo'];

const TIPOS_CONSENTIMIENTO: Record<TipoConsentimiento, string> = {
  datos_personales: 'Datos personales',
  politica_reserva: 'Política de reserva',
};

const CANALES: Record<'presencial' | 'en_linea', string> = {
  presencial: 'Presencial',
  en_linea: 'En línea',
};

type Props = {
  cliente: Cliente;
  alEditar: (cliente: Cliente) => void;
  alCerrar: () => void;
};

/** Muestra la ficha de la clienta y sus consentimientos registrados. */
export const FichaCliente = ({ cliente, alEditar, alCerrar }: Props) => {
  const [mostrandoForm, setMostrandoForm] = useState(false);
  const [tipo, setTipo] = useState<TipoConsentimiento>('datos_personales');
  const [versionTexto, setVersionTexto] = useState('');

  const puedeGestionar = usePuede('gestionar_clientes');
  const consentimientos = useConsentimientos(cliente.id);
  const registrar = useRegistrarConsentimiento(cliente.id);
  const sedes = useSedes();
  const notificar = useNotas();

  const zona = sedes.data?.[0]?.zonaHoraria ?? 'America/Bogota';

  const enviarConsentimiento = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await registrar.mutateAsync({ tipo, versionTexto: versionTexto.trim() });
      notificar('Consentimiento registrado');
      setVersionTexto('');
      setMostrandoForm(false);
    } catch {
      // El error se muestra con el estado de la mutación.
    }
  };

  return (
    <Dialogo titulo={nombreCompleto(cliente)} alCerrar={alCerrar}>
      <div className="grid gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {!cliente.activo ? (
            <span className="bg-ambar-claro text-ambar inline-flex rounded-full px-3 py-1 text-sm font-semibold">
              Inactiva
            </span>
          ) : (
            <span className="bg-bien-claro text-bien inline-flex rounded-full px-3 py-1 text-sm font-semibold">
              Activa
            </span>
          )}
          {puedeGestionar && (
            <Boton tipo="secundario" onClick={() => alEditar(cliente)}>
              <Pencil aria-hidden size={17} />
              Editar
            </Boton>
          )}
        </div>

        <dl className="border-linea rounded-pieza grid gap-3 border p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-tenue font-medium">Celular</dt>
            <dd className="mt-0.5 font-semibold">{formatearCelular(cliente.celular) || 'Sin celular'}</dd>
            {cliente.celular && (
              <dd className="text-tenue mt-0.5">
                {cliente.aceptaWhatsapp ? 'Acepta avisos por WhatsApp' : 'Sin avisos por WhatsApp'}
              </dd>
            )}
          </div>
          <div>
            <dt className="text-tenue font-medium">Correo</dt>
            <dd className="mt-0.5 font-semibold break-all">{cliente.correo ?? 'Sin correo'}</dd>
            {cliente.correo && (
              <dd className="text-tenue mt-0.5">
                {cliente.aceptaCorreo ? 'Acepta avisos por correo' : 'Sin avisos por correo'}
              </dd>
            )}
          </div>
          {cliente.notas && (
            <div className="sm:col-span-2">
              <dt className="text-tenue font-medium">Notas</dt>
              <dd className="mt-0.5 whitespace-pre-wrap">{cliente.notas}</dd>
            </div>
          )}
        </dl>

        <section aria-labelledby="titulo-consentimientos" className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="titulo-consentimientos" className="flex items-center gap-2 text-base font-bold">
              <ShieldCheck aria-hidden size={18} />
              Consentimientos
            </h3>
            {puedeGestionar && !mostrandoForm && (
              <Boton tipo="secundario" onClick={() => setMostrandoForm(true)}>
                Registrar consentimiento
              </Boton>
            )}
          </div>

          {mostrandoForm && (
            <form
              className="border-linea bg-fondo rounded-pieza grid gap-3 border p-4"
              onSubmit={(e) => void enviarConsentimiento(e)}
            >
              <Seleccion
                etiqueta="Tipo de consentimiento"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoConsentimiento)}
                error={errorDeCampo(registrar.error, 'tipo')}
              >
                <option value="datos_personales">{TIPOS_CONSENTIMIENTO.datos_personales}</option>
                <option value="politica_reserva">{TIPOS_CONSENTIMIENTO.politica_reserva}</option>
              </Seleccion>
              <Campo
                etiqueta="Versión del texto"
                placeholder="Ej. v1.0"
                value={versionTexto}
                onChange={(e) => setVersionTexto(e.target.value)}
                required
                maxLength={30}
                error={errorDeCampo(registrar.error, 'versionTexto')}
              />
              {registrar.error && <Fallo error={registrar.error} />}
              <div className="flex flex-wrap justify-end gap-2">
                <Boton
                  tipo="secundario"
                  onClick={() => {
                    setMostrandoForm(false);
                    registrar.reset();
                  }}
                >
                  Cancelar
                </Boton>
                <Boton type="submit" ocupado={registrar.isPending}>
                  Guardar consentimiento
                </Boton>
              </div>
            </form>
          )}

          <ConDatos consulta={consentimientos}>
            {(lista) =>
              lista.length === 0 ? (
                <Vacio titulo="Sin consentimientos registrados">
                  <p>Cuando autorice sus datos o políticas, aparecerán aquí.</p>
                </Vacio>
              ) : (
                <ul className="grid gap-2">
                  {lista.map((c) => (
                    <li key={c.id} className="border-linea rounded-pieza grid gap-1 border p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">{TIPOS_CONSENTIMIENTO[c.tipo]}</span>
                        <span className="bg-mar-claro text-mar rounded-full px-2.5 py-0.5 text-xs font-semibold">
                          {CANALES[c.canal]}
                        </span>
                      </div>
                      <p className="text-tenue">
                        Versión {c.versionTexto} · {textoInstante(c.aceptadoEn, zona)}
                      </p>
                    </li>
                  ))}
                </ul>
              )
            }
          </ConDatos>
        </section>
      </div>
    </Dialogo>
  );
};
