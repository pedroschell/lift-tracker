import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, voltarDaAba, type Abas } from '../contexto';
import { ajustarPeso, ajustarReps, mostradorDoPeso, pesoParaGravar, sugerirCarga } from '../db/carga';
import { novoIdDoDispositivo } from '../db/id';
import { formatarSerie, formatarSerieCurta } from '../db/serie';
import { concluirSerie, desfazerUltimaSerie, proximoIncompleto, type ExercicioDoDia } from '../db/sessaoDoDia';
import { larguraDoNumero } from '../grafico';
import { ALTURA_DA_BARRA_DE_ABAS, cores, MARGEM, textos, useLargura } from '../tema';
import { Botao } from './Botao';
import { DesenhoDoEquipamento, QUADRO } from './DesenhoDoEquipamento';
import { Icone, type NomeDoIcone } from './Icone';
import { ImagemDoExercicio, useTemImagem } from './ImagemDoExercicio';
import { Voltar } from './Topo';
import { TrocarFoto } from './TrocarFoto';
import { useRepeticao } from './useRepeticao';

/**
 * Tudo que divide a altura com o desenho do equipamento, em letra de tamanho normal.
 * O desenho fica com o que sobra: em tela baixa é ele que encolhe, não os botões.
 */
const ALTURA_DO_RESTO = 459;
/** A parte dessa conta que é texto (contagem e última vez) e cresce com a letra do sistema. */
const ALTURA_DOS_TEXTOS = 40;
const ALTURA_MINIMA_DO_DESENHO = 72;
/** O vão entre "Última vez" e as séries, que ficam presas embaixo. */
const VAO_ANTES_DAS_SERIES = 56;

/** Daqui em diante o nome passaria de duas linhas e empurraria a última vez para fora da tela. */
const LETRAS_DO_NOME_COMPRIDO = 28;

const LARGURA_DO_BOTAO_DE_AJUSTE = 62;
const TAMANHO_DO_PESO = 58;

export function Carga({ navigation }: BottomTabScreenProps<Abas, 'Carga'>) {
  const { exercicio, routineId } = useApp();
  const insets = useSafeAreaInsets();

  // Sem treino não há onde gravar a série, mesmo que a Evolução mostre um exercício antigo.
  if (exercicio === undefined || routineId === '') {
    let frase = 'Este treino está sem exercícios';
    if (routineId === '') {
      frase = 'Crie um treino para registrar as cargas';
    }
    return (
      <View style={[estilos.tela, estilos.conteudo, { paddingTop: Math.max(insets.top + 8, 22) }]}>
        <Voltar aoTocar={() => voltarDaAba(navigation)} />
        <View style={estilos.semExercicio}>
          <Text style={[textos.frase, estilos.erro]}>{frase}</Text>
          <Botao laranja aoTocar={() => navigation.navigate('Treino')}>
            <Text style={[textos.botao, estilos.sobreLaranja]}>Ir para meus treinos</Text>
          </Botao>
        </View>
      </View>
    );
  }

  // A chave faz peso e repetições recomeçarem da sugestão a cada exercício.
  return (
    <CargaDoExercicio
      key={`${routineId} ${exercicio.exerciseId}`}
      exercicio={exercicio}
      aoVoltar={() => voltarDaAba(navigation)}
      aoTerminarTreino={() => navigation.navigate('Treino')}
    />
  );
}

