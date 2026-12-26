import { useFonts } from 'expo-font';
import { StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { cores, FONTES, LARGURA_MAXIMA, MARGEM, textos } from './src/tema';

export default function App() {
  const [fontesProntas, erroDasFontes] = useFonts(FONTES);

  // Sem a fonte o app abre com a letra do sistema.
  const podeMostrar = fontesProntas || erroDasFontes !== null;

  return (
    <SafeAreaProvider style={estilos.fundo}>
      <StatusBar barStyle="light-content" />
      <View style={estilos.moldura}>
        {podeMostrar && (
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
});
