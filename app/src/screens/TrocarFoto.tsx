import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../contexto';
import { DESENHOS } from '../db/desenhos';
import { guardarFoto, removerFoto } from '../db/foto';
import { apagarArquivo, AVISO_SEM_FOTO, escolherDaGaleria, tirarFoto, type EscolhaDeFoto } from '../fotos';
import { cores, LARGURA_MAXIMA, MARGEM, textos } from '../tema';
import { Botao } from './Botao';

type Props = {
  exerciseId: string;
  nome: string;
  aoFechar: () => void;
};

/** A folha que sobe com as opções de foto. Fica aberta até a foto estar guardada. */
export function TrocarFoto({ exerciseId, nome, aoFechar }: Props) {
  const { banco, fotos, reduzirMovimento, avisarMudanca } = useApp();
  const insets = useSafeAreaInsets();
  const [aviso, setAviso] = useState<string | null>(AVISO_SEM_FOTO);

  const temFoto = fotos[exerciseId] !== undefined;
  let textoDeVoltar = 'Tirar a foto daqui';
  if (DESENHOS[exerciseId] !== undefined) {
    textoDeVoltar = 'Voltar ao desenho';
  }

  let animacao: 'slide' | 'none' = 'slide';
  if (reduzirMovimento) {
    animacao = 'none';
  }

  async function usar(escolher: () => Promise<EscolhaDeFoto>): Promise<void> {
    setAviso(null);

    try {
      const escolha = await escolher();
      if (escolha.ok === false) {
        setAviso(escolha.motivo);
        return;
      }

      const anterior = guardarFoto(banco, exerciseId, escolha.arquivo, new Date());
      if (anterior !== null) {
        apagarArquivo(anterior);
      }
      avisarMudanca();
      aoFechar();
    } catch {
      setAviso('Não deu para guardar a foto. Tente de novo.');
    }
  }

  function voltarAoDesenho(): void {
    try {
      const anterior = removerFoto(banco, exerciseId);
      if (anterior !== null) {
        apagarArquivo(anterior);
      }
    } catch {
      setAviso('Não deu para tirar a foto. Tente de novo.');
      return;
    }

    avisarMudanca();
    aoFechar();
  }

  return (
    <Modal transparent visible animationType={animacao} onRequestClose={aoFechar} statusBarTranslucent>
      <Pressable style={estilos.fundo} onPress={aoFechar} role="button" aria-label="Fechar" />
      <View style={[estilos.folha, { paddingBottom: MARGEM + insets.bottom }]}>
        <Text role="heading" style={[textos.titulo, estilos.titulo]}>
          {nome}
        </Text>

        {aviso !== null && <Text style={textos.frase}>{aviso}</Text>}

        {AVISO_SEM_FOTO === null && (
          <Botao laranja aoTocar={() => usar(tirarFoto)}>
            <Text style={[textos.botao, { color: cores.textoSobreLaranja }]}>Tirar foto</Text>
          </Botao>
        )}
        {AVISO_SEM_FOTO === null && (
          <Botao aoTocar={() => usar(escolherDaGaleria)}>
            <Text style={textos.botao}>Escolher da galeria</Text>
          </Botao>
        )}
        {temFoto && (
          <Botao aoTocar={voltarAoDesenho}>
            <Text style={textos.botao}>{textoDeVoltar}</Text>
          </Botao>
        )}
        <Botao aoTocar={aoFechar}>
          <Text style={textos.botao}>Fechar</Text>
        </Botao>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  folha: {
    width: '100%',
    maxWidth: LARGURA_MAXIMA,
    alignSelf: 'center',
    paddingTop: 22,
    paddingHorizontal: MARGEM,
    gap: 12,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: cores.cartao,
  },
  titulo: { fontSize: 22, lineHeight: 26, marginBottom: 2 },
});
