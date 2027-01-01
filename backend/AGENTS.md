# Backend

## Capas

```
api → aplicacion → dominio
          ↑
   infraestructura (implementa aplicacion/puertos/)
```

| Carpeta                | Qué va                                            | Qué no puede importar                     |
| ---------------------- | ------------------------------------------------- | ----------------------------------------- |
| `src/dominio/`         | Tipos y reglas puras                              | nada de las otras capas ni librerías      |
| `src/aplicacion/`      | Casos de uso y `puertos/`                         | `infraestructura`, `api`, Fastify, Kysely |
| `src/infraestructura/` | Repositorios y servicios externos                 | `api`                                     |
| `src/api/`             | Rutas: validan, llaman un caso de uso y responden | `infraestructura`                         |
| `src/contenedor.ts`    | Conecta todo                                      |                                           |

ESLint comprueba estas reglas.

## Cómo agregar una función

1. Contrato en `contratos/src/<tema>.ts`.
2. Migración nueva en `migraciones/`, si cambia la base, y su tipo en `infraestructura/bd/esquema.ts`. Una migración publicada no se edita.
3. Regla pura en `dominio/<tema>.ts` con su prueba unitaria.
4. Puerto en `aplicacion/puertos/` y caso de uso en `aplicacion/<tema>.ts`.
5. Repositorio en `infraestructura/bd/<tema>.ts`.
6. Ruta en `api/<tema>.ts`, conexión en `contenedor.ts` y prueba de integración.

## Reglas

- Los casos de uso son funciones agrupadas por tema: `crearCasosCitas(deps)`. Sin clases base ni interfaces de entrada.
- Los errores esperados son `ErrorNegocio` con un código del catálogo de `contratos`. Solo `api/errores.ts` los convierte a HTTP.
- La hora actual viene de `reloj.ahora()`. No uses `new Date()` sin argumentos ni `Date.now()` en `dominio` o `aplicacion`.
- Lo que escribe en varias tablas va dentro de `bd.transaccion(...)`.
- Los eventos se publican después de confirmar la transacción.
- Dinero en pesos enteros (`precioCop`). Sin decimales.
- No registres en logs contraseñas, tokens, celulares ni correos.

## Pruebas

- `pruebas/unitarias/`: dominio, sin base de datos.
- `pruebas/integracion/`: API contra PostgreSQL real. Cada archivo crea su propia base con `crearEntorno()`.
- Los servicios externos usan la versión falsa. Ninguna prueba sale a internet.
