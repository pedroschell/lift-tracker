import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../contexto';
import { todosOsExercicios, type Exercicio } from '../db/queries';
import { buscarExercicios } from '../db/treino';
import { cores, MARGEM, textos } from '../tema';
import { Botao } from './Botao';
import { CriarExercicio, GRUPOS, type ExercicioCriado } from './CriarExercicio';
import { Icone } from './Icone';
import { ImagemDoExercicio } from './ImagemDoExercicio';
import { Topo } from './Topo';

type Props = {
  jaEscolhidos: string[];
  /** Recebe todos os marcados, na ordem em que entram no treino. */
  aoConcluir: (escolhidos: string[]) => void;
  aoVoltar: () => void;
};

/** O catálogo inteiro, para marcar vários de uma vez. Voltar pela setinha descarta a escolha. */
export function EscolherExercicios({ jaEscolhidos, aoConcluir, aoVoltar }: Props) {
  const { banco, versao, avisarMudanca } = useApp();
  const insets = useSafeAreaInsets();
  const [escolhidos, setEscolhidos] = useState(jaEscolhidos);
  const [busca, setBusca] = useState('');
  const [grupo, setGrupo] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  const catalogo = useMemo(() => todosOsExercicios(banco), [banco, versao]);

  let lista = buscarExercicios(catalogo, busca);
  if (grupo !== null) {
    lista = lista.filter((exercicio) => exercicio.muscleGroup === grupo);
  }

  const novos = escolhidos.filter((exerciseId) => jaEscolhidos.includes(exerciseId) === false).length;
  let textoDoBotao = 'Concluir';
  if (novos === 1) {
    textoDoBotao = 'Adicionar 1 exercício';
  } else if (novos > 1) {
    textoDoBotao = `Adicionar ${novos} exercícios`;
  }

  function marcarOuDesmarcar(exerciseId: string): void {
    setEscolhidos((atuais) => {
      if (atuais.includes(exerciseId)) {
        return atuais.filter((outro) => outro !== exerciseId);
      }
      return [...atuais, exerciseId];
    });
  }

  function fecharCriacao(criado: ExercicioCriado | null): void {
    setCriando(false);
    if (criado !== null) {
      avisarMudanca();
      // Quem cria um exercício aqui quer ele no treino. O nome na busca o mostra já marcado.
      setEscolhidos((atuais) => [...atuais, criado.id]);
      setGrupo(null);
      setBusca(criado.nome);
    }
  }

  return (
    <>
      <View style={estilos.lateral}>
        <Topo titulo="Exercícios" aoVoltar={aoVoltar} />
        <Busca texto={busca} aoMudar={setBusca} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={estilos.filaDeGrupos}
        contentContainerStyle={estilos.grupos}
      >
        <Grupo nome="Todos" escolhido={grupo === null} aoTocar={() => setGrupo(null)} />
        {GRUPOS.map((nome) => (
          <Grupo key={nome} nome={nome} escolhido={grupo === nome} aoTocar={() => setGrupo(nome)} />
        ))}
      </ScrollView>

      <FlatList
        // Trocar de grupo recomeça a lista do topo.
        key={grupo}
        data={lista}
        extraData={escolhidos}
        keyExtractor={(item) => item.exerciseId}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        style={estilos.lista}
        contentContainerStyle={estilos.conteudoDaLista}
        renderItem={({ item }) => (
          <Linha
            exercicio={item}
            marcado={escolhidos.includes(item.exerciseId)}
            aoTocar={() => marcarOuDesmarcar(item.exerciseId)}
          />
        )}
        ListEmptyComponent={<Text style={[textos.frase, estilos.vazia]}>Nenhum exercício encontrado</Text>}
        ListFooterComponent={
          <View style={estilos.fim}>
            <Botao aoTocar={() => setCriando(true)}>
              <Text style={textos.botao}>Criar exercício</Text>
            </Botao>
            <Text style={[textos.apoio, estilos.creditos]}>Desenhos: Everkinetic, CC BY-SA 3.0</Text>
          </View>
        }
      />

      <View style={[estilos.rodape, { paddingBottom: 15 + insets.bottom }]}>
        <Botao laranja aoTocar={() => aoConcluir(escolhidos)}>
          <Text style={[textos.botao, estilos.sobreLaranja]}>{textoDoBotao}</Text>
        </Botao>
      </View>

      {criando && <CriarExercicio nomeInicial={busca} aoFechar={fecharCriacao} />}
    </>
  );
}

