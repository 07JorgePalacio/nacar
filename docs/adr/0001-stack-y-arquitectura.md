# 0001. Stack y arquitectura

- Estado: aceptada
- Fecha: 2027-01-01

## Contexto

Nácar (nombre temporal) es una plataforma de gestión para negocios de belleza de nicho. La mantienen dos personas. Lo difícil del producto es la agenda: horarios, recursos compartidos, servicios con fases y reservas simultáneas.

## Decisión

### Stack

| Pieza         | Elección                                       | Por qué                                                          |
| ------------- | ---------------------------------------------- | ---------------------------------------------------------------- |
| Lenguaje      | TypeScript 6 en back, front y pruebas          | Un solo lenguaje para dos personas                               |
| Ejecución     | Node 24, que corre TypeScript sin compilar     | Sin paso de construcción en el backend                           |
| API           | Fastify 5 con Zod 4                            | El mismo esquema valida, tipa y documenta (OpenAPI)              |
| Contratos     | Paquete `contratos` con esquemas Zod estrictos | Back y front comparten tipos y no se desalinean                  |
| Base de datos | PostgreSQL 16 con SQL directo y Kysely         | La restricción de exclusión impide cruces aunque falle el código |
| Web           | React 19, Vite, Tailwind 4, TanStack Query     | Conocido y rápido en local                                       |
| Pruebas       | Vitest, PostgreSQL real y Playwright           | Las reglas de la agenda se prueban contra la base verdadera      |

### Arquitectura

Arquitectura limpia con algunas ideas de la hexagonal. No es hexagonal pura: no hay puertos de entrada, buses de comandos ni CQRS.

```
Petición → api (ruta) → aplicacion (caso de uso) → dominio (reglas)
                              ↓ puerto
                        infraestructura (repositorio) → PostgreSQL
```

- `dominio`: funciones y tipos puros. No conoce la base de datos ni HTTP.
- `aplicacion`: casos de uso y `puertos/`, con las interfaces de lo que está afuera.
- `infraestructura`: implementa los puertos.
- `api`: rutas de Fastify. Traducen HTTP a casos de uso.
- `contenedor.ts`: único lugar donde se conectan las piezas.

Solo existe un puerto si hay algo externo detrás: base de datos, reloj, avisos, pagos y eventos.

## Alternativas descartadas

- **Hexagonal pura:** duplica interfaces y archivos sin resolver un problema actual.
- **NestJS:** añade decoradores e inyección propia que aquí no hacen falta.
- **Django:** sólido, pero obliga a dos lenguajes y a duplicar contratos.
- **Drizzle o Prisma:** las restricciones de exclusión y los rangos se escriben mejor en SQL directo.

## Consecuencias

- Un cambio de contrato rompe la compilación del back y del front a la vez, que es lo que se busca.
- El código debe usar solo sintaxis de TypeScript que se pueda borrar: sin `enum` ni propiedades en el constructor.

## Fuera del primer corte

Pasarelas de pago reales, facturación electrónica, paquetes, membresías, comisiones, tarjetas de regalo, aplicación móvil y webhooks. Quedan puntos de extensión (`PasarelaPagos`, `Notificador`, `BusEventos`).