function CargaDoExercicio({
  exercicio,
  aoVoltar,
  aoTerminarTreino,
}: {
  exercicio: ExercicioDoDia;
  aoVoltar: () => void;
  aoTerminarTreino: () => void;
}) {
  const { banco, routineId, treino, escolherExercicio, avisarMudanca } = useApp();
  const insets = useSafeAreaInsets();
  const largura = useLargura();
  const janela = useWindowDimensions();
  const [alturaDaTela, setAlturaDaTela] = useState(janela.height - ALTURA_DA_BARRA_DE_ABAS - insets.bottom);
  const [carga, setCarga] = useState(() => sugerirCarga(exercicio));
  const [desfazendo, setDesfazendo] = useState(false);
  const [trocandoFoto, setTrocandoFoto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const esperando = useRef(false);

  const topo = Math.max(insets.top + 8, 22);
  const alturaNatural = (largura * QUADRO.altura) / QUADRO.largura;
  const alturaDoResto = ALTURA_DO_RESTO + ALTURA_DOS_TEXTOS * (janela.fontScale - 1);
  const alturaQueSobra = alturaDaTela - topo - alturaDoResto;
  const alturaDoDesenho = Math.max(ALTURA_MINIMA_DO_DESENHO, Math.min(alturaNatural, alturaQueSobra));
  // Em tela alta sobra mais que esse vão. O excesso se reparte acima e abaixo do desenho,
  // antes de "Última vez" e antes das séries, em vez de virar um buraco só.
  const excesso = Math.max(0, alturaQueSobra - alturaDoDesenho - VAO_ANTES_DAS_SERIES);
  const respiro = excesso / 4;

  const nomeComprido = exercicio.name.length > LETRAS_DO_NOME_COMPRIDO;

  const feitas = exercicio.feitas.length;
  const faltaSerie = feitas < exercicio.alvoDeSeries;
  const proximo = proximoIncompleto(treino.exercicios, exercicio.exerciseId);

  let textoDoBotao = 'Treino feito';
  if (faltaSerie) {
    textoDoBotao = `Concluir série ${feitas + 1}`;
  } else if (proximo !== undefined) {
    textoDoBotao = 'Próximo exercício';
  }

  function mudarPeso(direcao: 1 | -1): void {
    setCarga((atual) => ({ ...atual, pesoKg: ajustarPeso(exercicio, atual.pesoKg, direcao) }));
  }

  function mudarReps(direcao: 1 | -1): void {
    setCarga((atual) => ({ ...atual, reps: ajustarReps(atual.reps, direcao) }));
  }

  function concluir(): void {
    try {
      concluirSerie(
        banco,
        {
          routineId,
          exerciseId: exercicio.exerciseId,
          weightKg: pesoParaGravar(exercicio, carga.pesoKg),
          reps: carga.reps,
        },
        novoIdDoDispositivo,
        new Date(),
      );
    } catch {
      // Falhar calado aqui seria o pior caso: ele acha que registrou e a série não existe.
      setErro('Não deu para gravar a série. Tente de novo.');
      return;
    }

    // Fora do try: um tropeço ao agendar o envio diria "tente de novo" de uma série já gravada.
    setErro(null);
    avisarMudanca();
  }

  function tocarNoPrincipal(): void {
    // Dois toques seguidos por engano gravariam duas séries.
    if (esperando.current) {
      return;
    }
    esperando.current = true;
    setTimeout(() => {
      esperando.current = false;
    }, 450);

    if (faltaSerie) {
      concluir();
    } else if (proximo !== undefined) {
      escolherExercicio(proximo.exerciseId);
    } else {
      aoTerminarTreino();
    }
  }

  function desfazer(): void {
    setDesfazendo(false);
    if (treino.sessionId === null) {
      return;
    }

    try {
      desfazerUltimaSerie(banco, treino.sessionId, exercicio.exerciseId, new Date());
    } catch {
      setErro('Não deu para desfazer a série. Tente de novo.');
      return;
    }

    setErro(null);
    avisarMudanca();
  }

  function medir(evento: LayoutChangeEvent): void {
    setAlturaDaTela(evento.nativeEvent.layout.height);
  }

  return (
    <View style={estilos.tela} onLayout={medir}>
      <ScrollView
        contentContainerStyle={[estilos.conteudo, { paddingTop: topo }]}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
      >
        <View style={estilos.alto}>
          <View style={estilos.voltar}>
            <Voltar aoTocar={aoVoltar} />
          </View>
          <Progresso feitas={treino.seriesFeitas} previstas={treino.seriesPrevistas} />
        </View>

        <View style={estilos.linhaDoNome}>
          <Text
            role="heading"
            style={[textos.titulo, estilos.nome, nomeComprido && estilos.nomeComprido]}
            maxFontSizeMultiplier={1.1}
          >
            {exercicio.name}
          </Text>
          <BotaoDaFoto exercicio={exercicio} aoTocar={() => setTrocandoFoto(true)} />
        </View>

        <View style={estilos.desenho}>
          <DesenhoDoEquipamento
            exerciseId={exercicio.exerciseId}
            equipment={exercicio.equipment}
            barWeightKg={exercicio.barWeightKg}
            pesoKg={carga.pesoKg}
            largura={largura}
            altura={alturaDoDesenho + 2 * respiro}
          />
        </View>

        <LinhaDeAjuste nome="peso" aoMudar={mudarPeso}>
          <Peso exercicio={exercicio} pesoKg={carga.pesoKg} />
        </LinhaDeAjuste>

        <LinhaDeAjuste nome="repetições" aoMudar={mudarReps}>
          <Text style={[estilos.numero, estilos.reps]} maxFontSizeMultiplier={1}>
            {carga.reps}
          </Text>
          <Text style={estilos.unidade} maxFontSizeMultiplier={1}>
            reps
          </Text>
        </LinhaDeAjuste>

        <UltimaVez exercicio={exercicio} respiro={respiro} />
      </ScrollView>

      <View style={estilos.rodape}>
        <Series exercicio={exercicio} aoTocarNaFeita={() => setDesfazendo(true)} />

        {erro !== null && <Text style={[textos.exercicio, estilos.erro]}>{erro}</Text>}

        {desfazendo && (
          <View style={estilos.desfazer}>
            <Botao aoTocar={() => setDesfazendo(false)} estilo={estilos.manter}>
              <Text style={textos.botao}>Manter</Text>
            </Botao>
            <Botao laranja aoTocar={desfazer} estilo={estilos.confirmar}>
              <Text style={[textos.botao, estilos.sobreLaranja]}>Desfazer série {feitas}</Text>
            </Botao>
          </View>
        )}
        {desfazendo === false && (
          <Botao laranja aoTocar={tocarNoPrincipal}>
            <Text style={[textos.botao, estilos.sobreLaranja]}>{textoDoBotao}</Text>
          </Botao>
        )}
      </View>

      {trocandoFoto && (
        <TrocarFoto
          exerciseId={exercicio.exerciseId}
          nome={exercicio.name}
          aoFechar={() => setTrocandoFoto(false)}
        />
      )}
    </View>
  );
}

function Progresso({ feitas, previstas }: { feitas: number; previstas: number }) {
  const { reduzirMovimento } = useApp();
  let parte = 0;
  if (previstas > 0) {
    parte = feitas / previstas;
  }
  const [preenchido] = useState(() => new Animated.Value(parte));

  useEffect(() => {
    if (reduzirMovimento) {
      preenchido.setValue(parte);
      return;
    }
    Animated.timing(preenchido, {
      toValue: parte,
      duration: 500,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      // Largura muda o layout, e o driver nativo só anima posição e opacidade.
      useNativeDriver: false,
    }).start();
  }, [parte, preenchido, reduzirMovimento]);

  const larguraPreenchida = preenchido.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View style={estilos.progresso}>
      <View
        role="progressbar"
        aria-label="Progresso do treino"
        aria-valuemin={0}
        aria-valuemax={previstas}
        aria-valuenow={feitas}
        style={estilos.trilho}
      >
        <Animated.View style={[estilos.preenchido, { width: larguraPreenchida }]} />
      </View>
      <Text style={estilos.contagem}>
        {feitas} de {previstas} séries
      </Text>
    </View>
  );
}

