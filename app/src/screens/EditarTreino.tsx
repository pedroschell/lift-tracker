import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../contexto';
import { ajustarReps } from '../db/carga';
import { novoIdDoDispositivo } from '../db/id';
import { todosOsExercicios } from '../db/queries';
import { REPS_PADRAO, SERIES_PADRAO } from '../db/sessaoDoDia';
import {
  ajustarSeries,
  excluirTreino,
  itensDoTreino,
  salvarTreino,
  type ItemDoTreinoNovo,
  type ResultadoDoTreino,
} from '../db/treino';
import { cores, LARGURA_MAXIMA, MARGEM, textos } from '../tema';
import { Botao } from './Botao';
import { EscolherExercicios } from './EscolherExercicios';
import { Icone, type NomeDoIcone } from './Icone';
import { ImagemDoExercicio } from './ImagemDoExercicio';
import { Topo } from './Topo';
import { useRepeticao } from './useRepeticao';

type Props = {
  /** Nulo para criar um treino novo. */
  treinoId: string | null;
  aoSalvar: (id: string) => void;
  /** Saiu sem salvar, ou excluiu o treino. */
  aoFechar: () => void;
};

type Pergunta = 'sair' | 'excluir';

/** Criar e editar são a mesma tela. Nada vai para o banco antes de "Salvar treino". */
export function EditarTreino({ treinoId, aoSalvar, aoFechar }: Props) {
  const { banco, versao, rotinas, reduzirMovimento, avisarMudanca } = useApp();
  const insets = useSafeAreaInsets();
  const [inicial] = useState(() => {
    if (treinoId === null) {
      return { nome: '', itens: [] };
    }
    const nome = rotinas.find((rotina) => rotina.id === treinoId)?.name ?? '';
    return { nome, itens: itensDoTreino(banco, treinoId) };
  });
  const [nome, setNome] = useState(inicial.nome);
  const [itens, setItens] = useState<ItemDoTreinoNovo[]>(inicial.itens);
  const [nomeComFoco, setNomeComFoco] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const [pergunta, setPergunta] = useState<Pergunta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const nomes = useMemo(() => {
    const porId: Record<string, string> = {};
    for (const exercicio of todosOsExercicios(banco)) {
      porId[exercicio.exerciseId] = exercicio.name;
    }
    return porId;
  }, [banco, versao]);

  const mudou = nome !== inicial.nome || JSON.stringify(itens) !== JSON.stringify(inicial.itens);

  let titulo = 'Editar treino';
  if (treinoId === null) {
    titulo = 'Criar treino';
  }

  let animacao: 'slide' | 'none' = 'slide';
  if (reduzirMovimento) {
    animacao = 'none';
  }

  // No Android a janela já encolhe sozinha quando o teclado abre.
  let comportamento: 'padding' | undefined = undefined;
  if (Platform.OS === 'ios') {
    comportamento = 'padding';
  }

  function voltar(): void {
    if (escolhendo) {
      setEscolhendo(false);
    } else if (pergunta !== null) {
      setPergunta(null);
    } else if (mudou) {
      setPergunta('sair');
    } else {
      aoFechar();
    }
  }

  function mudarItem(exerciseId: string, mudar: (item: ItemDoTreinoNovo) => ItemDoTreinoNovo): void {
    setItens((atuais) =>
      atuais.map((item) => {
        if (item.exerciseId === exerciseId) {
          return mudar(item);
        }
        return item;
      }),
    );
  }

  function tirar(exerciseId: string): void {
    setItens((atuais) => atuais.filter((item) => item.exerciseId !== exerciseId));
  }

  /** Quem já estava fica com a ordem e o alvo que tinha; os novos entram no fim. */
  function usarEscolhidos(escolhidos: string[]): void {
    const novos: ItemDoTreinoNovo[] = [];
    for (const exerciseId of escolhidos) {
      const atual = itens.find((item) => item.exerciseId === exerciseId);
      novos.push(atual ?? { exerciseId, series: SERIES_PADRAO, reps: REPS_PADRAO });
    }

    setItens(novos);
    setErro(null);
    setEscolhendo(false);
  }

  function salvar(): void {
    let resultado: ResultadoDoTreino;
    try {
      resultado = salvarTreino(banco, { id: treinoId, nome, itens }, novoIdDoDispositivo, new Date());
    } catch {
      setErro('Não deu para salvar. Tente de novo.');
      return;
    }

    if (resultado.ok === false) {
      setErro(resultado.motivo);
      return;
    }
    avisarMudanca();
    aoSalvar(resultado.id);
  }

  function excluir(id: string): void {
    try {
      excluirTreino(banco, id, new Date());
    } catch {
      setPergunta(null);
      setErro('Não deu para excluir. Tente de novo.');
      return;
    }
    avisarMudanca();
    aoFechar();
  }

  return (
    <Modal visible animationType={animacao} onRequestClose={voltar}>
      <KeyboardAvoidingView behavior={comportamento} style={estilos.tela}>
        <View style={[estilos.moldura, { paddingTop: Math.max(insets.top + 8, 22) }]}>
          {escolhendo && (
            <EscolherExercicios
              jaEscolhidos={itens.map((item) => item.exerciseId)}
              aoConcluir={usarEscolhidos}
              aoVoltar={voltar}
            />
          )}

          {escolhendo === false && (
            <>
              <View style={estilos.lateral}>
                <Topo titulo={titulo} aoVoltar={voltar} />
              </View>

              <ScrollView
                style={estilos.formulario}
                contentContainerStyle={estilos.campos}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <TextInput
                  value={nome}
                  onChangeText={(texto) => {
                    setNome(texto);
                    setErro(null);
                  }}
                  aria-label="Nome do treino"
                  placeholder="Nome do treino"
                  placeholderTextColor={cores.textoFraco}
                  maxLength={40}
                  autoCapitalize="sentences"
                  returnKeyType="done"
                  onFocus={() => setNomeComFoco(true)}
                  onBlur={() => setNomeComFoco(false)}
                  style={[estilos.nome, nomeComFoco && estilos.nomeComFoco]}
                />

                {itens.map((item) => (
                  <Item
                    key={item.exerciseId}
                    item={item}
                    nome={nomes[item.exerciseId] ?? 'Exercício'}
                    aoMudar={(mudar) => mudarItem(item.exerciseId, mudar)}
                    aoTirar={() => tirar(item.exerciseId)}
                  />
                ))}

                <Pressable
                  role="button"
                  onPress={() => setEscolhendo(true)}
                  style={({ pressed }) => [estilos.adicionar, pressed && estilos.apertado]}
                >
                  <Icone nome="mais" tamanho={18} cor={cores.texto} traco={3.2} />
                  <Text style={textos.exercicio}>Adicionar exercícios</Text>
                </Pressable>

                {treinoId !== null && (
                  <Pressable role="button" onPress={() => setPergunta('excluir')} style={estilos.excluir}>
                    <Text style={estilos.textoDeExcluir}>Excluir treino</Text>
                  </Pressable>
                )}
              </ScrollView>

              <View style={[estilos.rodape, { paddingBottom: 15 + insets.bottom }]}>
                {erro !== null && pergunta === null && (
                  <Text role="alert" style={[textos.exercicio, estilos.aviso]}>
                    {erro}
                  </Text>
                )}

                {pergunta === null && (
                  <Botao laranja aoTocar={salvar}>
                    <Text style={[textos.botao, estilos.sobreLaranja]}>Salvar treino</Text>
                  </Botao>
                )}
                {pergunta === 'sair' && (
                  <Confirmacao
                    aviso="As mudanças ainda não foram salvas"
                    ficar="Ficar"
                    confirmar="Sair sem salvar"
                    aoFicar={() => setPergunta(null)}
                    aoConfirmar={aoFechar}
                  />
                )}
                {pergunta === 'excluir' && treinoId !== null && (
                  <Confirmacao
                    aviso="As séries que você já fez continuam na Evolução"
                    ficar="Manter"
                    confirmar="Excluir treino"
                    aoFicar={() => setPergunta(null)}
                    aoConfirmar={() => excluir(treinoId)}
                  />
                )}
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Confirmacao({
  aviso,
  ficar,
  confirmar,
  aoFicar,
  aoConfirmar,
}: {
  aviso: string;
  ficar: string;
  confirmar: string;
  aoFicar: () => void;
  aoConfirmar: () => void;
}) {
  return (
    <>
      <Text role="alert" style={[textos.apoio, estilos.aviso]}>
        {aviso}
      </Text>
      <View style={estilos.escolhas}>
        <Botao aoTocar={aoFicar} estilo={estilos.ficar}>
          <Text style={textos.botao}>{ficar}</Text>
        </Botao>
        <Botao laranja aoTocar={aoConfirmar} estilo={estilos.confirmar}>
          <Text style={[textos.botao, estilos.sobreLaranja]}>{confirmar}</Text>
        </Botao>
      </View>
    </>
  );
}

function Item({
  item,
  nome,
  aoMudar,
  aoTirar,
}: {
  item: ItemDoTreinoNovo;
  nome: string;
  aoMudar: (mudar: (item: ItemDoTreinoNovo) => ItemDoTreinoNovo) => void;
  aoTirar: () => void;
}) {
  let unidadeDasSeries = 'séries';
  if (item.series === 1) {
    unidadeDasSeries = 'série';
  }

  return (
    <View style={estilos.item}>
      <View style={estilos.linhaDoItem}>
        <ImagemDoExercicio exerciseId={item.exerciseId} largura={56} altura={56} semConvite />
        <Text style={[textos.exercicio, estilos.nomeDoItem]}>{nome}</Text>
        <Pressable role="button" aria-label={`Tirar ${nome}`} onPress={aoTirar} style={estilos.tirar}>
          <Icone nome="fechar" tamanho={20} cor={cores.textoFraco} />
        </Pressable>
      </View>

      <View style={estilos.alvos}>
        <Alvo
          valor={item.series}
          unidade={unidadeDasSeries}
          rotulo={`séries de ${nome}`}
          aoMudar={(direcao) => aoMudar((atual) => ({ ...atual, series: ajustarSeries(atual.series, direcao) }))}
        />
        <Alvo
          valor={item.reps}
          unidade="reps"
          rotulo={`repetições de ${nome}`}
          aoMudar={(direcao) => aoMudar((atual) => ({ ...atual, reps: ajustarReps(atual.reps, direcao) }))}
        />
      </View>
    </View>
  );
}

function Alvo({
  valor,
  unidade,
  rotulo,
  aoMudar,
}: {
  valor: number;
  unidade: string;
  rotulo: string;
  aoMudar: (direcao: 1 | -1) => void;
}) {
  return (
    <View style={estilos.alvo}>
      <BotaoDoAlvo icone="menos" rotulo={`Menos ${rotulo}`} aoMudar={() => aoMudar(-1)} />
      <Text style={estilos.unidade} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        <Text style={estilos.valor}>{valor}</Text> {unidade}
      </Text>
      <BotaoDoAlvo icone="mais" rotulo={`Mais ${rotulo}`} aoMudar={() => aoMudar(1)} />
    </View>
  );
}

function BotaoDoAlvo({ icone, rotulo, aoMudar }: { icone: NomeDoIcone; rotulo: string; aoMudar: () => void }) {
  const { aoSegurar, aoSoltar } = useRepeticao(aoMudar);

  return (
    <Pressable
      role="button"
      aria-label={rotulo}
      onPress={aoMudar}
      onLongPress={aoSegurar}
      delayLongPress={400}
      onPressOut={aoSoltar}
      style={({ pressed }) => [estilos.botaoDoAlvo, pressed && estilos.botaoApertado]}
    >
      <Icone nome={icone} tamanho={18} cor={cores.texto} traco={3.2} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  moldura: { flex: 1, width: '100%', maxWidth: LARGURA_MAXIMA, alignSelf: 'center' },
  lateral: { marginHorizontal: MARGEM },

  formulario: { flex: 1, marginTop: 13 },
  campos: { gap: 10, paddingTop: 3, paddingBottom: 20, paddingHorizontal: MARGEM },
  nome: {
    minHeight: 52,
    marginBottom: 2,
    paddingHorizontal: 13.5,
    paddingVertical: 0,
    // A borda existe sempre, na cor do campo: assim ganhar o foco não empurra o texto.
    borderWidth: 2.5,
    borderColor: cores.controle,
    borderRadius: 14,
    outlineStyle: 'solid',
    outlineWidth: 0,
    backgroundColor: cores.controle,
    fontFamily: 'Rubik_500Medium',
    fontSize: 16,
    color: cores.texto,
  },
  nomeComFoco: { borderColor: cores.laranja },

  item: { gap: 9, padding: 8, borderRadius: 20, backgroundColor: cores.cartao },
  linhaDoItem: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nomeDoItem: { flex: 1 },
  tirar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  alvos: { flexDirection: 'row', gap: 8 },
  alvo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 13,
    backgroundColor: cores.controle,
  },
  botaoDoAlvo: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  botaoApertado: { backgroundColor: cores.inativo },
  unidade: {
    flex: 1,
    fontFamily: 'Rubik_400Regular',
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    color: cores.textoFraco,
  },
  valor: { fontFamily: 'Rubik_700Bold', fontSize: 16, color: cores.texto },

  adicionar: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: cores.inativo,
    borderRadius: 18,
  },
  apertado: { backgroundColor: cores.cartao },
  excluir: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  textoDeExcluir: { fontFamily: 'Rubik_600SemiBold', fontSize: 16, lineHeight: 20, color: cores.textoFraco },

  rodape: { gap: 12, paddingTop: 10, paddingHorizontal: MARGEM },
  aviso: { textAlign: 'center' },
  escolhas: { flexDirection: 'row', gap: 10 },
  ficar: { flex: 1 },
  confirmar: { flex: 2 },
  sobreLaranja: { color: cores.textoSobreLaranja },
});
