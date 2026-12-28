import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useEstadoDaSincronizacao } from '../contexto';
import { avisoDaSituacao, esperaParaTrocar, leituraDoEstado, situacaoAoAbrir } from '../situacao';
import type { EstadoDaSincronizacao, Situacao } from '../sync/sincronizador';
import { cores, MARGEM, textos } from '../tema';
import { Icone, type NomeDoIcone } from './Icone';

const ICONES: Record<Exclude<Situacao, 'desligada'>, NomeDoIcone> = {
  salvo: 'salvo',
  a_enviar: 'aEnviar',
  enviando: 'enviando',
  sem_conexao: 'semConexao',
  token: 'atencao',
  recusado: 'atencao',
};

/** O estado com o atraso que evita piscar: um envio curto começa e termina sem aparecer. */
function useEstadoNaTela(estado: EstadoDaSincronizacao): EstadoDaSincronizacao {
  const [naTela, setNaTela] = useState(() => ({ ...estado, situacao: situacaoAoAbrir(estado) }));

  useEffect(() => {
    const espera = esperaParaTrocar(naTela.situacao, estado.situacao);
    const relogio = setTimeout(() => setNaTela(estado), espera);
    return () => clearTimeout(relogio);
  }, [estado, naTela]);

  return naTela;
}

/**
 * O título da aba e, à direita dele, se o que foi registrado já está no servidor. Fica
 * fora de Treino para a mudança de situação redesenhar só esta linha, e não a lista.
 */
export function CabecalhoDoTreino({ titulo }: { titulo: string }) {
  const { estado, agora } = useEstadoDaSincronizacao();
  const { situacao, pendentes } = useEstadoNaTela(estado);
  const aviso = avisoDaSituacao(situacao);

  let cor = cores.textoFraco;
  if (aviso !== null) {
    cor = cores.texto;
  }

  return (
    <View style={estilos.cabecalho}>
      <View style={estilos.linha}>
        <Text role="heading" style={[textos.titulo, estilos.titulo]}>
          {titulo}
        </Text>
        {situacao !== 'desligada' && (
          <Pressable
            role="button"
            aria-label={`${leituraDoEstado(situacao, pendentes)}. Sincronizar agora`}
            onPress={agora}
            style={({ pressed }) => [estilos.botao, pressed && estilos.apertado]}
          >
            <Icone nome={ICONES[situacao]} tamanho={26} cor={cor} traco={2.2} />
          </Pressable>
        )}
      </View>

      {aviso !== null && (
        <Text role="alert" style={[textos.apoio, estilos.aviso]}>
          {aviso}
        </Text>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  cabecalho: { marginHorizontal: MARGEM },
  linha: { flexDirection: 'row', alignItems: 'center' },
  titulo: { flex: 1 },

  // A área de toque é maior que a linha do título. As margens negativas devolvem a sobra,
  // para o ícone não empurrar nada e encostar na mesma margem dos cartões.
  botao: {
    width: 44,
    height: 44,
    marginVertical: -6,
    marginRight: -9,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  apertado: { backgroundColor: cores.controle },

  aviso: { marginTop: 6, color: cores.textoDoControle },
});
