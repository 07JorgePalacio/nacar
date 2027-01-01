# Nácar

Plataforma de gestión para negocios de belleza de nicho: cejas, pestañas, uñas y labios.
Nácar es un nombre temporal. El proyecto está en construcción y solo funciona en modo de prueba: no envía mensajes ni cobra.

## Empezar

Necesitas Node 24.11 o posterior y Docker.

```bash
npm ci
npm run bd && npm run migrar && npm run sembrar
npm run dev
```

- Panel: <http://127.0.0.1:5173>. `npm run sembrar` muestra los usuarios de ejemplo.
- Reservas en línea: <http://127.0.0.1:5173/r/estudio-demo>
- Documentación de la API: <http://127.0.0.1:3100/documentacion>

## Comprobar

| Comando             | Qué hace                                                       |
| ------------------- | -------------------------------------------------------------- |
| `npm run verificar` | Lint, tipos, pruebas y build                                   |
| `npm run e2e`       | Pruebas en navegador. La primera vez: `npx playwright install` |

## Cómo está hecho

TypeScript en todo el proyecto. Fastify, Zod, Kysely y PostgreSQL en el back; React, Vite y Tailwind en el front.
Las reglas están en [`AGENTS.md`](AGENTS.md) y las decisiones en [`docs/adr`](docs/adr).

## Contribuir

Crea la rama desde `staging` y abre el PR hacia `staging` con la plantilla completa. Otra persona lo revisa antes del merge.

## Licencia

Todos los derechos reservados. El código es visible, pero no se concede permiso para usarlo, copiarlo ni distribuirlo.
