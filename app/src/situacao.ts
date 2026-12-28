import type { EstadoDaSincronizacao, Situacao } from './sync/sincronizador';

/** Envio que termina antes disso não chega ao ícone: trocar e voltar seria piscar. */
const ENVIO_CURTO_EM_MS = 1000;

/** E o ícone de enviando, quando aparece, fica tempo de ser visto. */
const MINIMO_NA_TELA_EM_MS = 600;

/** Quanto a tela espera antes de trocar o ícone de uma situação para a outra. */
export function esperaParaTrocar(de: Situacao, para: Situacao): number {
  if (para === 'enviando') {
    return ENVIO_CURTO_EM_MS;
  }
  if (de === 'enviando') {
    return MINIMO_NA_TELA_EM_MS;
  }
  return 0;
}

/** O app já abre enviando. Até o envio passar de curto, vale o que está guardado aqui. */
export function situacaoAoAbrir({ situacao, pendentes }: EstadoDaSincronizacao): Situacao {
  if (situacao !== 'enviando') {
    return situacao;
  }
  if (pendentes > 0) {
    return 'a_enviar';
  }
  return 'salvo';
}

function mudancasAEnviar(pendentes: number): string {
  if (pendentes === 0) {
    return 'nada a enviar';
  }
  if (pendentes === 1) {
    return '1 mudança a enviar';
  }
  return `${pendentes} mudanças a enviar`;
}

/** O que o ícone diz para quem usa leitor de tela. */
export function leituraDoEstado(situacao: Situacao, pendentes: number): string {
  if (situacao === 'salvo') {
    return 'Tudo salvo no servidor';
  }
  if (situacao === 'enviando') {
    return 'Enviando ao servidor';
  }
  if (situacao === 'a_enviar') {
    return mudancasAEnviar(pendentes);
  }
  if (situacao === 'sem_conexao') {
    return `Sem conexão com o servidor, ${mudancasAEnviar(pendentes)}`;
  }
  return `Sincronização parada, ${mudancasAEnviar(pendentes)}`;
}

/**
 * Só as duas situações que não passam sozinhas viram texto. Nas outras o app tenta de
 * novo por conta própria, e uma frase só preocuparia quem está no meio do treino.
 */
export function avisoDaSituacao(situacao: Situacao): string | null {
  if (situacao === 'token') {
    return 'O servidor não aceitou o token. Use no .env do app o mesmo da API';
  }
  if (situacao === 'recusado') {
    return 'O servidor recusou um dado. Confira se a API está atualizada';
  }
  return null;
}
