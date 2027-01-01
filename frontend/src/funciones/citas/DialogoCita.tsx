import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';

export type PropsDialogoCita = { citaId: string; alCerrar: () => void };
/** Detalle de una cita con todas sus acciones. */
export const DialogoCita = ({ alCerrar }: PropsDialogoCita) => (
  <Dialogo titulo="Cita" alCerrar={alCerrar}>
    {null}
  </Dialogo>
);
