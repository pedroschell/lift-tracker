import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../contexto';
import { DESENHOS } from '../db/desenhos';
import { cores, textos } from '../tema';
import { Icone } from './Icone';

type Props = {
  exerciseId: string;
  largura: number;
  altura: number;
  /** Sem imagem, o quadrado convida a pôr uma. Onde ele não é tocável, mostra só um ícone. */
  semConvite?: boolean;
};

/** Diz se existe foto ou desenho, para a tela decidir se o quadrado é um convite. */
export function useTemImagem(exerciseId: string): boolean {
  const { fotos } = useApp();
  return fotos[exerciseId] !== undefined || DESENHOS[exerciseId] !== undefined;
}

/**
 * A imagem aparece sempre inteira ("contain"): num desenho de exercício, o pedaço
 * cortado costuma ser justamente a mão ou a barra.
 *
 * É escondida do leitor de tela porque quem a usa já escreve o nome do exercício.
 */
export function ImagemDoExercicio({ exerciseId, largura, altura, semConvite = false }: Props) {
  const { fotos } = useApp();
  const [fotoQuebrada, setFotoQuebrada] = useState<string | null>(null);
  const tamanho = { width: largura, height: altura };
  const foto = fotos[exerciseId];
  const desenho = DESENHOS[exerciseId];

  // Se o arquivo sumiu do aparelho, volta ao desenho em vez de mostrar um quadrado preto.
  if (foto !== undefined && foto !== fotoQuebrada) {
    return (
      <View aria-hidden style={[estilos.quadro, tamanho, { backgroundColor: cores.fundoDaFoto }]}>
        <Image
          source={{ uri: foto }}
          resizeMode="contain"
          resizeMethod="resize"
          onError={() => setFotoQuebrada(foto)}
          style={estilos.imagem}
        />
      </View>
    );
  }

  if (desenho !== undefined) {
    return (
      <View aria-hidden style={[estilos.quadro, tamanho, estilos.desenho]}>
        <Image source={desenho} resizeMode="contain" style={estilos.imagem} />
      </View>
    );
  }

  if (semConvite) {
    return (
      <View aria-hidden style={[estilos.quadro, tamanho, estilos.vazio]}>
        <Icone nome="treino" tamanho={26} cor={cores.textoDoControle} />
      </View>
    );
  }

  return (
    <View aria-hidden style={[estilos.quadro, tamanho, estilos.vazio]}>
      <Icone nome="camera" tamanho={26} cor={cores.textoDoControle} traco={2.2} />
      <Text style={[textos.apoio, estilos.convite]} maxFontSizeMultiplier={1.2}>
        Pôr foto
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  quadro: { borderRadius: 14, overflow: 'hidden' },
  imagem: { width: '100%', height: '100%' },
  desenho: { backgroundColor: cores.fundoDoDesenho, padding: 4 },
  vazio: { backgroundColor: cores.controle, alignItems: 'center', justifyContent: 'center', gap: 3 },
  convite: { fontSize: 12, lineHeight: 15, color: cores.textoDoControle },
});
