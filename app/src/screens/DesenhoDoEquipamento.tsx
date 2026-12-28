import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import { useApp } from '../contexto';
import { anilhasPorLado } from '../db/carga';
import type { Equipamento } from '../db/equipamento';
import { cores, DRIVER_NATIVO } from '../tema';
import { ImagemDoExercicio } from './ImagemDoExercicio';

type Props = {
  exerciseId: string;
  equipment: Equipamento | null;
  barWeightKg: number | null;
  pesoKg: number;
  largura: number;
  altura: number;
};

/** O desenho foi feito num quadro de 360 por 132, e daí é ampliado para o tamanho da tela. */
export const QUADRO = { largura: 360, altura: 132 };

type Quadro = {
  escala: number;
  esquerda: number;
  topo: number;
};

/** Posiciona uma peça retangular dada em medidas do quadro. */
function peca(quadro: Quadro, x: number, y: number, largura: number, altura: number, raio: number): ViewStyle {
  return {
    position: 'absolute',
    left: quadro.esquerda + x * quadro.escala,
    top: quadro.topo + y * quadro.escala,
    width: largura * quadro.escala,
    height: altura * quadro.escala,
    borderRadius: raio * quadro.escala,
  };
}

const METAL = '#A9A5A2';
const METAL_CLARO = '#C9C5C2';
const METAL_ESCURO = '#8D8A88';

type Anilha = { cor: string; faixa: string; largura: number; altura: number };

/** Cores das anilhas olímpicas, para reconhecer o peso de longe como na academia. */
const ANILHAS: Record<number, Anilha> = {
  25: { cor: '#E5383B', faixa: '#A81F22', largura: 14, altura: 112 },
  20: { cor: '#2F7DE1', faixa: '#1C56A3', largura: 13, altura: 112 },
  15: { cor: '#F5C21B', faixa: '#B98C06', largura: 12, altura: 98 },
  10: { cor: '#35A853', faixa: '#1F7437', largura: 11, altura: 84 },
  5: { cor: '#F1EFEC', faixa: '#B7B3AE', largura: 10, altura: 64 },
  2.5: { cor: '#77747A', faixa: '#4C4A50', largura: 9, altura: 52 },
  1.25: { cor: '#A9A5A2', faixa: '#726F6C', largura: 7, altura: 42 },
};

/** Espaço de cada lado da barra, da trava até a borda. */
const ESPACO_PARA_ANILHAS = 104;
const VAO_ENTRE_ANILHAS = 2;

function AnilhaQueEntra({ estilo, faixa, escala }: { estilo: ViewStyle; faixa: string; escala: number }) {
  const { reduzirMovimento } = useApp();
  const [altura] = useState(() => new Animated.Value(-26 * escala));

  useEffect(() => {
    if (reduzirMovimento) {
      altura.setValue(0);
      return;
    }
    Animated.timing(altura, {
      toValue: 0,
      duration: 320,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: DRIVER_NATIVO,
    }).start();
  }, [altura, reduzirMovimento]);

  return (
    <Animated.View style={[estilo, { overflow: 'hidden', transform: [{ translateY: altura }] }]}>
      <View style={[estilos.faixa, { height: 9 * escala, borderRadius: 4 * escala, backgroundColor: faixa }]} />
    </Animated.View>
  );
}

function Barra({ quadro, pesoKg, barraKg }: { quadro: Quadro; pesoKg: number; barraKg: number }) {
  const anilhas = anilhasPorLado(pesoKg, barraKg);

  let ocupado = 0;
  for (const anilha of anilhas) {
    ocupado = ocupado + ANILHAS[anilha].largura + VAO_ENTRE_ANILHAS;
  }
  // No leg press pesado as anilhas passariam da borda: aí elas afinam juntas.
  const aperto = Math.min(1, ESPACO_PARA_ANILHAS / Math.max(ocupado, 1));

  const pecas = [];
  let distancia = 0;
  for (let indice = 0; indice < anilhas.length; indice = indice + 1) {
    const { cor, faixa, largura, altura } = ANILHAS[anilhas[indice]];
    const espessura = largura * aperto;
    const y = QUADRO.altura / 2 - altura / 2;
    const lados = [
      { nome: 'esquerda', x: 106 - distancia - espessura },
      { nome: 'direita', x: 254 + distancia },
    ];

    for (const lado of lados) {
      pecas.push(
        <AnilhaQueEntra
          // Posição e peso na chave: só a anilha que mudou entra, as outras ficam paradas.
          key={`${lado.nome}-${indice}-${anilhas[indice]}`}
          estilo={{ ...peca(quadro, lado.x, y, espessura, altura, 5), backgroundColor: cor }}
          faixa={faixa}
          escala={quadro.escala}
        />,
      );
    }

    distancia = distancia + espessura + VAO_ENTRE_ANILHAS * aperto;
  }

  return (
    <>
      <View style={[peca(quadro, 0, 62, 360, 8, 4), estilos.haste]} />
      <View style={[peca(quadro, 118, 60, 124, 12, 3), { backgroundColor: METAL }]} />
      <View style={[peca(quadro, 108, 50, 10, 32, 4), { backgroundColor: METAL_CLARO }]} />
      <View style={[peca(quadro, 242, 50, 10, 32, 4), { backgroundColor: METAL_CLARO }]} />
      {pecas}
    </>
  );
}