function Busca({ texto, aoMudar }: { texto: string; aoMudar: (texto: string) => void }) {
  const [comFoco, setComFoco] = useState(false);

  return (
    <View style={estilos.busca}>
      <TextInput
        value={texto}
        onChangeText={aoMudar}
        placeholder="Buscar exercício"
        placeholderTextColor={cores.textoFraco}
        aria-label="Buscar exercício"
        autoCorrect={false}
        returnKeyType="search"
        onFocus={() => setComFoco(true)}
        onBlur={() => setComFoco(false)}
        style={[estilos.campo, comFoco && estilos.campoComFoco]}
      />
      {texto !== '' && (
        <Pressable role="button" aria-label="Limpar busca" onPress={() => aoMudar('')} style={estilos.limpar}>
          <Icone nome="fechar" tamanho={20} cor={cores.textoFraco} />
        </Pressable>
      )}
    </View>
  );
}

function Grupo({ nome, escolhido, aoTocar }: { nome: string; escolhido: boolean; aoTocar: () => void }) {
  return (
    <Botao papel="tab" escolhido={escolhido} aoTocar={aoTocar} altura={40} raio={13} relevo={4}>
      <Text style={[estilos.textoDoGrupo, escolhido && estilos.sobreLaranja]} maxFontSizeMultiplier={1.3}>
        {nome}
      </Text>
    </Botao>
  );
}

function Linha({
  exercicio,
  marcado,
  aoTocar,
}: {
  exercicio: Exercicio;
  marcado: boolean;
  aoTocar: () => void;
}) {
  return (
    <Pressable
      role="checkbox"
      aria-label={`${exercicio.name}, ${exercicio.muscleGroup ?? ''}`}
      aria-checked={marcado}
      onPress={aoTocar}
      style={({ pressed }) => [estilos.cartao, pressed && estilos.apertado]}
    >
      <ImagemDoExercicio exerciseId={exercicio.exerciseId} largura={72} altura={72} semConvite />
      <View style={estilos.nomes}>
        <Text style={textos.exercicio}>{exercicio.name}</Text>
        <Text style={[textos.apoio, estilos.apoio]}>{exercicio.muscleGroup}</Text>
      </View>
      <View style={[estilos.marca, marcado && estilos.marcaFeita]}>
        {marcado && <Icone nome="feito" tamanho={22} cor={cores.textoSobreLaranja} traco={3.4} />}
        {marcado === false && <Icone nome="mais" tamanho={20} cor={cores.texto} traco={3.2} />}
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  lateral: { marginHorizontal: MARGEM },

  busca: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    marginTop: 16,
    borderRadius: 14,
    backgroundColor: cores.controle,
  },
  campo: {
    flex: 1,
    alignSelf: 'stretch',
    paddingHorizontal: 13.5,
    paddingVertical: 0,
    // A borda existe sempre, na cor do campo: assim ganhar o foco não empurra o texto.
    borderWidth: 2.5,
    borderColor: cores.controle,
    borderRadius: 14,
    // Na web o navegador põe um anel próprio, com cor de fora da identidade. O estilo vai
    // junto porque o do navegador ignora a largura.
    outlineStyle: 'solid',
    outlineWidth: 0,
    fontFamily: 'Rubik_500Medium',
    fontSize: 16,
    color: cores.texto,
  },
  campoComFoco: { borderColor: cores.laranja },
  limpar: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },

  filaDeGrupos: { flexGrow: 0, marginTop: 10 },
  grupos: { gap: 7, paddingHorizontal: MARGEM },
  textoDoGrupo: {
    paddingHorizontal: 6,
    fontFamily: 'Rubik_600SemiBold',
    fontSize: 15,
    lineHeight: 19,
    color: cores.textoDoControle,
  },

  lista: { flex: 1, marginTop: 7 },
  conteudoDaLista: { gap: 9, paddingTop: 3, paddingBottom: 14, paddingHorizontal: MARGEM },
  vazia: { paddingVertical: 10 },
  fim: { gap: 14, marginTop: 6 },
  creditos: { textAlign: 'center' },

  cartao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 8,
    borderRadius: 20,
    backgroundColor: cores.cartao,
  },
  apertado: { backgroundColor: cores.controle },
  nomes: { flex: 1 },
  apoio: { marginTop: 4 },
  marca: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cores.inativo,
  },
  marcaFeita: { backgroundColor: cores.laranja },

  rodape: { paddingTop: 10, paddingHorizontal: MARGEM },
  sobreLaranja: { color: cores.textoSobreLaranja },
});
