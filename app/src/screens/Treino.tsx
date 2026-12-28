import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { useApp, type Abas } from '../contexto';
import { EditarTreino } from './EditarTreino';
import { MeusTreinos } from './MeusTreinos';
import { TreinoAberto } from './TreinoAberto';

/** O treino na tela de edição. Sem id, é um treino novo. */
type Edicao = { id: string | null };

/** A primeira aba: a home com os treinos salvos e, por dentro dela, o treino aberto. */
export function Treino({ navigation }: BottomTabScreenProps<Abas, 'Treino'>) {
  const { rotinas, routineId, escolherTreino, escolherExercicio } = useApp();
  const [idAberto, setIdAberto] = useState<string | null>(null);
  const [edicao, setEdicao] = useState<Edicao | null>(null);

  // Se o treino aberto foi excluído em outro aparelho, o contexto já passou para outro.
  // Mostrar esse outro sem ele ter escolhido confundiria: volta para a home.
  let aberto = undefined;
  if (idAberto === routineId) {
    aberto = rotinas.find((rotina) => rotina.id === idAberto);
  }
  const naHome = aberto === undefined;

  // O botão voltar do Android faz o mesmo que a setinha. Na home ele sai do app, em vez de
  // passear pelas abas que ficaram para trás.
  useFocusEffect(
    useCallback(() => {
      const inscricao = BackHandler.addEventListener('hardwareBackPress', () => {
        if (naHome) {
          BackHandler.exitApp();
        } else {
          setIdAberto(null);
        }
        return true;
      });
      return () => inscricao.remove();
    }, [naHome]),
  );

  // Tocar na aba em que já está leva ao começo dela, como nos outros aplicativos.
  useEffect(() => {
    return navigation.addListener('tabPress', () => {
      if (navigation.isFocused()) {
        setIdAberto(null);
      }
    });
  }, [navigation]);

  function abrir(id: string): void {
    // Reabrir o mesmo treino não pode trocar o exercício em que ele está.
    if (id !== routineId) {
      escolherTreino(id);
    }
    setIdAberto(id);
  }

  function abrirCarga(exerciseId: string): void {
    escolherExercicio(exerciseId);
    navigation.navigate('Carga');
  }

  function aoSalvar(id: string): void {
    // O exercício em que ele estava pode ter saído do treino.
    if (id === routineId) {
      escolherTreino(id);
    }
    setEdicao(null);
  }

  return (
    <>
      {aberto === undefined && <MeusTreinos aoAbrir={abrir} aoCriar={() => setEdicao({ id: null })} />}
      {aberto !== undefined && (
        <TreinoAberto
          // Outro treino começa a lista do topo.
          key={aberto.id}
          nome={aberto.name}
          aoVoltar={() => setIdAberto(null)}
          aoEditar={() => setEdicao({ id: routineId })}
          aoAbrirCarga={abrirCarga}
        />
      )}

      {edicao !== null && (
        <EditarTreino treinoId={edicao.id} aoSalvar={aoSalvar} aoFechar={() => setEdicao(null)} />
      )}
    </>
  );
}
