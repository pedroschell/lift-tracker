import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import type { Banco } from './db/banco';
import { fotosDosExercicios } from './db/foto';
import { rotinas as lerRotinas, type Rotina } from './db/queries';
import {
  exercicioAvulso,
  proximoIncompleto,
  treinoDoDia,
  treinoEmAndamento,
  treinoOuPrimeiro,
  type ExercicioDoDia,
  type TreinoDoDia,
} from './db/sessaoDoDia';
import { semear } from './db/seed';
import { enderecoDaFoto } from './fotos';
import type { EstadoDaSincronizacao } from './sync/sincronizador';
import { useSincronizacao } from './sync/useSincronizacao';

/** As três abas, para a navegação saber que nomes existem. */
export type Abas = {
  Treino: undefined;
  Carga: undefined;
  Evolucao: undefined;
};

/** A setinha de Carga e de Evolução: a aba anterior, ou a home se não houver uma. */
export function voltarDaAba(navigation: BottomTabNavigationProp<Abas>): void {
  if (navigation.canGoBack()) {
    navigation.goBack();
  } else {
    navigation.navigate('Treino');
  }
}

type Escolha = {
  routineId: string;
  exerciseId: string | null;
};

type Contexto = {
  banco: Banco;
  /** Muda a cada escrita. Quem lê do banco por conta própria usa para saber que precisa ler de novo. */
  versao: number;
  rotinas: Rotina[];
  /** Vazio quando ele ainda não criou nenhum treino. */
  routineId: string;
  treino: TreinoDoDia;
  /** Indefinido só quando o treino está vazio. */
  exercicio: ExercicioDoDia | undefined;
  /** Endereço da foto própria de cada exercício que tem uma. */
  fotos: Record<string, string>;
  reduzirMovimento: boolean;
  escolherTreino: (routineId: string) => void;
  escolherExercicio: (exerciseId: string) => void;
  /** Toda tela que grava avisa por aqui, e as três abas se atualizam juntas. */
  avisarMudanca: () => void;
};

const ContextoDoApp = createContext<Contexto | null>(null);

type Sincronizacao = {
  estado: EstadoDaSincronizacao;
  /** O toque no ícone: não espera o próximo envio automático. */
  agora: () => void;
};

/**
 * Separado do contexto do app porque muda sozinho, segundos depois de cada série. Junto,
 * redesenharia as três abas enquanto ele já está ajustando o peso da próxima.
 */
const ContextoDaSincronizacao = createContext<Sincronizacao | null>(null);

/** Abre no exercício por fazer. Com tudo feito, no primeiro da lista. */
function exercicioInicial(treino: TreinoDoDia): string | null {
  const porFazer = proximoIncompleto(treino.exercicios, null);
  if (porFazer !== undefined) {
    return porFazer.exerciseId;
  }
  if (treino.exercicios.length > 0) {
    return treino.exercicios[0].exerciseId;
  }
  return null;
}

function abrirTreino(banco: Banco, routineId: string): Escolha {
  return { routineId, exerciseId: exercicioInicial(treinoDoDia(banco, routineId, new Date())) };
}

function escolherAoAbrir(banco: Banco): Escolha {
  return abrirTreino(banco, treinoOuPrimeiro(banco, treinoEmAndamento(banco, new Date())));
}

/**
 * Só troca se o treino aberto não existe mais, excluído aqui ou em outro aparelho. Se foi
 * o exercício, acharExercicio resolve.
 */
function conferirEscolha(banco: Banco, atual: Escolha): Escolha {
  const routineId = treinoOuPrimeiro(banco, atual.routineId);
  if (routineId === atual.routineId) {
    return atual;
  }

  return abrirTreino(banco, routineId);
}

