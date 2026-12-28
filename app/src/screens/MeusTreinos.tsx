import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../contexto';
import { situacaoDoTreino, treinosSalvos, type TreinoSalvo } from '../db/treinosSalvos';
import { cores, MARGEM, textos, useLargura } from '../tema';
import { Botao } from './Botao';
import { Icone } from './Icone';
import { ImagemDoExercicio } from './ImagemDoExercicio';

type Props = {
  aoAbrir: (routineId: string) => void;
  aoCriar: () => void;
};

const MINIATURAS = 5;
const VAO_DAS_MINIATURAS = 8;
const LADO_MAXIMO = 50;

/** Remada curvada, supino reto e agachamento frontal, com ids do catálogo. */
const DESENHOS_DO_CONVITE = [
  { exerciseId: '22db6eb2-4b46-5d9c-acdb-2085f9581f11', lado: 88 },
  { exerciseId: 'c1ea3602-a557-5239-9356-f1abacae47d4', lado: 108 },
  { exerciseId: '8228d953-b136-554a-8966-7070451b35f4', lado: 88 },
];

/** A home: os treinos que ele montou, e o botão de montar outro sempre à mão. */
export function MeusTreinos({ aoAbrir, aoCriar }: Props) {
  const { banco, versao } = useApp();
  const insets = useSafeAreaInsets();
  const topo = Math.max(insets.top + 8, 22);

  // A versão também muda quando o app volta para a frente, e aí "hoje" pode ser outro dia.
  const { treinos, agora } = useMemo(() => {
    const hora = new Date();
    return { treinos: treinosSalvos(banco, hora), agora: hora };
  }, [banco, versao]);

  return (
    <View style={[estilos.tela, { paddingTop: topo }]}>
      <Text role="heading" style={[textos.titulo, estilos.titulo]}>
        Meus treinos
      </Text>

      {treinos.length === 0 && <Convite />}
      {treinos.length > 0 && (
        <FlatList
          data={treinos}
          keyExtractor={(treino) => treino.id}
          showsVerticalScrollIndicator={false}
          style={estilos.lista}
          contentContainerStyle={estilos.conteudoDaLista}
          renderItem={({ item }) => (
            <CartaoDoTreino
              treino={item}
              situacao={situacaoDoTreino(item, agora)}
              aoTocar={() => aoAbrir(item.id)}
            />
          )}
        />
      )}

      <View style={estilos.rodape}>
        <Botao laranja aoTocar={aoCriar}>
          <View style={estilos.criar}>
            <Icone nome="mais" tamanho={20} cor={cores.textoSobreLaranja} traco={3.2} />
            <Text style={[textos.botao, estilos.sobreLaranja]}>Criar treino</Text>
          </View>
        </Botao>
      </View>
    </View>
  );
}

function Convite() {
  return (
    <View style={estilos.convite}>
      <View style={estilos.desenhos}>
        {DESENHOS_DO_CONVITE.map(({ exerciseId, lado }) => (
          <ImagemDoExercicio key={exerciseId} exerciseId={exerciseId} largura={lado} altura={lado} semConvite />
        ))}
      </View>
      <Text style={estilos.tituloDoConvite}>Monte o seu primeiro treino</Text>
      <Text style={[textos.frase, estilos.fraseDoConvite]}>
        Dê um nome, escolha os exercícios e ele fica salvo aqui.
      </Text>
    </View>
  );
}

function CartaoDoTreino({
  treino,
  situacao,
  aoTocar,
}: {
  treino: TreinoSalvo;
  situacao: string;
  aoTocar: () => void;
}) {
  let leitura = `${treino.nome}, ${situacao}`;
  if (treino.emAndamento) {
    leitura = `${leitura}. Continuar`;
  }

  return (
    <Pressable
      role="button"
      aria-label={leitura}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.cartao,
        pressed && estilos.apertado,
        treino.emAndamento && estilos.emAndamento,
      ]}
    >
      <View style={estilos.linha}>
        <View style={estilos.nomes}>
          <Text style={estilos.nome}>{treino.nome}</Text>
          <Text style={[textos.apoio, estilos.apoio]}>{situacao}</Text>
        </View>
        {treino.emAndamento && <Text style={estilos.continuar}>Continuar</Text>}
      </View>
      <Miniaturas exerciseIds={treino.exerciseIds} />
    </Pressable>
  );
}

function Miniaturas({ exerciseIds }: { exerciseIds: string[] }) {
  const largura = useLargura();
  const espaco = largura - 2 * MARGEM - 2 * (estilos.cartao.padding + estilos.cartao.borderWidth);
  const lado = Math.min(LADO_MAXIMO, (espaco - (MINIATURAS - 1) * VAO_DAS_MINIATURAS) / MINIATURAS);

  // A última vaga só vira contagem quando sobra mais de um: "+1" ocuparia o lugar dele.
  let visiveis = exerciseIds;
  if (exerciseIds.length > MINIATURAS) {
    visiveis = exerciseIds.slice(0, MINIATURAS - 1);
  }
  const resto = exerciseIds.length - visiveis.length;

  return (
    <View style={estilos.miniaturas}>
      {visiveis.map((exerciseId) => (
        <ImagemDoExercicio key={exerciseId} exerciseId={exerciseId} largura={lado} altura={lado} semConvite />
      ))}
      {resto > 0 && (
        <View style={[estilos.resto, { width: lado, height: lado }]}>
          <Text style={estilos.textoDoResto} maxFontSizeMultiplier={1.2}>
            +{resto}
          </Text>
        </View>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  titulo: { marginHorizontal: MARGEM },
  lista: { flex: 1, marginTop: 13 },
  conteudoDaLista: { gap: 11, paddingTop: 3, paddingBottom: 14, paddingHorizontal: MARGEM },

  // A borda existe sempre, na cor do cartão: assim começar o treino não empurra o conteúdo.
  cartao: {
    padding: 13,
    borderWidth: 2.5,
    borderColor: cores.cartao,
    borderRadius: 20,
    backgroundColor: cores.cartao,
  },
  apertado: { backgroundColor: cores.controle, borderColor: cores.controle },
  emAndamento: { borderColor: cores.laranja },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nomes: { flex: 1 },
  nome: { fontFamily: 'Rubik_600SemiBold', fontSize: 18, lineHeight: 22, color: cores.texto },
  apoio: { marginTop: 4 },
  continuar: { fontFamily: 'Rubik_700Bold', fontSize: 15, lineHeight: 19, color: cores.laranja },

  miniaturas: { flexDirection: 'row', gap: VAO_DAS_MINIATURAS, marginTop: 12 },
  resto: { alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: cores.controle },
  textoDoResto: {
    fontFamily: 'Rubik_600SemiBold',
    fontSize: 15,
    lineHeight: 19,
    color: cores.textoDoControle,
  },

  convite: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: MARGEM },
  desenhos: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 26 },
  tituloDoConvite: {
    fontFamily: 'Rubik_700Bold',
    fontSize: 20,
    lineHeight: 24,
    textAlign: 'center',
    color: cores.texto,
  },
  fraseDoConvite: { maxWidth: 270, marginTop: 8, textAlign: 'center' },

  rodape: { paddingTop: 10, paddingBottom: 15, paddingHorizontal: MARGEM },
  criar: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sobreLaranja: { color: cores.textoSobreLaranja },
});
