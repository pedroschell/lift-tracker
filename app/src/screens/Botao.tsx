import { useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useApp } from '../contexto';
import { cores, DRIVER_NATIVO } from '../tema';

type Props = {
  children: ReactNode;
  aoTocar: () => void;
  aoSegurar?: () => void;
  aoSoltar?: () => void;
  /** O que o leitor de tela diz. Só precisa quando o texto do botão não basta. */
  rotulo?: string;
  papel?: 'button' | 'tab';
  /** Em botão de escolha, se ele é o escolhido. Pinta de laranja. */
  escolhido?: boolean;
  laranja?: boolean;
  altura?: number;
  raio?: number;
  relevo?: number;
  estilo?: StyleProp<ViewStyle>;
};

const DURACAO = 90;

/**
 * O botão com relevo da identidade. A base sólida fica parada e a face desce sobre
 * ela até cobri-la, o que dá a sensação de afundar sem sombra desfocada nenhuma.
 */
export function Botao({
  children,
  aoTocar,
  aoSegurar,
  aoSoltar,
  rotulo,
  papel = 'button',
  escolhido,
  laranja = false,
  altura = 56,
  raio = 18,
  relevo = 5,
  estilo,
}: Props) {
  const { reduzirMovimento } = useApp();
  const [descida] = useState(() => new Animated.Value(0));

  let corDaFace = cores.controle;
  let corDaBase = cores.sombraDoControle;
  if (laranja || escolhido === true) {
    corDaFace = cores.laranja;
    corDaBase = cores.sombraDoLaranja;
  }

  function mover(destino: number): Animated.CompositeAnimation {
    return Animated.timing(descida, {
      toValue: destino,
      duration: DURACAO,
      easing: Easing.out(Easing.quad),
      useNativeDriver: DRIVER_NATIVO,
    });
  }

  function apertar(): void {
    if (reduzirMovimento) {
      descida.setValue(relevo);
      return;
    }
    mover(relevo).start();
  }

  function soltar(): void {
    if (aoSoltar !== undefined) {
      aoSoltar();
    }
    if (reduzirMovimento) {
      descida.setValue(0);
      return;
    }
    // Num toque rápido o dedo sai antes de o botão chegar embaixo. Terminar a descida
    // primeiro garante que todo toque seja visto.
    Animated.sequence([mover(relevo), mover(0)]).start();
  }

  return (
    <Pressable
      role={papel}
      aria-label={rotulo}
      aria-selected={escolhido}
      onPress={aoTocar}
      onLongPress={aoSegurar}
      delayLongPress={400}
      onPressIn={apertar}
      onPressOut={soltar}
      style={[{ paddingBottom: relevo }, estilo]}
    >
      <View style={[estilos.base, { top: relevo, borderRadius: raio, backgroundColor: corDaBase }]} />
      <Animated.View
        style={[
          estilos.face,
          {
            minHeight: altura,
            borderRadius: raio,
            backgroundColor: corDaFace,
            transform: [{ translateY: descida }],
          },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  base: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  face: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
