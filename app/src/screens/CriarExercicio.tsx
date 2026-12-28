import { useState } from 'react';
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
import type { Equipamento } from '../db/equipamento';
import { novoIdDoDispositivo } from '../db/id';
import { criarExercicio, type ResultadoDaCriacao } from '../db/treino';
import { cores, LARGURA_MAXIMA, MARGEM, textos } from '../tema';
import { Botao } from './Botao';
import { Icone } from './Icone';

export type ExercicioCriado = { id: string; nome: string };

type Props = {
  nomeInicial: string;
  /** Recebe o exercício criado, ou nulo quando ele desistiu. */
  aoFechar: (criado: ExercicioCriado | null) => void;
};

type Opcao<T> = { valor: T; texto: string };

export const GRUPOS = ['Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Pernas', 'Abdômen'];
const OPCOES_DE_GRUPO: Opcao<string>[] = GRUPOS.map((grupo) => ({ valor: grupo, texto: grupo }));

const OPCOES_DE_EQUIPAMENTO: Opcao<Equipamento>[] = [
  { valor: 'barbell', texto: 'Barra' },
  { valor: 'dumbbell', texto: 'Halter' },
  { valor: 'stack', texto: 'Máquina' },
  { valor: 'bodyweight', texto: 'Corpo' },
];

/** Escolha em vez de digitar: são os pesos que existem, e zero serve para leg press e cavalinho. */
const OPCOES_DE_BARRA: Opcao<number>[] = [
  { valor: 20, texto: '20 kg' },
  { valor: 15, texto: '15 kg' },
  { valor: 10, texto: '10 kg' },
  { valor: 0, texto: 'Não conta' },
];

export function CriarExercicio({ nomeInicial, aoFechar }: Props) {
  const { banco, reduzirMovimento } = useApp();
  const insets = useSafeAreaInsets();
  const [nome, setNome] = useState(nomeInicial);
  const [grupo, setGrupo] = useState(GRUPOS[0]);
  const [equipamento, setEquipamento] = useState<Equipamento>('stack');
  const [barraKg, setBarraKg] = useState(20);
  const [erro, setErro] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);

  let animacao: 'slide' | 'none' = 'slide';
  if (reduzirMovimento) {
    animacao = 'none';
  }

  // No Android a janela já encolhe sozinha quando o teclado abre.
  let comportamento: 'padding' | undefined = undefined;
  if (Platform.OS === 'ios') {
    comportamento = 'padding';
  }

  function criar(): void {
    let resultado: ResultadoDaCriacao;
    try {
      resultado = criarExercicio(
        banco,
        { nome, grupo, equipamento, barraKg },
        novoIdDoDispositivo,
        new Date(),
      );
    } catch {
      setFalhou(true);
      return;
    }

    setFalhou(false);
    if (resultado.ok) {
      aoFechar({ id: resultado.id, nome: nome.trim() });
    } else {
      setErro(resultado.motivo);
    }
  }

  return (
    <Modal visible animationType={animacao} onRequestClose={() => aoFechar(null)}>
      <KeyboardAvoidingView behavior={comportamento} style={estilos.tela}>
        <View style={estilos.moldura}>
          <View style={[estilos.topo, { paddingTop: Math.max(insets.top + 8, 22) }]}>
            <Text role="heading" style={[textos.titulo, estilos.titulo]}>
              Criar exercício
            </Text>
            <Pressable
              role="button"
              aria-label="Fechar sem criar"
              onPress={() => aoFechar(null)}
              style={estilos.fechar}
            >
              <Icone nome="fechar" tamanho={24} cor={cores.texto} />
            </Pressable>
          </View>

          <ScrollView
            style={estilos.formulario}
            contentContainerStyle={estilos.campos}
            keyboardShouldPersistTaps="handled"
          >
            <View>
              <Text style={estilos.rotulo}>Nome</Text>
              <TextInput
                value={nome}
                onChangeText={(texto) => {
                  setNome(texto);
                  setErro(null);
                }}
                aria-label="Nome do exercício"
                placeholder="Remada na máquina"
                placeholderTextColor={cores.textoFraco}
                maxLength={60}
                autoCapitalize="sentences"
                returnKeyType="done"
                style={estilos.nome}
              />
              {erro !== null && (
                <Text role="alert" style={[textos.exercicio, estilos.erro]}>
                  {erro}
                </Text>
              )}
            </View>

            <Escolha titulo="Grupo" opcoes={OPCOES_DE_GRUPO} escolhido={grupo} aoEscolher={setGrupo} />
            <Escolha
              titulo="Equipamento"
              opcoes={OPCOES_DE_EQUIPAMENTO}
              escolhido={equipamento}
              aoEscolher={setEquipamento}
            />
            {equipamento === 'barbell' && (
              <Escolha titulo="Peso da barra" opcoes={OPCOES_DE_BARRA} escolhido={barraKg} aoEscolher={setBarraKg} />
            )}
          </ScrollView>

          <View style={[estilos.rodape, { paddingBottom: 15 + insets.bottom }]}>
            {falhou && (
              <Text role="alert" style={[textos.exercicio, estilos.falha]}>
                Não deu para criar. Tente de novo.
              </Text>
            )}
            <Botao laranja aoTocar={criar}>
              <Text style={[textos.botao, { color: cores.textoSobreLaranja }]}>Criar exercício</Text>
            </Botao>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Escolha<T extends string | number>({
  titulo,
  opcoes,
  escolhido,
  aoEscolher,
}: {
  titulo: string;
  opcoes: Opcao<T>[];
  escolhido: T;
  aoEscolher: (valor: T) => void;
}) {
  return (
    <View>
      <Text style={estilos.rotulo}>{titulo}</Text>
      <View role="tablist" aria-label={titulo} style={estilos.opcoes}>
        {opcoes.map(({ valor, texto }) => {
          const ativa = valor === escolhido;
          return (
            <Botao
              key={texto}
              papel="tab"
              escolhido={ativa}
              aoTocar={() => aoEscolher(valor)}
              altura={44}
              raio={14}
              relevo={4}
            >
              <Text style={[estilos.textoDaOpcao, ativa && estilos.textoDaAtiva]}>{texto}</Text>
            </Botao>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  moldura: { flex: 1, width: '100%', maxWidth: LARGURA_MAXIMA, alignSelf: 'center' },
  topo: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: MARGEM },
  titulo: { flex: 1 },
  fechar: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },

  formulario: { flex: 1 },
  campos: { gap: 24, paddingTop: 18, paddingBottom: 24, paddingHorizontal: MARGEM },
  rotulo: {
    marginBottom: 10,
    fontFamily: 'Rubik_600SemiBold',
    fontSize: 16,
    lineHeight: 20,
    color: cores.textoFraco,
  },
  nome: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 0,
    borderRadius: 14,
    backgroundColor: cores.controle,
    fontFamily: 'Rubik_500Medium',
    fontSize: 16,
    color: cores.texto,
  },
  erro: { marginTop: 10 },

  opcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  textoDaOpcao: {
    paddingHorizontal: 8,
    fontFamily: 'Rubik_600SemiBold',
    fontSize: 15,
    lineHeight: 19,
    color: cores.textoDoControle,
  },
  textoDaAtiva: { color: cores.textoSobreLaranja },

  rodape: { gap: 12, paddingTop: 10, paddingHorizontal: MARGEM },
  falha: { textAlign: 'center' },
});
