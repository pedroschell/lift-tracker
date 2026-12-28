import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../contexto';
import { formatarSerie } from '../db/serie';
import type { ExercicioDoDia } from '../db/sessaoDoDia';
import { cores, MARGEM, textos } from '../tema';
import { ImagemDoExercicio, useTemImagem } from './ImagemDoExercicio';
import { BotaoDeIcone, Topo } from './Topo';
import { TrocarFoto } from './TrocarFoto';

type Props = {
  nome: string;
  aoVoltar: () => void;
  aoEditar: () => void;
  aoAbrirCarga: (exerciseId: string) => void;
};

/** Os exercícios do treino escolhido, com o que já foi feito hoje. */
export function TreinoAberto({ nome, aoVoltar, aoEditar, aoAbrirCarga }: Props) {
  const { treino, exercicio } = useApp();
  const insets = useSafeAreaInsets();
  const [semFoto, setSemFoto] = useState<ExercicioDoDia | null>(null);
  const topo = Math.max(insets.top + 8, 22);

  return (
    <View style={[estilos.tela, { paddingTop: topo }]}>
      <View style={estilos.lateral}>
        <Topo
          titulo={nome}
          aoVoltar={aoVoltar}
          acao={<BotaoDeIcone icone="editar" rotulo="Editar treino" aoTocar={aoEditar} />}
        />
      </View>

      <FlatList
        data={treino.exercicios}
        // O id do item, e não do exercício: dois aparelhos sem rede podem ter posto o mesmo.
        keyExtractor={(item, indice) => `${item.exerciseId} ${indice}`}
        showsVerticalScrollIndicator={false}
        style={estilos.lista}
        contentContainerStyle={estilos.conteudoDaLista}
        renderItem={({ item }) => (
          <Cartao
            exercicio={item}
            escolhido={item.exerciseId === exercicio?.exerciseId}
            aoAbrir={() => aoAbrirCarga(item.exerciseId)}
            aoPorFoto={() => setSemFoto(item)}
          />
        )}
        ListEmptyComponent={<Text style={textos.frase}>Este treino está sem exercícios</Text>}
      />

      {semFoto !== null && (
        <TrocarFoto exerciseId={semFoto.exerciseId} nome={semFoto.name} aoFechar={() => setSemFoto(null)} />
      )}
    </View>
  );
}

type PropsDoCartao = {
  exercicio: ExercicioDoDia;
  escolhido: boolean;
  aoAbrir: () => void;
  aoPorFoto: () => void;
};

function Cartao({ exercicio, escolhido, aoAbrir, aoPorFoto }: PropsDoCartao) {
  const temImagem = useTemImagem(exercicio.exerciseId);
  const feitas = exercicio.feitas.length;
  const completo = feitas >= exercicio.alvoDeSeries;

  let apoio = 'Primeira vez';
  if (exercicio.ultimaVez !== undefined) {
    apoio = `Última: ${formatarSerie(exercicio.ultimaVez, exercicio.equipment)}`;
  }

  let contagem = `${feitas}/${exercicio.alvoDeSeries}`;
  if (completo) {
    contagem = 'feito';
  }

  return (
    <View style={[estilos.cartao, escolhido && estilos.escolhido]}>
      {temImagem === false && (
        <Pressable role="button" aria-label={`Pôr foto em ${exercicio.name}`} onPress={aoPorFoto}>
          <ImagemDoExercicio exerciseId={exercicio.exerciseId} largura={72} altura={72} />
        </Pressable>
      )}

      <Pressable
        role="button"
        aria-label={`${exercicio.name}, ${apoio}, ${feitas} de ${exercicio.alvoDeSeries} séries feitas`}
        onPress={aoAbrir}
        style={estilos.toque}
      >
        {temImagem && <ImagemDoExercicio exerciseId={exercicio.exerciseId} largura={72} altura={72} />}
        <View style={estilos.nomes}>
          <Text style={textos.exercicio}>{exercicio.name}</Text>
          <Text style={[textos.apoio, estilos.apoio]}>{apoio}</Text>
        </View>
        <Text style={[estilos.contagem, completo && estilos.feito]}>{contagem}</Text>
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  lateral: { marginHorizontal: MARGEM },
  lista: { flex: 1, marginTop: 13 },
  conteudoDaLista: { gap: 9, paddingTop: 3, paddingBottom: 14, paddingHorizontal: MARGEM },

  // A borda existe sempre, na cor do cartão: assim escolher não empurra o conteúdo.
  cartao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 5.5,
    borderWidth: 2.5,
    borderColor: cores.cartao,
    borderRadius: 20,
    backgroundColor: cores.cartao,
  },
  escolhido: { borderColor: cores.laranja },
  toque: { flex: 1, minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 13 },
  nomes: { flex: 1 },
  apoio: { marginTop: 4 },
  contagem: {
    minWidth: 38,
    marginRight: 2,
    fontFamily: 'Rubik_700Bold',
    fontSize: 15,
    lineHeight: 19,
    textAlign: 'center',
    color: cores.textoFraco,
  },
  feito: { color: cores.laranja },
});
