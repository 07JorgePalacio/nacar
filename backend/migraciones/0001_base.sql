create extension if not exists btree_gist;

create table empresas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  slug text not null unique,
  creada_en timestamptz not null default now()
);

create table sedes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas,
  nombre text not null,
  slug text not null unique,
  direccion text not null default '',
  telefono text not null default '',
  zona_horaria text not null default 'America/Bogota',
  activa boolean not null default true,
  paso_grilla_min int not null default 15 check (paso_grilla_min in (5, 10, 15, 30, 60)),
  anticipacion_minima_min int not null default 120 check (anticipacion_minima_min >= 0),
  anticipacion_maxima_dias int not null default 60 check (anticipacion_maxima_dias between 1 and 365),
  reserva_en_linea boolean not null default false,
  cancelable_en_linea boolean not null default true,
  modificable_en_linea boolean not null default true,
  horas_limite_cambio int not null default 24 check (horas_limite_cambio >= 0),
  max_cambios_cliente int not null default 2 check (max_cambios_cliente >= 0),
  minutos_vence_anticipo int not null default 30 check (minutos_vence_anticipo >= 5),
  texto_politica text not null default '',
  version_politica text not null default '1',
  version int not null default 1,
  unique (empresa_id, id)
);

create table recursos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  sede_id uuid not null,
  tipo text not null check (tipo in ('profesional', 'cabina', 'equipo')),
  nombre text not null,
  color text not null default '#8a5a6b',
  en_linea boolean not null default true,
  activo boolean not null default true,
  version int not null default 1,
  foreign key (empresa_id, sede_id) references sedes (empresa_id, id),
  unique (empresa_id, id)
);
create index on recursos (sede_id) where activo;

create table usuarios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas,
  nombre text not null,
  correo text not null unique check (correo = lower(correo)),
  clave_hash text not null,
  rol text not null check (rol in ('duena', 'recepcion', 'profesional')),
  profesional_id uuid,
  activo boolean not null default true,
  intentos_fallidos int not null default 0,
  bloqueado_hasta timestamptz,
  foreign key (empresa_id, profesional_id) references recursos (empresa_id, id)
);

create table sesiones (
  token_hash text primary key,
  usuario_id uuid not null references usuarios on delete cascade,
  expira_en timestamptz not null
);

-- recurso_id nulo: horario de la sede.
create table horarios (
  id uuid primary key default gen_random_uuid(),
  sede_id uuid not null references sedes,
  recurso_id uuid references recursos,
  dia_semana int not null check (dia_semana between 1 and 7),
  desde text not null check (desde ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  hasta text not null check (hasta ~ '^(([01]\d|2[0-3]):[0-5]\d|24:00)$'),
  check (desde < hasta)
);
create index on horarios (sede_id, recurso_id);

-- tramos vacío: cerrado todo el día.
create table excepciones_horario (
  id uuid primary key default gen_random_uuid(),
  sede_id uuid not null references sedes,
  recurso_id uuid references recursos,
  fecha text not null check (fecha ~ '^\d{4}-\d{2}-\d{2}$'),
  tramos jsonb not null default '[]',
  motivo text not null default '',
  unique nulls not distinct (sede_id, recurso_id, fecha)
);

create table servicios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas,
  nicho text not null check (nicho in ('cejas', 'pestanas', 'unas', 'labios', 'otro')),
  nombre text not null,
  descripcion text not null default '',
  precio_cop int not null check (precio_cop >= 0),
  anticipo jsonb not null default '{"tipo":"ninguno"}',
  margen_antes_min int not null default 0 check (margen_antes_min >= 0),
  margen_despues_min int not null default 0 check (margen_despues_min >= 0),
  fases jsonb not null check (jsonb_array_length(fases) > 0),
  en_linea boolean not null default true,
  activo boolean not null default true,
  version int not null default 1,
  unique (empresa_id, id)
);

create table recurso_servicios (
  recurso_id uuid not null references recursos,
  servicio_id uuid not null references servicios,
  minutos_extra int not null default 0,
  primary key (recurso_id, servicio_id)
);

create table clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas,
  nombre text not null,
  apellido text not null default '',
  celular text check (celular ~ '^\+[1-9]\d{7,14}$'),
  correo text,
  notas text not null default '',
  acepta_whatsapp boolean not null default false,
  acepta_correo boolean not null default false,
  activo boolean not null default true,
  version int not null default 1,
  creado_en timestamptz not null default now(),
  unique (empresa_id, celular),
  unique (empresa_id, id)
);

create table consentimientos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clientes,
  tipo text not null check (tipo in ('datos_personales', 'politica_reserva')),
  version_texto text not null,
  canal text not null check (canal in ('presencial', 'en_linea')),
  aceptado_en timestamptz not null
);
create index on consentimientos (cliente_id);

create table series (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas,
  sede_id uuid not null references sedes,
  regla jsonb not null,
  solicitadas int not null,
  omitidas jsonb not null default '[]',
  creada_en timestamptz not null
);

