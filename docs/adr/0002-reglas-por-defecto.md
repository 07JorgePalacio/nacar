# 0002. Reglas de negocio por defecto

- Estado: aceptada, pendiente de confirmar con el equipo
- Fecha: 2027-01-01

## Contexto

Varias reglas del producto no están cerradas. Para no frenar el primer corte se eligió una opción prudente en cada caso. Las que dependen del negocio son configuración de la sede.

## Decisión

| Tema                               | Regla por defecto                                                                             | Dónde se cambia                 |
| ---------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------- |
| Cancelar o mover desde el portal   | Hasta 24 horas antes                                                                          | Sede: `horasLimiteCambio`       |
| Cambios que puede hacer la clienta | 2 por reserva                                                                                 | Sede: `maxCambiosCliente`       |
| Anticipo sin pagar                 | La reserva en línea vence a los 30 minutos. La que crea el equipo no vence sola               | Sede: `minutosVenceAnticipo`    |
| Abrir un día cerrado de la sede    | Solo la dueña, y queda como cita forzada                                                      | Permiso `abrir_sede_cerrada`    |
| Recurso ocupado                    | Nunca se puede forzar, para ningún rol                                                        | No se cambia: lo impide la base |
| Citas que se repiten el día 31     | En un mes más corto caen en su último día y después vuelven al 31                             | `dominio/series.ts`             |
| Serie con fechas en conflicto      | No se crea nada hasta que alguien omita esas fechas o las fuerce con permiso                  | `aplicacion/series.ts`          |
| Serie demasiado larga              | Se rechaza. Nunca se recorta                                                                  | Límites en `contratos/`         |
| Pago en cita cancelada             | Se rechaza, igual que en "no asistió" y en "anticipo vencido"                                 | `aplicacion/pagos.ts`           |
| Anular un pago                     | Solo la dueña, con motivo. No cambia el estado de la cita                                     | Permiso `anular_pagos`          |
| Lo que ve una profesional          | Su agenda y las clientas que ha atendido                                                      | Permiso `ver_toda_la_agenda`    |
| Reserva con un celular ya conocido | Se usa esa ficha y no se cambian sus datos, porque cualquiera puede escribir un celular ajeno | `aplicacion/publico.ts`         |
| Avisos a clientas                  | Apagados hasta que la clienta acepte                                                          | Ficha de la clienta             |

## Consecuencias

- El portal, los textos y la API leen la misma política. No puede prometerse algo que la API rechaza.
- El celular de la reserva en línea no se verifica con un código. Hay límite de peticiones por minuto, pero no de reservas activas por celular. Conviene resolverlo antes de abrir el portal al público.
