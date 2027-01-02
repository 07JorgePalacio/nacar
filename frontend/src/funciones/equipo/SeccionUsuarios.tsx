import type { EditarUsuario, Recurso, Rol, Usuario } from '@nacar/contratos';
import { KeyRound, Pencil, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { errorDeCampo } from '../../compartido/api.ts';
import { Boton } from '../../compartido/componentes/Boton.tsx';
import { Campo, Seleccion } from '../../compartido/componentes/Campo.tsx';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';
import { ConDatos, Fallo, Vacio } from '../../compartido/componentes/Estados.tsx';
import { useNotas } from '../../compartido/componentes/Notas.tsx';
import { ROLES } from '../../compartido/textos.ts';
import { useCrearUsuario, useEditarUsuario, useUsuarios } from './hooks.ts';

type Props = {
  usuarioActualId: string;
  profesionales: Recurso[];
};

export const SeccionUsuarios = ({ usuarioActualId, profesionales }: Props) => {
  const usuarios = useUsuarios(true);
  const editar = useEditarUsuario();
  const notificar = useNotas();

  const [abiertoCrear, setAbiertoCrear] = useState(false);
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [cambiandoClave, setCambiandoClave] = useState<Usuario | null>(null);

  const nombreProfesional = (id: string | null) =>
    id ? (profesionales.find((p) => p.id === id)?.nombre ?? 'Profesional') : null;

  const alternarActivo = async (u: Usuario) => {
    try {
      await editar.mutateAsync({ id: u.id, datos: { activo: !u.activo } });
      notificar(u.activo ? 'Usuario desactivado.' : 'Usuario activado.');
    } catch {
      // El error se muestra arriba de la lista.
    }
  };

  return (
    <section aria-label="Usuarios" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Usuarios con acceso</h2>
        <Boton onClick={() => setAbiertoCrear(true)}>
          <UserPlus aria-hidden size={18} />
          Nuevo usuario
        </Boton>
      </div>

      {editar.error ? <Fallo error={editar.error} /> : null}

      <ConDatos consulta={usuarios}>
        {(lista) =>
          lista.length === 0 ? (
            <Vacio titulo="No hay usuarios registrados">
              <p>Crea el primer usuario para dar acceso al equipo.</p>
            </Vacio>
          ) : (
            <ul className="grid gap-3">
              {lista.map((u) => {
                const esActual = u.id === usuarioActualId;
                const prof = nombreProfesional(u.profesionalId);

                return (
                  <li
                    key={u.id}
                    className="border-linea bg-papel flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
                  >
                    <div className="grid gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{u.nombre}</span>
                        {esActual && (
                          <span className="bg-mar-claro text-mar rounded-full px-2.5 py-0.5 text-xs font-semibold">
                            Tú
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            u.activo ? 'bg-bien-claro text-bien' : 'bg-coral-claro text-coral'
                          }`}
                        >
                          {u.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </div>
                      <p className="text-tenue text-sm">
                        {u.correo} · {ROLES[u.rol]}
                        {prof ? ` · ${prof}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Boton tipo="secundario" onClick={() => setEditando(u)} className="text-sm">
                        <Pencil aria-hidden size={16} />
                        Editar
                      </Boton>
                      <Boton tipo="secundario" onClick={() => setCambiandoClave(u)} className="text-sm">
                        <KeyRound aria-hidden size={16} />
                        Cambiar clave
                      </Boton>
                      <Boton
                        tipo={u.activo ? 'discreto' : 'secundario'}
                        disabled={esActual}
                        ocupado={editar.isPending}
                        onClick={() => void alternarActivo(u)}
                        className={`text-sm ${u.activo ? 'text-coral hover:bg-coral-claro' : ''}`}
                        title={esActual ? 'No puedes desactivar tu propia cuenta' : undefined}
                      >
                        {u.activo ? 'Desactivar' : 'Activar'}
                      </Boton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        }
      </ConDatos>

      {abiertoCrear && <DialogoCrearUsuario profesionales={profesionales} alCerrar={() => setAbiertoCrear(false)} />}

      {editando && (
        <DialogoEditarUsuario
          usuario={editando}
          esActual={editando.id === usuarioActualId}
          profesionales={profesionales}
          alCerrar={() => setEditando(null)}
        />
      )}

      {cambiandoClave && (
        <DialogoCambiarClave
          usuario={cambiandoClave}
          esActual={cambiandoClave.id === usuarioActualId}
          alCerrar={() => setCambiandoClave(null)}
        />
      )}
    </section>
  );
};

const DialogoCrearUsuario = ({ profesionales, alCerrar }: { profesionales: Recurso[]; alCerrar: () => void }) => {
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [rol, setRol] = useState<Rol>('recepcion');
  const [profesionalId, setProfesionalId] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});

  const crear = useCrearUsuario();
  const notificar = useNotas();

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!nombre.trim()) errs.nombre = 'Escribe el nombre.';
    if (!correo.trim()) errs.correo = 'Escribe el correo.';
    if (clave.length < 10) errs.clave = 'Usa al menos 10 caracteres.';
    if (rol === 'profesional' && !profesionalId) errs.profesionalId = 'Elige la profesional vinculada.';
    setErrores(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      await crear.mutateAsync({
        nombre: nombre.trim(),
        correo: correo.trim().toLowerCase(),
        clave,
        rol,
        profesionalId: rol === 'profesional' ? profesionalId : profesionalId || null,
      });
      setClave('');
      notificar('Usuario creado.');
      alCerrar();
    } catch {
      // El error de la API se muestra abajo.
    }
  };

  return (
    <Dialogo titulo="Nuevo usuario" alCerrar={alCerrar}>
      <form onSubmit={(e) => void enviar(e)} className="grid gap-4" noValidate>
        <Campo
          etiqueta="Nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={errores.nombre ?? errorDeCampo(crear.error, 'nombre')}
          required
        />
        <Campo
          etiqueta="Correo"
          type="email"
          value={correo}
          onChange={(e) => setCorreo(e.target.value)}
          error={errores.correo ?? errorDeCampo(crear.error, 'correo')}
          required
        />
        <Campo
          etiqueta="Clave"
          type="password"
          autoComplete="new-password"
          ayuda="Mínimo 10 caracteres. No se volverá a mostrar después de guardar."
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          error={errores.clave ?? errorDeCampo(crear.error, 'clave')}
          required
        />
        <Seleccion
          etiqueta="Rol"
          value={rol}
          onChange={(e) => {
            const nuevoRol = e.target.value as Rol;
            setRol(nuevoRol);
            if (nuevoRol !== 'profesional') setErrores((prev) => ({ ...prev, profesionalId: '' }));
          }}
          error={errorDeCampo(crear.error, 'rol')}
        >
          <option value="duena">Dueña</option>
          <option value="recepcion">Recepción</option>
          <option value="profesional">Profesional</option>
        </Seleccion>
        <Seleccion
          etiqueta="Profesional vinculada"
          ayuda={rol === 'profesional' ? 'Obligatoria para el rol profesional.' : 'Opcional para este rol.'}
          value={profesionalId}
          onChange={(e) => setProfesionalId(e.target.value)}
          error={errores.profesionalId || errorDeCampo(crear.error, 'profesionalId')}
        >
          <option value="">Sin vincular</option>
          {profesionales.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </Seleccion>

        {crear.error ? <Fallo error={crear.error} /> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Boton tipo="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" ocupado={crear.isPending}>
            Crear usuario
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
};

const DialogoEditarUsuario = ({
  usuario,
  esActual,
  profesionales,
  alCerrar,
}: {
  usuario: Usuario;
  esActual: boolean;
  profesionales: Recurso[];
  alCerrar: () => void;
}) => {
  const [nombre, setNombre] = useState(usuario.nombre);
  const [rol, setRol] = useState<Rol>(usuario.rol);
  const [profesionalId, setProfesionalId] = useState(usuario.profesionalId ?? '');
  const [errores, setErrores] = useState<Record<string, string>>({});

  const editar = useEditarUsuario();
  const notificar = useNotas();

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!nombre.trim()) errs.nombre = 'Escribe el nombre.';
    if (rol === 'profesional' && !profesionalId) errs.profesionalId = 'Elige la profesional vinculada.';
    setErrores(errs);
    if (Object.keys(errs).length > 0) return;

    const cambios: z.input<typeof EditarUsuario> = {};
    if (nombre.trim() !== usuario.nombre) cambios.nombre = nombre.trim();
    if (!esActual && rol !== usuario.rol) cambios.rol = rol;
    const nuevoProf = profesionalId || null;
    if (nuevoProf !== usuario.profesionalId) cambios.profesionalId = nuevoProf;

    if (Object.keys(cambios).length === 0) {
      alCerrar();
      return;
    }

    try {
      await editar.mutateAsync({ id: usuario.id, datos: cambios });
      notificar('Usuario actualizado.');
      alCerrar();
    } catch {
      // El error se muestra abajo.
    }
  };

  return (
    <Dialogo titulo={`Editar a ${usuario.nombre}`} alCerrar={alCerrar}>
      <form onSubmit={(e) => void enviar(e)} className="grid gap-4" noValidate>
        <Campo
          etiqueta="Nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={errores.nombre ?? errorDeCampo(editar.error, 'nombre')}
          required
        />
        <Seleccion
          etiqueta="Rol"
          value={rol}
          disabled={esActual}
          ayuda={esActual ? 'No puedes cambiar tu propio rol.' : undefined}
          onChange={(e) => setRol(e.target.value as Rol)}
          error={errorDeCampo(editar.error, 'rol')}
        >
          <option value="duena">Dueña</option>
          <option value="recepcion">Recepción</option>
          <option value="profesional">Profesional</option>
        </Seleccion>
        <Seleccion
          etiqueta="Profesional vinculada"
          ayuda={rol === 'profesional' ? 'Obligatoria para el rol profesional.' : 'Opcional para este rol.'}
          value={profesionalId}
          onChange={(e) => setProfesionalId(e.target.value)}
          error={errores.profesionalId || errorDeCampo(editar.error, 'profesionalId')}
        >
          <option value="">Sin vincular</option>
          {profesionales.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </Seleccion>

        {editar.error ? <Fallo error={editar.error} /> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Boton tipo="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" ocupado={editar.isPending}>
            Guardar cambios
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
};

const DialogoCambiarClave = ({
  usuario,
  esActual,
  alCerrar,
}: {
  usuario: Usuario;
  esActual: boolean;
  alCerrar: () => void;
}) => {
  const [clave, setClave] = useState('');
  const [errorLocal, setErrorLocal] = useState<string | undefined>();

  const editar = useEditarUsuario();
  const notificar = useNotas();

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (clave.length < 10) {
      setErrorLocal('Usa al menos 10 caracteres.');
      return;
    }
    setErrorLocal(undefined);

    try {
      await editar.mutateAsync({ id: usuario.id, datos: { clave } });
      setClave('');
      notificar(esActual ? 'Clave actualizada. Tendrás que volver a entrar con tu nueva clave.' : 'Clave actualizada.');
      alCerrar();
    } catch {
      // El error se muestra abajo.
    }
  };

  return (
    <Dialogo titulo={`Cambiar clave de ${usuario.nombre}`} alCerrar={alCerrar}>
      <form onSubmit={(e) => void enviar(e)} className="grid gap-4" noValidate>
        {esActual && (
          <p className="bg-ambar-claro text-ambar rounded-pieza p-3 text-sm font-medium">
            Si cambias tu propia clave, tendrás que volver a entrar.
          </p>
        )}
        <Campo
          etiqueta="Nueva clave"
          type="password"
          autoComplete="new-password"
          ayuda="Mínimo 10 caracteres. Nunca se vuelve a mostrar después de guardar."
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          error={errorLocal ?? errorDeCampo(editar.error, 'clave')}
          required
        />

        {editar.error ? <Fallo error={editar.error} /> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Boton tipo="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" ocupado={editar.isPending}>
            Guardar clave
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
};