create table citas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  sede_id uuid not null,
  cliente_id uuid not null,
  serie_id uuid references series,
  estado text not null check (estado in ('pendiente_anticipo', 'reservada', 'confirmada', 'llego', 'en_servicio',
    'finalizada', 'cancelada', 'no_asistio', 'anticipo_vencido')),
  tipo_cancelacion text check (tipo_cancelacion in ('a_tiempo', 'tarde', 'por_negocio')),
  motivo_cancelacion text,
  origen text not null check (origen in ('interno', 'en_linea')),
  desde timestamptz not null,
  hasta timestamptz not null,
  precio_total_cop int not null check (precio_total_cop >= 0),
  anticipo_cop int not null default 0 check (anticipo_cop >= 0),
  anticipo_vence_en timestamptz,
  notas text not null default '',
  cambios_cliente int not null default 0,
  creada_por uuid references usuarios,
  creada_en timestamptz not null,
  version int not null default 1,
  check (desde < hasta),
  check ((estado = 'cancelada') = (tipo_cancelacion is not null)),
  foreign key (empresa_id, sede_id) references sedes (empresa_id, id),
  foreign key (empresa_id, cliente_id) references clientes (empresa_id, id)
);
create index on citas (sede_id, desde);
create index on citas (cliente_id, desde);
create index on citas (serie_id) where serie_id is not null;
create index on citas (anticipo_vence_en) where estado = 'pendiente_anticipo';

create table cita_servicios (
  id uuid primary key default gen_random_uuid(),
  cita_id uuid not null references citas,
  orden int not null,
  servicio_id uuid not null references servicios,
  profesional_id uuid not null references recursos,
  profesional_fija boolean not null,
  desde timestamptz not null,
  hasta timestamptz not null,
  precio_cop int not null check (precio_cop >= 0),
  -- Plan de ocupación completo; permite restaurar una cita cuya agenda ya se liberó.
  ocupaciones jsonb not null,
  unique (cita_id, orden)
);

create table bloqueos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas,
  sede_id uuid not null references sedes,
  recurso_id uuid not null references recursos,
  desde timestamptz not null,
  hasta timestamptz not null,
  motivo text not null default '',
  creado_por uuid references usuarios,
  check (desde < hasta)
);
create index on bloqueos (sede_id, desde);

-- Fuente única de cruces: citas y bloqueos ocupan recursos aquí.
-- Al cancelar se borran las filas de la cita; el historial queda en historial_citas.
create table ocupaciones (
  id uuid primary key default gen_random_uuid(),
  recurso_id uuid not null references recursos,
  cita_id uuid references citas on delete cascade,
  bloqueo_id uuid references bloqueos on delete cascade,
  desde timestamptz not null,
  hasta timestamptz not null,
  check (desde < hasta),
  check (num_nonnulls(cita_id, bloqueo_id) = 1),
  constraint ocupaciones_sin_cruce exclude using gist (recurso_id with =, tstzrange(desde, hasta) with &&)
);
create index on ocupaciones (cita_id);

create table historial_citas (
  id uuid primary key default gen_random_uuid(),
  -- Desempata movimientos del mismo instante.
  orden bigint generated always as identity,
  cita_id uuid not null references citas,
  usuario_id uuid references usuarios,
  accion text not null,
  de_estado text,
  a_estado text,
  motivo text,
  detalle jsonb not null default '{}',
  ocurrido_en timestamptz not null
);
create index on historial_citas (cita_id, orden);

create table pagos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas,
  cita_id uuid not null references citas,
  monto_cop int not null check (monto_cop > 0),
  medio text not null check (medio in ('efectivo', 'transferencia', 'tarjeta', 'otro')),
  nota text not null default '',
  anulado boolean not null default false,
  motivo_anulacion text,
  creado_por uuid references usuarios,
  creado_en timestamptz not null
);
create index on pagos (cita_id);

create table idempotencia (
  empresa_id uuid not null references empresas,
  operacion text not null,
  clave text not null,
  huella text not null,
  respuesta jsonb,
  creada_en timestamptz not null,
  primary key (empresa_id, operacion, clave)
);

-- Enlaces y sesiones de la clienta. Se guarda el hash, nunca el token.
create table enlaces_gestion (
  token_hash text primary key,
  cita_id uuid not null references citas,
  tipo text not null check (tipo in ('enlace', 'sesion')),
  expira_en timestamptz not null,
  usado_en timestamptz
);

create table avisos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas,
  cita_id uuid not null references citas,
  canal text not null check (canal in ('whatsapp', 'correo')),
  plantilla text not null check (plantilla in ('confirmacion', 'recordatorio', 'cancelacion', 'enlace')),
  programado_para timestamptz not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'enviado', 'anulado', 'fallido')),
  unique (cita_id, canal, plantilla, programado_para)
);
create index on avisos (programado_para) where estado = 'pendiente';
