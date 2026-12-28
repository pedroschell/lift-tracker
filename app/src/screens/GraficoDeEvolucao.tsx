import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import type { Evolucao } from '../db/evolucao';
import { formatarNumero } from '../db/serie';
import { alturaDoGrafico, montarGrafico, tamanhoDaData, tamanhoDoNumero } from '../grafico';
import { cores } from '../tema';

type Props = {
  nome: string;
  evolucao: Evolucao;
  largura: number;
};

/** Largura da caixa de cada texto. Só precisa caber: o texto fica centrado nela. */
const CAIXA = 80;

/** Na Rubik, a linha de apoio fica a 94% do tamanho da letra, contando do topo. */
const APOIO_DA_LETRA = 0.94;

export function GraficoDeEvolucao({ nome, evolucao, largura }: Props) {
  // A letra do sistema aumenta os números do gráfico só até onde eles não se encostam.
  const { fontScale } = useWindowDimensions();
  const escala = Math.min(Math.max(fontScale, 1), 1.3);

  const { marcas, unidade } = evolucao;
  const numeros = marcas.map((marca) => formatarNumero(marca.valor));
  const pontos = montarGrafico(
    marcas.map((marca) => marca.valor),
    numeros,
    largura,
    escala,
  );

  const altura = alturaDoGrafico(escala);
  const linha = pontos.map((ponto) => `${ponto.x},${ponto.y}`).join(' ');
  const leitura = marcas.map((marca, indice) => `${marca.dia}, ${numeros[indice]} ${unidade}`).join('; ');

  return (
    <View accessible role="img" aria-label={`Evolução de ${nome}: ${leitura}`} style={{ width: largura, height: altura }}>
      <Svg width={largura} height={altura}>
        <Polyline
          points={linha}
          fill="none"
          stroke={cores.laranja}
          strokeWidth={6}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {pontos.map((ponto) => {
          let raio = 10;
          let miolo = cores.fundo;
          if (ponto.ultimo) {
            raio = 16;
            miolo = cores.laranja;
          }
          return (
            <Circle
              key={ponto.x}
              cx={ponto.x}
              cy={ponto.y}
              r={raio}
              fill={miolo}
              stroke={cores.laranja}
              strokeWidth={5}
            />
          );
        })}
        {pontos.length > 0 && (
          <Circle
            cx={pontos[pontos.length - 1].x}
            cy={pontos[pontos.length - 1].y}
            r={5}
            fill={cores.fundo}
          />
        )}
      </Svg>

      {pontos.map((ponto, indice) => {
        const letra = tamanhoDoNumero(ponto.ultimo, escala);
        const posicaoDoNumero = {
          left: ponto.numeroX - CAIXA / 2,
          top: ponto.numeroPe - letra * APOIO_DA_LETRA,
          fontSize: letra,
          lineHeight: letra * 1.2,
        };
        const letraDaData = tamanhoDaData(escala);
        const posicaoDaData = {
          left: ponto.x - CAIXA / 2,
          bottom: 0,
          fontSize: letraDaData,
          lineHeight: letraDaData * 1.2,
        };
        return (
          <View key={ponto.x} style={StyleSheet.absoluteFill}>
            <Text allowFontScaling={false} style={[estilos.numero, posicaoDoNumero]}>
              {numeros[indice]}
            </Text>
            <Text allowFontScaling={false} style={[estilos.data, posicaoDaData]}>
              {marcas[indice].dia}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  numero: {
    position: 'absolute',
    width: CAIXA,
    textAlign: 'center',
    fontFamily: 'Rubik_700Bold',
    color: cores.texto,
  },
  data: {
    position: 'absolute',
    width: CAIXA,
    textAlign: 'center',
    fontFamily: 'Rubik_400Regular',
    color: cores.textoFraco,
  },
});
