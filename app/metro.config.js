const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// O expo-sqlite na web carrega o SQLite por WebAssembly. Sem registrar .wasm
// como asset, o Metro não resolve "./wa-sqlite/wa-sqlite.wasm" e o bundle da
// web quebra. No nativo isso não tem efeito nenhum.
config.resolver.assetExts.push('wasm');

// As chamadas síncronas do expo-sqlite na web usam SharedArrayBuffer, e o navegador
// só libera esse recurso em página isolada das outras. São estes dois cabeçalhos que
// pedem o isolamento; sem eles a primeira consulta estoura.
const middlewareAnterior = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, servidor) => {
  let atual = middleware;
  if (middlewareAnterior) {
    atual = middlewareAnterior(middleware, servidor);
  }

  return (requisicao, resposta, proximo) => {
    resposta.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    resposta.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    return atual(requisicao, resposta, proximo);
  };
};

module.exports = config;
