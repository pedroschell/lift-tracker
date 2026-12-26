import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';

import App from './App';

// Só na web, e só em desenvolvimento: o servidor do Expo responde o endereço "/" antes
// de passar pelo metro.config.js, então essa página chega sem os cabeçalhos de isolamento
// que o SQLite exige no navegador. Qualquer outro endereço passa por lá e abre o mesmo app.
const naRaizDaWeb = __DEV__ && Platform.OS === 'web' && window.location.pathname === '/';

if (naRaizDaWeb && window.crossOriginIsolated === false) {
  window.location.replace('/lift');
} else {
  // Registra o App como raiz e prepara o ambiente, no Expo Go ou no app compilado.
  registerRootComponent(App);
}
