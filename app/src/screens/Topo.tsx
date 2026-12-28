import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cores, textos } from '../tema';
import { Icone, type NomeDoIcone } from './Icone';

type PropsDoBotao = {
  icone: NomeDoIcone;
  rotulo: string;
  aoTocar: () => void;
  cor?: string;
};

/**
 * Ícone solto na linha do título. A área de toque é maior que a linha, e as margens
 * negativas devolvem a sobra para ele não empurrar nada.
 */
export function BotaoDeIcone({ icone, rotulo, aoTocar, cor = cores.texto }: PropsDoBotao) {
  return (
    <Pressable
      role="button"
      aria-label={rotulo}
      onPress={aoTocar}
      style={({ pressed }) => [estilos.botao, pressed && estilos.apertado]}
    >
      <Icone nome={icone} tamanho={26} cor={cor} />
    </Pressable>
  );
}

/** A setinha fica sempre no mesmo lugar, encostada na margem dos cartões. */
export function Voltar({ aoTocar }: { aoTocar: () => void }) {
  return (
    <View style={estilos.voltar}>
      <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={aoTocar} />
    </View>
  );
}

/** O alto das telas que não são a home: a setinha, o título e, se houver, uma ação. */
export function Topo({ titulo, aoVoltar, acao }: { titulo: string; aoVoltar: () => void; acao?: ReactNode }) {
  return (
    <View style={estilos.topo}>
      <Voltar aoTocar={aoVoltar} />
      <Text role="heading" style={[textos.titulo, estilos.titulo]}>
        {titulo}
      </Text>
      {acao !== undefined && <View style={estilos.acao}>{acao}</View>}
    </View>
  );
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center' },
  titulo: { flex: 1 },
  botao: {
    width: 44,
    height: 44,
    marginVertical: -6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  apertado: { backgroundColor: cores.controle },
  voltar: { marginLeft: -11, marginRight: 6 },
  acao: { marginRight: -9 },
});
