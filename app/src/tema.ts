import { Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { Rubik_400Regular } from '@expo-google-fonts/rubik/400Regular';
import { Rubik_500Medium } from '@expo-google-fonts/rubik/500Medium';
import { Rubik_600SemiBold } from '@expo-google-fonts/rubik/600SemiBold';
import { Rubik_700Bold } from '@expo-google-fonts/rubik/700Bold';
import { Rubik_800ExtraBold } from '@expo-google-fonts/rubik/800ExtraBold';

/** Laranja só aparece em ação, seleção ou coisa feita. O resto é cinza. */
export const cores = {
  fundo: '#17171A',
  cartao: '#222226',
  controle: '#2B2B30',
  trilho: '#303035',
  inativo: '#38383E',
  linha: '#2D2D32',
  texto: '#F6F4F1',
  textoFraco: '#ABA7A4',
  textoDoControle: '#C9C5C2',
  abaInativa: '#8F8B89',
  laranja: '#FF7A2B',
  sombraDoLaranja: '#B9480A',
  textoSobreLaranja: '#1F0D02',
  sombraDoControle: '#0D0D0F',
  fundoDoDesenho: '#F3EDE7',
  fundoDaFoto: '#0F0F12',
};

/** Importados peso a peso: pelo índice do pacote, as catorze variações iriam no aplicativo. */
export const FONTES = {
  Rubik_400Regular,
  Rubik_500Medium,
  Rubik_600SemiBold,
  Rubik_700Bold,
  Rubik_800ExtraBold,
};

export const MARGEM = 20;
export const ALTURA_DA_BARRA_DE_ABAS = 72;

/** Na web e no tablet a tela continua com largura de celular, no meio. */
export const LARGURA_MAXIMA = 480;

export function useLargura(): number {
  const janela = useWindowDimensions();
  return Math.min(janela.width, LARGURA_MAXIMA);
}

/** Fora da linha de JavaScript a animação não engasga. O navegador não tem esse caminho. */
export const DRIVER_NATIVO = Platform.OS !== 'web';

/**
 * Peso da letra vem na família, não em fontWeight: no Android, pedir negrito de uma
 * fonte carregada em tempo de execução engrossa a letra por cálculo e borra.
 */
export const textos = StyleSheet.create({
  titulo: {
    fontFamily: 'Rubik_800ExtraBold',
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.5,
    color: cores.texto,
  },
  exercicio: {
    fontFamily: 'Rubik_600SemiBold',
    fontSize: 16,
    lineHeight: 20,
    color: cores.texto,
  },
  apoio: {
    fontFamily: 'Rubik_400Regular',
    fontSize: 13.5,
    lineHeight: 17,
    color: cores.textoFraco,
  },
  frase: {
    fontFamily: 'Rubik_400Regular',
    fontSize: 16,
    lineHeight: 22,
    color: cores.textoFraco,
  },
  botao: {
    fontFamily: 'Rubik_700Bold',
    fontSize: 18,
    lineHeight: 22,
    textAlign: 'center',
    color: cores.texto,
  },
});