function acharExercicio(banco: Banco, treino: TreinoDoDia, exerciseId: string | null): ExercicioDoDia | undefined {
  if (exerciseId === null) {
    return treino.exercicios[0];
  }

  const doTreino = treino.exercicios.find((exercicio) => exercicio.exerciseId === exerciseId);
  if (doTreino !== undefined) {
    return doTreino;
  }

  return exercicioAvulso(banco, exerciseId, treino.sessionId) ?? treino.exercicios[0];
}

function lerFotos(banco: Banco): Record<string, string> {
  const enderecos: Record<string, string> = {};
  for (const [exerciseId, arquivo] of Object.entries(fotosDosExercicios(banco))) {
    enderecos[exerciseId] = enderecoDaFoto(arquivo);
  }
  return enderecos;
}

function useReduzirMovimento(): boolean {
  const [reduzir, setReduzir] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduzir);
    const inscricao = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduzir);
    return () => inscricao.remove();
  }, []);

  return reduzir;
}

/**
 * O que as três abas dividem: o treino e o exercício escolhidos, e os números de
 * hoje. O banco é a única fonte: nada daqui guarda cópia de série, só relê quando
 * alguém grava.
 */
export function ProvedorDoApp({ banco, children }: { banco: Banco; children: ReactNode }) {
  const [versao, setVersao] = useState(0);
  const [escolha, setEscolha] = useState<Escolha>(() => escolherAoAbrir(banco));
  const reduzirMovimento = useReduzirMovimento();

  // Só relê. Se passasse por avisarMudanca, cada recebimento agendaria outro envio, sem fim.
  // Semeia antes porque o servidor ainda pode guardar os treinos prontos de uma versão
  // anterior: eles saem aqui, e a exclusão sobe no envio que vem logo depois.
  const aoReceber = useCallback(() => {
    semear(banco);
    setEscolha((atual) => conferirEscolha(banco, atual));
    setVersao((atual) => atual + 1);
  }, [banco]);
  const { estado, agora, depoisDeGravar } = useSincronizacao(banco, aoReceber);
  const sincronizacao = useMemo<Sincronizacao>(() => ({ estado, agora }), [estado, agora]);

  // Voltar ao app pode ser outro dia, e aí a sessão de hoje já é outra.
  useEffect(() => {
    const inscricao = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') {
        setVersao((atual) => atual + 1);
      }
    });
    return () => inscricao.remove();
  }, []);

  const contexto = useMemo<Contexto>(() => {
    const treino = treinoDoDia(banco, escolha.routineId, new Date());

    return {
      banco,
      versao,
      rotinas: lerRotinas(banco),
      routineId: escolha.routineId,
      treino,
      exercicio: acharExercicio(banco, treino, escolha.exerciseId),
      fotos: lerFotos(banco),
      reduzirMovimento,
      escolherTreino: (routineId) => {
        setEscolha(abrirTreino(banco, routineId));
      },
      escolherExercicio: (exerciseId) => {
        setEscolha((atual) => ({ ...atual, exerciseId }));
      },
      avisarMudanca: () => {
        setEscolha((atual) => conferirEscolha(banco, atual));
        setVersao((atual) => atual + 1);
        depoisDeGravar();
      },
    };
  }, [banco, versao, escolha, reduzirMovimento, depoisDeGravar]);

  return (
    <ContextoDoApp.Provider value={contexto}>
      <ContextoDaSincronizacao.Provider value={sincronizacao}>{children}</ContextoDaSincronizacao.Provider>
    </ContextoDoApp.Provider>
  );
}

export function useApp(): Contexto {
  const contexto = useContext(ContextoDoApp);
  if (contexto === null) {
    throw new Error('useApp precisa estar dentro de ProvedorDoApp.');
  }
  return contexto;
}

export function useEstadoDaSincronizacao(): Sincronizacao {
  const sincronizacao = useContext(ContextoDaSincronizacao);
  if (sincronizacao === null) {
    throw new Error('useEstadoDaSincronizacao precisa estar dentro de ProvedorDoApp.');
  }
  return sincronizacao;
}
