# Frontend

## Capas

```
paginas y componentes → hooks → servicios → API
```

- `src/funciones/<tema>/`: todo lo de un tema junto (`Pagina*.tsx`, componentes, `hooks.ts`, `servicio.ts`).
- `src/compartido/`: cliente HTTP, componentes base y utilidades usadas por dos temas o más.
- Un tema no importa archivos internos de otro. Lo común sube a `compartido/`. Si un tema ofrece un componente a otros, lo exporta en su `index.ts`.
- Solo los archivos `servicio.ts` llaman a la API, con `compartido/api.ts`. Solo los `hooks.ts` usan TanStack Query.

## Reglas

- Los tipos vienen de `@nacar/contratos`. No los vuelvas a escribir.
- El front no decide disponibilidad, precio ni permisos: los pide y los muestra.
- Las horas se muestran en la zona de la sede, con `compartido/fechas.ts`.
- Primero celular. Accesible según WCAG 2.2 AA: teclado, foco visible, etiquetas y contraste.
- Cada vista cubre cuatro casos: cargando, vacío, error y con datos.
- El color nunca es la única señal de un estado.
- Textos en español, de "tú". Un botón dice lo que hace: "Cancelar cita".
- Precios en pesos sin decimales.

## Pruebas

- Vitest y Testing Library para componentes con lógica. Busca por rol y nombre accesible.
- Los flujos completos van en `e2e/`.