function BotaoDaFoto({ exercicio, aoTocar }: { exercicio: ExercicioDoDia; aoTocar: () => void }) {
  const temImagem = useTemImagem(exercicio.exerciseId);

  let rotulo = `Pôr foto em ${exercicio.name}`;
  if (temImagem) {
    rotulo = `Trocar a imagem de ${exercicio.name}`;
  }

  return (
    <Pressable role="button" aria-label={rotulo} onPress={aoTocar}>
      <ImagemDoExercicio exerciseId={exercicio.exerciseId} largura={72} altura={72} />
      {temImagem && (
        <View style={estilos.camera}>
          <Icone nome="camera" tamanho={18} cor={cores.textoSobreLaranja} traco={2.6} />
        </View>
      )}
    </Pressable>
  );
}

function LinhaDeAjuste({
  nome,
  aoMudar,
  children,
}: {
  nome: string;
  aoMudar: (direcao: 1 | -1) => void;
  children: React.ReactNode;
}) {
  return (
    <View style={estilos.linhaDeAjuste}>
      <BotaoDeAjuste icone="menos" rotulo={`Menos ${nome}`} aoMudar={() => aoMudar(-1)} />
      <View accessible style={estilos.mostrador}>
        {children}
      </View>
      <BotaoDeAjuste icone="mais" rotulo={`Mais ${nome}`} aoMudar={() => aoMudar(1)} />
    </View>
  );
}

