import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import { StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProvedorDoApp, type Abas } from './src/contexto';
import type { Banco } from './src/db/banco';
import { abrirBanco } from './src/db/bancoExpo';
import { aplicarSchema } from './src/db/schema';
import { semear } from './src/db/seed';
import { Carga } from './src/screens/Carga';
import { Evolucao } from './src/screens/Evolucao';
import { Icone, type NomeDoIcone } from './src/screens/Icone';
import { Treino } from './src/screens/Treino';
import { ALTURA_DA_BARRA_DE_ABAS, cores, FONTES, LARGURA_MAXIMA, MARGEM, textos } from './src/tema';

const Aba = createBottomTabNavigator<Abas>();

const TEMA: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: cores.laranja,
    background: cores.fundo,
    card: cores.fundo,
    border: cores.linha,
    text: cores.texto,
  },
};

function iconeDaAba(nome: NomeDoIcone) {
  return ({ color }: { color: string }) => <Icone nome={nome} tamanho={25} cor={color} />;
}

function Navegador() {
  const insets = useSafeAreaInsets();

  return (
    <Aba.Navigator
      // A setinha e o botão voltar do Android levam à aba de onde ele veio.
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: cores.laranja,
        tabBarInactiveTintColor: cores.abaInativa,
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: estilos.nomeDaAba,
        tabBarStyle: [estilos.barraDeAbas, { height: ALTURA_DA_BARRA_DE_ABAS + insets.bottom }],
        tabBarItemStyle: estilos.aba,
        // Buscando exercício com o teclado aberto, a lista precisa mais do espaço que as abas.
        tabBarHideOnKeyboard: true,
      }}
    >
      <Aba.Screen name="Treino" component={Treino} options={{ tabBarIcon: iconeDaAba('treino') }} />
      <Aba.Screen name="Carga" component={Carga} options={{ tabBarIcon: iconeDaAba('carga') }} />
      <Aba.Screen
        name="Evolucao"
        component={Evolucao}
        options={{ title: 'Evolução', tabBarIcon: iconeDaAba('evolucao') }}
      />
    </Aba.Navigator>
  );
}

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
          <ProvedorDoApp banco={banco}>
            <NavigationContainer theme={TEMA} documentTitle={{ enabled: false }}>
              <Navegador />
            </NavigationContainer>
          </ProvedorDoApp>
        )}
      </View>
    </SafeAreaProvider>
  );
}

const estilos = StyleSheet.create({
  fundo: { backgroundColor: cores.fundo },
  moldura: { flex: 1, width: '100%', maxWidth: LARGURA_MAXIMA, alignSelf: 'center' },
  erro: { flex: 1, justifyContent: 'center', padding: MARGEM },
  detalhe: { marginTop: 8 },

  barraDeAbas: {
    borderTopWidth: 1,
    borderTopColor: cores.linha,
    backgroundColor: cores.fundo,
    elevation: 0,
  },
  // Desce ícone e nome para o meio da barra; a biblioteca encosta os dois em cima.
  aba: { paddingTop: 7 },
  nomeDaAba: { marginTop: 4, fontFamily: 'Rubik_600SemiBold', fontSize: 12, lineHeight: 15 },
});
