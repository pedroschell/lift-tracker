import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, voltarDaAba, type Abas } from '../contexto';
import { evolucaoDoExercicio, exerciciosComHistorico } from '../db/evolucao';
import type { Exercicio } from '../db/queries';
import { formatarSerie } from '../db/serie';
import { cores, MARGEM, textos, useLargura } from '../tema';
import { GraficoDeEvolucao } from './GraficoDeEvolucao';
import { ImagemDoExercicio } from './ImagemDoExercicio';
import { Topo } from './Topo';

export function Evolucao({ navigation }: BottomTabScreenProps<Abas, 'Evolucao'>) {
  const { banco, versao, treino, exercicio } = useApp();
  const insets = useSafeAreaInsets();
  const topo = Math.max(insets.top + 8, 22);

  // Os do treino primeiro, na ordem dele. Depois o que tem histórico e não está no treino.
  const historico = useMemo(() => exerciciosComHistorico(banco), [banco, versao]);
  const exercicios: Exercicio[] = [...treino.exercicios];
  for (const antigo of historico) {
    if (exercicios.some((outro) => outro.exerciseId === antigo.exerciseId) === false) {
      exercicios.push(antigo);
    }
  }

  const escolhido: Exercicio | undefined = exercicio ?? exercicios[0];
  let titulo = 'Evolução';
  if (escolhido !== undefined) {
    titulo = escolhido.name;
  }

  return (
    <ScrollView
      style={estilos.tela}
      contentContainerStyle={[estilos.conteudo, { paddingTop: topo }]}
      showsVerticalScrollIndicator={false}
      alwaysBounceVertical={false}
    >
      <Topo titulo={titulo} aoVoltar={() => voltarDaAba(navigation)} />
      {escolhido === undefined && (
        <View style={estilos.semGrafico}>
          <Text style={[textos.frase, estilos.convite]}>Conclua uma série e a evolução aparece aqui</Text>
        </View>
      )}
      {escolhido !== undefined && <EvolucaoDoExercicio exercicio={escolhido} exercicios={exercicios} />}
    </ScrollView>
  );
}

function EvolucaoDoExercicio({ exercicio, exercicios }: { exercicio: Exercicio; exercicios: Exercicio[] }) {
  const { banco, versao } = useApp();
  const largura = useLargura();
  const { exerciseId, name, equipment } = exercicio;

  // A versão entra na lista porque uma série nova muda o banco sem mudar o exercício.
  const evolucao = useMemo(
    () => evolucaoDoExercicio(banco, exerciseId, new Date()),
    [banco, exerciseId, versao],
  );
  const temMarca = evolucao.marcas.length > 0;
  const maisNovasPrimeiro = [...evolucao.marcas].reverse();

  // A linha existe sempre, para as miniaturas não mudarem de altura de um exercício a outro.
  let frase = evolucao.ganho;
  if (temMarca === false) {
    frase = 'Nenhuma série ainda';
  } else if (frase === null) {
    frase = 'Primeiro dia de registro';
  }

  return (
    <>
      <Text style={[textos.frase, estilos.ganho]}>{frase}</Text>

      <Miniaturas escolhido={exercicio} exercicios={exercicios} />

      {temMarca && (
        <View style={estilos.grafico}>
          <GraficoDeEvolucao nome={name} evolucao={evolucao} largura={largura - 2 * MARGEM} />
        </View>
      )}
      {temMarca === false && (
        <View style={estilos.semGrafico}>
          <Text style={[textos.frase, estilos.convite]}>Conclua uma série e a evolução aparece aqui</Text>
        </View>
      )}

      {maisNovasPrimeiro.map((marca) => {
        let dia = marca.dia;
        if (dia === 'hoje') {
          dia = 'Hoje';
        }
        return (
          <View key={marca.data.toISOString()} style={estilos.linha}>
            <Text style={estilos.dia}>{dia}</Text>
            <Text style={estilos.serie}>{formatarSerie(marca.serie, equipment)}</Text>
          </View>
        );
      })}
    </>
  );
}

const LADO_DA_MINIATURA = 56;
const CONTORNO = 3;
const PASSO = LADO_DA_MINIATURA + 2 * CONTORNO + 2;

/** Os exercícios em fila, para trocar de gráfico sem voltar à lista. */
function Miniaturas({ escolhido, exercicios }: { escolhido: Exercicio; exercicios: Exercicio[] }) {
  const { reduzirMovimento, escolherExercicio } = useApp();
  const fila = useRef<ScrollViewInstance>(null);

  const posicao = exercicios.findIndex((exercicio) => exercicio.exerciseId === escolhido.exerciseId);

  // Leva a escolhida para perto do meio: quem veio de outra aba precisa vê-la acesa.
  useEffect(() => {
    fila.current?.scrollTo({ x: posicao * PASSO - 2 * PASSO, animated: reduzirMovimento === false });
  }, [posicao, reduzirMovimento]);

  return (
    <ScrollView
      ref={fila}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={estilos.fila}
      contentContainerStyle={estilos.conteudoDaFila}
    >
      {exercicios.map((exercicio) => {
        const aceso = exercicio.exerciseId === escolhido.exerciseId;
        return (
          <Pressable
            key={exercicio.exerciseId}
            role="tab"
            aria-label={exercicio.name}
            aria-selected={aceso}
            onPress={() => escolherExercicio(exercicio.exerciseId)}
            style={[estilos.miniatura, aceso && estilos.miniaturaAcesa]}
          >
            <View style={aceso === false && estilos.apagada}>
              <ImagemDoExercicio
                exerciseId={exercicio.exerciseId}
                largura={LADO_DA_MINIATURA}
                altura={LADO_DA_MINIATURA}
                semConvite
              />
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  conteudo: { paddingHorizontal: MARGEM, paddingBottom: 16 },
  ganho: { marginTop: 6 },
  // No lugar onde o gráfico vai aparecer.
  semGrafico: { minHeight: 236, alignItems: 'center', justifyContent: 'center' },
  convite: { maxWidth: 240, textAlign: 'center' },

  fila: { flexGrow: 0, marginTop: 13, marginHorizontal: -MARGEM },
  conteudoDaFila: { gap: 2, paddingHorizontal: MARGEM - CONTORNO },
  miniatura: { padding: CONTORNO, borderRadius: 17 },
  miniaturaAcesa: { backgroundColor: cores.laranja },
  apagada: { opacity: 0.55 },

  grafico: { marginTop: 13, marginBottom: 14 },

  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: cores.linha,
  },
  dia: { fontFamily: 'Rubik_500Medium', fontSize: 16, lineHeight: 20, color: cores.texto },
  serie: { fontFamily: 'Rubik_400Regular', fontSize: 16, lineHeight: 20, color: cores.textoFraco },
});
