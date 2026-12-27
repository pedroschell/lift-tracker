import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { novoIdDeTeste } from './bancoNode';
import { novoAparelho, servidorFalso, type Aparelho, type ServidorFalso } from './syncServidorFalso';
import { guardarFoto } from '../src/db/foto';
import { concluirSerie } from '../src/db/sessaoDoDia';
import type { ResultadoSync } from '../src/sync/queue';
import { criarSincronizador, type EstadoDaSincronizacao, type Sincronizador } from '../src/sync/sincronizador';
import { TREINOS_INICIAIS } from './treinosDeTeste';

const COSTAS = TREINOS_INICIAIS[0];

type Execucao = { terminar: (resultado: ResultadoSync) => Promise<void> };

/**
 * A regra de quando sincronizar, com o relógio na mão do teste. Cada execução fica
 * parada até o teste mandar terminar, para dar tempo de pedir outra no meio dela.
 */
describe('quando sincronizar', () => {
  let servidor: ServidorFalso;
  let aparelho: Aparelho;
  let execucoes: Execucao[];
  let estados: EstadoDaSincronizacao[];
  let sincronizador: Sincronizador;

  function gravarSerie(): void {
    concluirSerie(
      aparelho.banco,
      { routineId: COSTAS.id, exerciseId: COSTAS.itens[0].exercicioId, weightKg: null, reps: 8 },
      novoIdDeTeste,
      new Date(),
    );
    sincronizador.depoisDeGravar();
  }

  function situacoes(): string[] {
    return estados.map((estado) => estado.situacao);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    servidor = servidorFalso();
    aparelho = novoAparelho(servidor.rede);
    execucoes = [];
    estados = [];

    function executar(): Promise<ResultadoSync> {
      return new Promise((resolver) => {
        execucoes.push({
          terminar: async (resultado) => {
            if (resultado.ok) {
              await aparelho.sincronizar();
            }
            resolver(resultado);
            await vi.advanceTimersByTimeAsync(0);
          },
        });
      });
    }

    sincronizador = criarSincronizador(aparelho.banco, executar, (estado) => estados.push(estado));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const DEU_CERTO: ResultadoSync = { ok: true, enviadas: 1, recebidas: 0 };

  it('antes da primeira execução, mostra o que se sabe do banco', () => {
    expect(sincronizador.estado()).toEqual({ situacao: 'salvo', pendentes: 0, ultimoSync: null });

    gravarSerie();
    expect(sincronizador.estado()).toEqual({ situacao: 'a_enviar', pendentes: 2, ultimoSync: null });
  });

  it('agora executa na hora: enviando e, quando termina, salvo com a hora do envio', async () => {
    gravarSerie();
    sincronizador.agora();
    expect(sincronizador.estado().situacao).toBe('enviando');

    await execucoes[0].terminar(DEU_CERTO);

    expect(sincronizador.estado()).toMatchObject({ situacao: 'salvo', pendentes: 0 });
    expect(sincronizador.estado().ultimoSync).not.toBeNull();
    expect(situacoes()).toEqual(['a_enviar', 'enviando', 'salvo']);
  });

  it('depois de gravar, espera 3 segundos da última gravação e executa uma vez só', async () => {
    gravarSerie();
    await vi.advanceTimersByTimeAsync(2000);
    gravarSerie();
    await vi.advanceTimersByTimeAsync(2999);
    expect(execucoes).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1);
    expect(execucoes).toHaveLength(1);

    await execucoes[0].terminar(DEU_CERTO);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(execucoes).toHaveLength(1);
  });

  it('pedidos durante uma execução não correm juntos e viram uma só, ao terminar', async () => {
    sincronizador.agora();
    sincronizador.agora();
    sincronizador.agora();
    expect(execucoes).toHaveLength(1);

    await execucoes[0].terminar(DEU_CERTO);
    expect(execucoes).toHaveLength(2);
    expect(sincronizador.estado().situacao).toBe('enviando');

    await execucoes[1].terminar(DEU_CERTO);
    expect(execucoes).toHaveLength(2);
    expect(sincronizador.estado().situacao).toBe('salvo');
  });

  it('os 3 segundos que vencem durante uma execução também esperam a vez', async () => {
    sincronizador.agora();
    gravarSerie();
    await vi.advanceTimersByTimeAsync(3000);
    expect(execucoes).toHaveLength(1);

    await execucoes[0].terminar({ ok: false, motivo: 'rede' });
    expect(execucoes).toHaveLength(2);
  });

  it('pedir agora com um envio agendado adianta, e não repete depois', async () => {
    gravarSerie();
    await vi.advanceTimersByTimeAsync(1000);
    sincronizador.agora();
    await execucoes[0].terminar(DEU_CERTO);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(execucoes).toHaveLength(1);
  });

  it('gravação que chega depois do envio volta para a enviar, e sobe sozinha', async () => {
    sincronizador.agora();
    await execucoes[0].terminar(DEU_CERTO);
    gravarSerie();
    expect(sincronizador.estado()).toMatchObject({ situacao: 'a_enviar', pendentes: 2 });

    await vi.advanceTimersByTimeAsync(3000);
    await execucoes[1].terminar(DEU_CERTO);
    expect(sincronizador.estado()).toMatchObject({ situacao: 'salvo', pendentes: 0 });
  });

  it('o que foi gravado no meio de um envio que deu certo continua a enviar', async () => {
    const semGravarNada: ResultadoSync = { ok: false, motivo: 'rede' };
    sincronizador.agora();
    await execucoes[0].terminar(DEU_CERTO);

    // A execução termina bem, mas esta série não estava no lote dela.
    vi.spyOn(aparelho, 'sincronizar').mockResolvedValue(semGravarNada);
    sincronizador.agora();
    gravarSerie();
    expect(sincronizador.estado().situacao).toBe('enviando');
    await execucoes[1].terminar(DEU_CERTO);

    expect(sincronizador.estado()).toMatchObject({ situacao: 'a_enviar', pendentes: 2 });
  });

  it('cada motivo de falha tem a situação dele, e 5xx parece falta de conexão', async () => {
    const casos = [
      { motivo: 'rede', situacao: 'sem_conexao' },
      { motivo: 'servidor', situacao: 'sem_conexao' },
      { motivo: 'token', situacao: 'token' },
      { motivo: 'recusado', situacao: 'recusado' },
    ] as const;

    for (const [indice, { motivo, situacao }] of casos.entries()) {
      sincronizador.agora();
      await execucoes[indice].terminar({ ok: false, motivo });
      expect(sincronizador.estado().situacao).toBe(situacao);
    }
  });

  it('gravar com o problema ainda de pé não apaga o aviso: só o resultado seguinte muda', async () => {
    sincronizador.agora();
    await execucoes[0].terminar({ ok: false, motivo: 'token' });

    gravarSerie();
    expect(sincronizador.estado()).toMatchObject({ situacao: 'token', pendentes: 2 });

    await vi.advanceTimersByTimeAsync(3000);
    await execucoes[1].terminar(DEU_CERTO);
    expect(sincronizador.estado().situacao).toBe('salvo');
  });

  it('guardar só a foto, que não sobe, continua salvo', async () => {
    guardarFoto(aparelho.banco, COSTAS.itens[0].exercicioId, 'a.jpg', new Date());
    sincronizador.depoisDeGravar();

    expect(sincronizador.estado()).toMatchObject({ situacao: 'salvo', pendentes: 0 });
  });

  it('parar cancela o que estava agendado', async () => {
    gravarSerie();
    sincronizador.parar();

    await vi.advanceTimersByTimeAsync(60_000);
    expect(execucoes).toHaveLength(0);
  });
});