function BotaoDeAjuste({
  icone,
  rotulo,
  aoMudar,
}: {
  icone: NomeDoIcone;
  rotulo: string;
  aoMudar: () => void;
}) {
  const { aoSegurar, aoSoltar } = useRepeticao(aoMudar);

  return (
    <Botao
      aoTocar={aoMudar}
      aoSegurar={aoSegurar}
      aoSoltar={aoSoltar}
      rotulo={rotulo}
      estilo={{ width: LARGURA_DO_BOTAO_DE_AJUSTE }}
    >
      <Icone nome={icone} tamanho={26} cor={cores.texto} traco={3.4} />
    </Botao>
  );
}

function Peso({ exercicio, pesoKg }: { exercicio: ExercicioDoDia; pesoKg: number }) {
  const largura = useLargura();
  const { valor, unidade } = mostradorDoPeso(exercicio, pesoKg);

  if (unidade === '') {
    return (
      <Text style={[estilos.numero, estilos.corpo]} maxFontSizeMultiplier={1}>
        {valor}
      </Text>
    );
  }

  // Encolhe só quando não cabe entre os dois botões, como em "127,5 kg" num celular estreito.
  const espaco = largura - 2 * MARGEM - 2 * LARGURA_DO_BOTAO_DE_AJUSTE - 12;
  const espacoDaUnidade = 6 + unidade.length * 10;
  const tamanho = Math.min(TAMANHO_DO_PESO, (espaco - espacoDaUnidade) / larguraDoNumero(valor, 1));

  return (
    <>
      <Text
        style={[estilos.numero, { fontSize: tamanho, letterSpacing: -0.035 * tamanho }]}
        maxFontSizeMultiplier={1}
        numberOfLines={1}
      >
        {valor}
      </Text>
      <Text style={estilos.unidade} maxFontSizeMultiplier={1}>
        {unidade}
      </Text>
    </>
  );
}

function UltimaVez({ exercicio, respiro }: { exercicio: ExercicioDoDia; respiro: number }) {
  const posicao = { marginTop: 12 + respiro };

  if (exercicio.ultimaVez === undefined) {
    return (
      <View style={[estilos.ultimaVez, posicao]}>
        <Text style={estilos.rotuloDaUltima}>Primeira vez</Text>
      </View>
    );
  }

  return (
    <View style={[estilos.ultimaVez, posicao]}>
      <Text style={estilos.rotuloDaUltima}>Última vez</Text>
      <Text style={estilos.valorDaUltima}>{formatarSerie(exercicio.ultimaVez, exercicio.equipment)}</Text>
    </View>
  );
}

