# Nácar: reglas del proyecto

Plataforma de gestión para negocios de belleza de nicho. Nácar es un nombre temporal.
Lee también `backend/AGENTS.md` o `frontend/AGENTS.md` según lo que vayas a tocar.

## Estructura

- `contratos/`: esquemas Zod de la API. Los usan el back y el front.
- `backend/`: API y reglas de negocio.
- `frontend/`: panel del negocio y portal público de reservas.
- `e2e/`: pruebas de punta a punta con Playwright.
- `docs/adr/`: decisiones. Una decisión nueva es un archivo nuevo.

## Arquitectura

Arquitectura limpia, simple. Detalle en `docs/adr/0001-stack-y-arquitectura.md`.

- No agregues capas, patrones ni dependencias sin una necesidad actual y sin acordarlo antes.
- Un cambio de la API empieza en `contratos/`.

## Idioma y nombres

- Dominio, base de datos, rutas y textos en español. Se aceptan términos técnicos en inglés (`id`, `token`, `slug`).
- JSON en `camelCase`; SQL en `snake_case`.
- Comentarios solo para explicar un porqué que el código no muestra: `// !` regla crítica, `// ?` duda, `// TODO:` deuda.

## Reglas del producto que no se rompen

1. Una entrada inválida responde `400` o `422` con un `codigo` estable. Nunca `500`.
2. Un campo desconocido responde `400`. No se descarta en silencio.
3. Un recurso no puede tener dos ocupaciones a la vez. Lo garantiza la base de datos y no se puede forzar.
4. Editar una cita cancelada no la revive. Solo lo hace `restaurar`.
5. Un cambio lleva la `version` leída. Si otra persona la cambió antes, responde `409 CAMBIOS_PENDIENTES`.
6. Los instantes se guardan y se envían en UTC real. Lo local viaja como `fecha` + `hora` y usa la zona de la sede.
7. Los días de la semana son ISO: lunes 1, domingo 7.
8. Citas y pagos se anulan; no se borran.
9. Nada se envía a clientes sin su permiso. En desarrollo y pruebas no se envía nada.
10. Cada consulta filtra por `empresaId` de la sesión, nunca por uno que venga en la petición.

## Git y PR

- `main` es producción y `staging` es integración. Nadie hace commit directo en ellas.
- Ramas desde `staging`: `feat|fix|refactor|docs|chore/tema`. Con tarea de Jira: `feat/B2-12-tema`.
- Commits convencionales: `tipo(alcance): título`, en minúscula y con máximo 70 caracteres.
- Un PR por tema, hacia `staging`, con la plantilla y su lista de QA completas.
- Lo revisa la otra persona y el merge es manual, con el CI en verde.

## Antes de cada commit

| Cambio                             | Comando                                                    |
| ---------------------------------- | ---------------------------------------------------------- |
| Solo documentos                    | ninguno                                                    |
| Una parte                          | `npm run lint`, `npm run tipos` y las pruebas de esa parte |
| `contratos/`, migraciones o agenda | `npm run verificar`                                        |
| Portal o flujo de reserva          | `npm run verificar` y `npm run e2e`                        |

Un fallo se reporta; no se oculta ni se salta la prueba.

## Seguridad

- Nunca subas `.env`, claves, tokens ni datos de personas reales. Los datos de ejemplo usan `@example.com`.
- Instala con `npm ci`. Una dependencia nueva se acuerda antes.
- El repositorio es público: no nombres clientes, negocios piloto ni material de terceros.
