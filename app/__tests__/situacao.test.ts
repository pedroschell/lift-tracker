import { describe, expect, it } from 'vitest';
import { avisoDaSituacao, esperaParaTrocar, leituraDoEstado, situacaoAoAbrir } from '../src/situacao';
import type { EstadoDaSincronizacao, Situacao } from '../src/sync/sincronizador';

function estado(situacao: Situacao, pendentes: number): EstadoDaSincronizacao {
  return { situacao, pendentes, ultimoSync: null };
}

describe('troca do ícone sem piscar', () => {
  it('começar a enviar espera: envio curto termina antes e o ícone nem muda', () => {
    expect(esperaParaTrocar('salvo', 'enviando')).toBeGreaterThanOrEqual(800);
    expect(esperaParaTrocar('a_enviar', 'enviando')).toBeGreaterThanOrEqual(800);
  });

  it('o ícone de enviando, quando aparece, fica tempo de ser visto', () => {
    expect(esperaParaTrocar('enviando', 'salvo')).toBeGreaterThanOrEqual(500);
    expect(esperaParaTrocar('enviando', 'sem_conexao')).toBeGreaterThanOrEqual(500);
  });

  it('as outras trocas são na hora', () => {
    expect(esperaParaTrocar('salvo', 'a_enviar')).toBe(0);
    expect(esperaParaTrocar('a_enviar', 'salvo')).toBe(0);
    expect(esperaParaTrocar('sem_conexao', 'salvo')).toBe(0);
    expect(esperaParaTrocar('desligada', 'token')).toBe(0);
  });
});

describe('ícone ao abrir o app', () => {
  it('o envio de abertura não aparece: vale o que se sabe das mudanças guardadas', () => {
    expect(situacaoAoAbrir(estado('enviando', 0))).toBe('salvo');
    expect(situacaoAoAbrir(estado('enviando', 3))).toBe('a_enviar');
  });

  it('qualquer outra situação aparece como está', () => {
    expect(situacaoAoAbrir(estado('sem_conexao', 3))).toBe('sem_conexao');
    expect(situacaoAoAbrir(estado('desligada', 0))).toBe('desligada');
  });
});

describe('o que o leitor de tela diz', () => {
  it('conta as mudanças que faltam enviar, com singular e plural', () => {
    expect(leituraDoEstado('a_enviar', 1)).toBe('1 mudança a enviar');
    expect(leituraDoEstado('a_enviar', 3)).toBe('3 mudanças a enviar');
  });

  it('sem conexão, diz que nada se perdeu e quantas esperam', () => {
    expect(leituraDoEstado('sem_conexao', 3)).toBe('Sem conexão com o servidor, 3 mudanças a enviar');
    expect(leituraDoEstado('sem_conexao', 0)).toBe('Sem conexão com o servidor, nada a enviar');
  });

  it('parada por token ou recusa, diz que parou nos dois sentidos, e não só o envio', () => {
    expect(leituraDoEstado('token', 0)).toBe('Sincronização parada, nada a enviar');
    expect(leituraDoEstado('recusado', 2)).toBe('Sincronização parada, 2 mudanças a enviar');
  });
});

describe('frase sob o título', () => {
  it('só aparece no que depende da pessoa para resolver', () => {
    expect(avisoDaSituacao('token')).toMatch(/token/);
    expect(avisoDaSituacao('recusado')).toMatch(/recusou/);

    for (const situacao of ['desligada', 'enviando', 'salvo', 'a_enviar', 'sem_conexao'] as Situacao[]) {
      expect(avisoDaSituacao(situacao)).toBeNull();
    }
  });
});
