import type { Banco } from '../db/banco';
import { contarPendentes, type ResultadoSync } from './queue';
import { lerEstado } from './receber';

export type Situacao = 'desligada' | 'enviando' | 'salvo' | 'a_enviar' | 'sem_conexao' | 'token' | 'recusado';

export type EstadoDaSincronizacao = {
  situacao: Situacao;
  pendentes: number;
  ultimoSync: string | null;
};

export type Sincronizador = {
  estado: () => EstadoDaSincronizacao;
  agora: () => void;
  depoisDeGravar: () => void;
  /** Cancela o que estava agendado. A execução em andamento termina sozinha. */
  parar: () => void;
};

/** Contados da última gravação, para uma série e a correção dela subirem juntas. */
const ESPERA_DEPOIS_DE_GRAVAR_MS = 3000;

/**
 * O que impede o aparelho de ficar em dia, ou nulo se deu certo. Erro do servidor aparece
 * como falta de conexão: também passa sozinho, e a pessoa não tem o que fazer.
 */
function problemaDe(resultado: ResultadoSync): Situacao | null {
  if (resultado.ok) {
    return null;
  }
  if (resultado.motivo === 'token' || resultado.motivo === 'recusado') {
    return resultado.motivo;
  }
  return 'sem_conexao';
}

/**
 * Decide quando sincronizar: uma execução por vez, e o que for pedido no meio dela roda
 * ao terminar. Não conhece React nem o AppState, para esta regra rodar em teste com
 * relógio falso.
 */
export function criarSincronizador(
  banco: Banco,
  executar: () => Promise<ResultadoSync>,
  aoMudar: (estado: EstadoDaSincronizacao) => void,
): Sincronizador {
  // Enviando, ou o problema da última execução. Um problema continua aqui até outra
  // execução terminar: gravar mais uma série não conserta o token.
  let fase: Situacao | null = null;
  let executando = false;
  let repetirAoTerminar = false;
  let agendamento: ReturnType<typeof setTimeout> | undefined = undefined;

  function estado(): EstadoDaSincronizacao {
    const pendentes = contarPendentes(banco);
    const { ultimoSync } = lerEstado(banco);

    if (fase !== null) {
      return { situacao: fase, pendentes, ultimoSync };
    }
    if (pendentes > 0) {
      return { situacao: 'a_enviar', pendentes, ultimoSync };
    }
    return { situacao: 'salvo', pendentes, ultimoSync };
  }

  async function agora(): Promise<void> {
    // Esta execução já leva o que estava esperando os 3 segundos.
    clearTimeout(agendamento);

    if (executando) {
      repetirAoTerminar = true;
      return;
    }

    executando = true;
    try {
      do {
        repetirAoTerminar = false;
        fase = 'enviando';
        aoMudar(estado());

        const resultado = await executar();
        fase = problemaDe(resultado);
        aoMudar(estado());
      } while (repetirAoTerminar);
    } finally {
      executando = false;
    }
  }

  function depoisDeGravar(): void {
    clearTimeout(agendamento);
    agendamento = setTimeout(agora, ESPERA_DEPOIS_DE_GRAVAR_MS);
    aoMudar(estado());
  }

  function parar(): void {
    clearTimeout(agendamento);
  }

  return { estado, agora, depoisDeGravar, parar };
}
