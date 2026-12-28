import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Guarda contra o bug que os testes de comportamento nao podem pegar: o Vitest
 * roda no Node, onde globalThis.crypto existe, e o Hermes do React Native nao
 * instala esse global. Codigo de producao que depende dele passa verde aqui e
 * quebra na primeira abertura do aplicativo no aparelho.
 *
 * A unica forma de gerar id no codigo que roda nos dois lugares e receber o
 * gerador por parametro.
 */
function arquivosDe(pasta: string): string[] {
  const caminhos: string[] = [];
  for (const entrada of readdirSync(pasta, { withFileTypes: true })) {
    const caminho = join(pasta, entrada.name);
    if (entrada.isDirectory()) {
      caminhos.push(...arquivosDe(caminho));
    } else if (caminho.endsWith('.ts') || caminho.endsWith('.tsx')) {
      caminhos.push(caminho);
    }
  }
  return caminhos;
}

describe('geracao de id', () => {
  it('nenhum arquivo de src/db ou src/sync usa globalThis.crypto', () => {
    const suspeitos: string[] = [];

    for (const caminho of [...arquivosDe('src/db'), ...arquivosDe('src/sync')]) {
      const conteudo = readFileSync(caminho, 'utf8');
      if (conteudo.includes('globalThis.crypto')) {
        suspeitos.push(caminho);
      }
    }

    expect(suspeitos).toEqual([]);
  });

  it('o gerador de id do dispositivo vem do expo-crypto, nao de um global', () => {
    const conteudo = readFileSync('src/db/id.ts', 'utf8');

    expect(conteudo).toContain("from 'expo-crypto'");
    expect(conteudo).not.toContain('globalThis');
  });
});
