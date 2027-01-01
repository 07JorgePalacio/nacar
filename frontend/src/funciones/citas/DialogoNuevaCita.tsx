import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';

export type PropsDialogoNuevaCita = {
  sedeId: string;
  /** Fecha local `AAAA-MM-DD` en la zona de la sede. */
  fecha: string;
  /** Hora local `HH:MM`. Sin ella, la persona la elige entre las horas libres. */
  hora?: string;
  profesionalId?: string;
  alCerrar: () => void;
};
/** Agenda una cita o una serie. */
export const DialogoNuevaCita = ({ alCerrar }: PropsDialogoNuevaCita) => (
  <Dialogo titulo="Nueva cita" alCerrar={alCerrar}>
    {null}
  </Dialogo>
);
