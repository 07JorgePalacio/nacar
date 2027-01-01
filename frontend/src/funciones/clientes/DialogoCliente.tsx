import type { Cliente } from '@nacar/contratos';
import { Dialogo } from '../../compartido/componentes/Dialogo.tsx';

export type PropsDialogoCliente = {
  /** Sin clienta, crea una nueva. */
  cliente?: Cliente;
  /** Recibe la clienta guardada. Quien abre el diálogo lo cierra. */
  alGuardar: (cliente: Cliente) => void;
  alCerrar: () => void;
};
/** Crea o edita una clienta. */
export const DialogoCliente = ({ cliente, alCerrar }: PropsDialogoCliente) => (
  <Dialogo titulo={cliente ? 'Editar clienta' : 'Nueva clienta'} alCerrar={alCerrar}>
    {null}
  </Dialogo>
);