function Series({ exercicio, aoTocarNaFeita }: { exercicio: ExercicioDoDia; aoTocarNaFeita: () => void }) {
  const { feitas, alvoDeSeries, equipment } = exercicio;
  const quadradinhos = [];

  for (const serie of feitas) {
    quadradinhos.push(
      <Pressable
        key={serie.setNumber}
        role="button"
        aria-label={`Série ${serie.setNumber} feita, ${formatarSerie(serie, equipment)}. Tocar para desfazer`}
        onPress={aoTocarNaFeita}
        style={[estilos.serie, estilos.serieFeita]}
      >
        <Text style={[estilos.textoDaSerie, estilos.sobreLaranja]}>{formatarSerieCurta(serie, equipment)}</Text>
      </Pressable>,
    );
  }

  for (let numero = feitas.length + 1; numero <= alvoDeSeries; numero = numero + 1) {
    const atual = numero === feitas.length + 1;
    quadradinhos.push(
      <View key={`falta ${numero}`} style={[estilos.serie, atual && estilos.serieAtual]}>
        {atual && <Text style={[estilos.textoDaSerie, { color: cores.texto }]}>Série {numero}</Text>}
        {atual === false && <Text style={estilos.textoDaSerie}>{numero}</Text>}
      </View>,
    );
  }

  return <View style={estilos.series}>{quadradinhos}</View>;
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  conteudo: { paddingHorizontal: MARGEM },
  sobreLaranja: { color: cores.textoSobreLaranja },

  semExercicio: { flex: 1, justifyContent: 'center', gap: 22 },

  alto: { flexDirection: 'row', alignItems: 'center' },
  // A setinha é mais alta que a barra. A sobra sai aqui, para o desenho não perder espaço.
  voltar: { marginVertical: -7 },
  progresso: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  trilho: { flex: 1, height: 16, borderRadius: 9, overflow: 'hidden', backgroundColor: cores.trilho },
  preenchido: { height: '100%', borderRadius: 9, backgroundColor: cores.laranja },
  contagem: { fontFamily: 'Rubik_600SemiBold', fontSize: 16, lineHeight: 19, color: cores.textoFraco },

  linhaDoNome: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, marginTop: 16 },
  nome: { flex: 1, fontSize: 26, lineHeight: 29 },
  nomeComprido: { fontSize: 20, lineHeight: 23 },
  camera: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 30,
    height: 30,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cores.laranja,
  },

  desenho: { marginTop: 12, marginBottom: 8, marginHorizontal: -MARGEM },

  linhaDeAjuste: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  mostrador: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 6,
    // O mesmo tanto do relevo do botão, para o número ficar no meio da face e não da base.
    paddingBottom: 5,
  },
  numero: {
    fontFamily: 'Rubik_800ExtraBold',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
    lineHeight: 56,
    color: cores.texto,
  },
  reps: { fontSize: 42, letterSpacing: -1.5, lineHeight: 50 },
  corpo: { fontSize: 40, letterSpacing: -1.4 },
  unidade: { fontFamily: 'Rubik_500Medium', fontSize: 19, lineHeight: 23, color: cores.textoFraco },

  ultimaVez: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 11,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: cores.linha,
  },
  rotuloDaUltima: { fontFamily: 'Rubik_400Regular', fontSize: 15, lineHeight: 19, color: cores.textoFraco },
  valorDaUltima: { fontFamily: 'Rubik_600SemiBold', fontSize: 15, lineHeight: 19, color: cores.texto },

  rodape: { gap: 15, paddingHorizontal: MARGEM, paddingBottom: 15 },
  erro: { textAlign: 'center' },
  series: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  serie: {
    flexGrow: 1,
    flexBasis: 50,
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cores.cartao,
  },
  serieFeita: { backgroundColor: cores.laranja },
  serieAtual: { borderWidth: 2.5, borderColor: cores.laranja, paddingHorizontal: 0.5 },
  textoDaSerie: {
    fontFamily: 'Rubik_600SemiBold',
    fontSize: 15,
    lineHeight: 18,
    textAlign: 'center',
    color: cores.textoFraco,
  },

  desfazer: { flexDirection: 'row', gap: 10 },
  manter: { flex: 1 },
  confirmar: { flex: 2 },
});
