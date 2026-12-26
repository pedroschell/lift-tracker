import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import { StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Banco } from './src/db/banco';
import { abrirBanco } from './src/db/bancoExpo';
import { aplicarSchema } from './src/db/schema';
import { semear } from './src/db/seed';
import { cores, FONTES, LARGURA_MAXIMA, MARGEM, textos } from './src/tema';

export default function App() {
  const [banco, setBanco] = useState<Banco | null>(null);
  const [erroDeAbertura, setErroDeAbertura] = useState<string>('');
  const [fontesProntas, erroDasFontes] = useFonts(FONTES);

  // O banco abre uma vez. Schema e semente podem rodar de novo sem mudar nada, então
  // rodar em toda abertura é seguro e dispensa tela de primeira execução.
  useEffect(() => {
    let cancelado = false;

    async function prepararBanco(): Promise<void> {
      try {
        const aberto = await abrirBanco();
        aplicarSchema(aberto);
        semear(aberto);

        if (!cancelado) {
          setBanco(aberto);
        }
      } catch (falha) {
        // Falha ao abrir o banco vira texto na tela, nunca tela em branco:
        // tela em branco não diz nada sobre o que aconteceu.
        if (!cancelado) {
          setErroDeAbertura(String(falha));
        }
      }
    }

    prepararBanco();

    return () => {
      cancelado = true;
    };
  }, []);

  // Sem a fonte o app abre com a letra do sistema. Só o banco é indispensável.
  const podeMostrar = fontesProntas || erroDasFontes !== null;

  return (
    <SafeAreaProvider style={estilos.fundo}>
      <StatusBar barStyle="light-content" />
      <View style={estilos.moldura}>
        {erroDeAbertura !== '' && (
          <View style={estilos.erro}>
            <Text style={textos.exercicio}>Não consegui abrir o banco deste aparelho</Text>
            <Text style={[textos.apoio, estilos.detalhe]}>{erroDeAbertura}</Text>
          </View>
        )}
        {banco !== null && podeMostrar && (
          <View style={estilos.inicio}>
            <Text style={textos.titulo}>Lift Tracker</Text>
          </View>
        )}
      </View>
    </SafeAreaProvider>
  );
}

const estilos = StyleSheet.create({
  fundo: { backgroundColor: cores.fundo },
  moldura: { flex: 1, width: '100%', maxWidth: LARGURA_MAXIMA, alignSelf: 'center' },
  inicio: { flex: 1, justifyContent: 'center', padding: MARGEM },
  erro: { flex: 1, justifyContent: 'center', padding: MARGEM },
  detalhe: { marginTop: 8 },
});
