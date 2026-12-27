import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Banco } from '../db/banco';
import { sincronizar } from './queue';
import { configDoAmbiente, redePorFetch } from './rede';
import { criarSincronizador, type EstadoDaSincronizacao, type Sincronizador } from './sincronizador';

function nadaAFazer(): void {}

const DESLIGADA: EstadoDaSincronizacao = { situacao: 'desligada', pendentes: 0, ultimoSync: null };

/** Sem endereço de API no ambiente: o aplicativo funciona igual, só neste aparelho. */
const DESLIGADO: Sincronizador = {
  estado: () => DESLIGADA,
  agora: nadaAFazer,
  depoisDeGravar: nadaAFazer,
  parar: nadaAFazer,
};

/**
 * Liga o sincronizador ao aplicativo: abrir e voltar para a frente também sincronizam.
 * A regra toda está em sincronizador.ts, que é testado; aqui só há ligação.
 *
 * aoReceber deve só reler o banco. Se avisasse de mudança como uma gravação faz, cada
 * recebimento agendaria outro envio, sem fim.
 */
export function useSincronizacao(
  banco: Banco,
  aoReceber: () => void,
): {
  estado: EstadoDaSincronizacao;
  /** Toque no ícone. */
  agora: () => void;
  /** Agenda para 3 s depois da última gravação. */
  depoisDeGravar: () => void;
} {
  const [avisado, setAvisado] = useState<EstadoDaSincronizacao | null>(null);

  // A tela passa uma função nova a cada desenho. Guardada aqui, a mais nova é chamada sem
  // que a sincronização precise recomeçar por causa disso.
  const aoReceberAtual = useRef(aoReceber);
  useEffect(() => {
    aoReceberAtual.current = aoReceber;
  }, [aoReceber]);

  const sincronizador = useMemo<Sincronizador>(() => {
    const config = configDoAmbiente();
    if (config === null) {
      return DESLIGADO;
    }

    const executar = () => sincronizar(banco, config, redePorFetch, () => aoReceberAtual.current());
    return criarSincronizador(banco, executar, setAvisado);
  }, [banco]);

  useEffect(() => {
    sincronizador.agora();
    const inscricao = AppState.addEventListener('change', (novo) => {
      if (novo === 'active') {
        sincronizador.agora();
      }
    });

    return () => {
      inscricao.remove();
      sincronizador.parar();
    };
  }, [sincronizador]);

  return {
    // No primeiro desenho ainda não houve aviso: vale o que o banco diz.
    estado: avisado ?? sincronizador.estado(),
    agora: sincronizador.agora,
    depoisDeGravar: sincronizador.depoisDeGravar,
  };
}