function Halter({ quadro, pesoKg }: { quadro: Quadro; pesoKg: number }) {
  // Cresce até 40 kg. Depois disso o halter de verdade também engorda pouco.
  const peso = Math.min(pesoKg, 40);
  const altura = 56 + peso * 1.3;
  const largura = 30 + peso * 0.9;
  const y = QUADRO.altura / 2 - altura / 2;
  const cabecas = [
    { lado: 'esquerda', x: 128 - largura },
    { lado: 'direita', x: 232 },
  ];

  return (
    <>
      <View style={[peca(quadro, 120, 57, 120, 18, 8), { backgroundColor: METAL }]} />
      {cabecas.map(({ lado, x }) => (
        <View key={lado}>
          <View style={[peca(quadro, x, y, largura, altura, 13), { backgroundColor: '#4A4A51' }]} />
          <View style={[peca(quadro, x, y + altura - 11, largura, 11, 6), { backgroundColor: cores.trilho }]} />
          <View
            style={[peca(quadro, x + largura / 2 - 4, y + 12, 8, altura - 32, 4), { backgroundColor: cores.laranja }]}
          />
        </View>
      ))}
    </>
  );
}

const PLACA_KG = 5;
const ALTURA_DA_PILHA = 118;

/** Quatorze placas até 70 kg, como na prévia. Pilha maior ganha placas mais finas. */
const TAMANHOS_DE_PILHA = [14, 20, 28, 40];

function Pilha({ quadro, pesoKg }: { quadro: Quadro; pesoKg: number }) {
  const escolhidas = Math.ceil(pesoKg / PLACA_KG);
  const maiorPilha = TAMANHOS_DE_PILHA[TAMANHOS_DE_PILHA.length - 1];
  const total = TAMANHOS_DE_PILHA.find((tamanho) => tamanho >= escolhidas) ?? maiorPilha;
  const passo = ALTURA_DA_PILHA / total;
  const espessura = passo - Math.min(1.4, passo * 0.35);

  const placas = [];
  for (let indice = 0; indice < total; indice = indice + 1) {
    let cor = cores.inativo;
    if (indice < escolhidas) {
      cor = cores.laranja;
    }
    placas.push(
      <View key={indice} style={[peca(quadro, 112, 13 + indice * passo, 136, espessura, 2.5), { backgroundColor: cor }]} />,
    );
  }

  const placaDoPino = Math.min(escolhidas, total) - 1;
  const meioDoPino = 13 + placaDoPino * passo + espessura / 2;

  return (
    <>
      <View style={[peca(quadro, 177, 0, 6, 16, 0), { backgroundColor: METAL }]} />
      {placas}
      {escolhidas > 0 && (
        <>
          <View style={[peca(quadro, 236, meioDoPino - 3.5, 46, 7, 3.5), { backgroundColor: cores.texto }]} />
          <View style={[peca(quadro, 277, meioDoPino - 8, 16, 16, 8), { backgroundColor: cores.texto }]} />
        </>
      )}
    </>
  );
}

/**
 * O equipamento do exercício, que muda junto com o peso. Feito com View, e não com
 * SVG, porque só assim a anilha entra animada fora da linha de JavaScript.
 */
export function DesenhoDoEquipamento({ exerciseId, equipment, barWeightKg, pesoKg, largura, altura }: Props) {
  const escala = Math.min(largura / QUADRO.largura, altura / QUADRO.altura);
  const quadro: Quadro = {
    escala,
    esquerda: (largura - QUADRO.largura * escala) / 2,
    topo: (altura - QUADRO.altura * escala) / 2,
  };

  // Sem equipamento para desenhar, a imagem do próprio movimento ocupa o lugar. Ela usa a
  // altura toda porque os desenhos são quadrados: é a altura que decide o tamanho do boneco.
  if (equipment === null || equipment === 'bodyweight') {
    return (
      <View style={[estilos.imagem, { height: altura }]}>
        <ImagemDoExercicio
          exerciseId={exerciseId}
          largura={Math.min(220, (altura * 220) / 136)}
          altura={altura}
          semConvite
        />
      </View>
    );
  }

  return (
    <View aria-hidden style={{ width: largura, height: altura }}>
      {equipment === 'barbell' && <Barra quadro={quadro} pesoKg={pesoKg} barraKg={barWeightKg ?? 0} />}
      {equipment === 'dumbbell' && <Halter quadro={quadro} pesoKg={pesoKg} />}
      {equipment === 'stack' && <Pilha quadro={quadro} pesoKg={pesoKg} />}
    </View>
  );
}

const estilos = StyleSheet.create({
  // A haste atravessa a tela inteira, mesmo quando o resto do desenho encolhe.
  haste: { left: 0, right: 0, width: 'auto', borderRadius: 0, backgroundColor: METAL_ESCURO },
  faixa: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  imagem: { alignItems: 'center', justifyContent: 'center' },
});
