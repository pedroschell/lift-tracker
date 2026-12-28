import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { novoIdDeTeste } from './bancoNode';
import { conteudo, linhaLocal, novoAparelho, type Aparelho } from './syncServidorFalso';
import { atualizarLinha } from '../src/db/queries';
import { concluirSerie, desfazerUltimaSerie, sessaoDoDia, seriesDaSessao } from '../src/db/sessaoDoDia';
import { criarExercicio } from '../src/db/treino';
import { contarPendentes, type Rede, type SyncConfig } from '../src/sync/queue';
import { redePorFetch } from '../src/sync/rede';
import { TREINOS_INICIAIS, porNoTreino } from './treinosDeTeste';

const API = process.env.API_DE_TESTE ?? '';
const TOKEN = process.env.TOKEN_DE_TESTE ?? '';
const SEM_API = API === '' || TOKEN === '';
const CONFIG: SyncConfig = { baseUrl: API, token: TOKEN };

const PERNAS = TREINOS_INICIAIS[2];
const ITEM = PERNAS.itens[0];

/**
 * Os dois aparelhos contra a API de verdade, pela mesma rede que o aplicativo usa:
 *
 *   API_DE_TESTE=http://localhost:8080 TOKEN_DE_TESTE=<token> npx vitest run __tests__/syncReal.test.ts
 *
 * Suba a API apontando para o banco lifttracker_test, nunca para o lifttracker. O que
 * uma rodada grava continua lá na seguinte, então nenhum teste conta linhas do servidor:
 * compara um aparelho com o outro.
 */
describe.skipIf(SEM_API)('API de verdade (pulado sem API_DE_TESTE e TOKEN_DE_TESTE)', () => {
  let antigo: Aparelho;

  function fazerSerie(aparelho: Aparelho, pesoKg: number): string {
    const agora = new Date();
    concluirSerie(
      aparelho.banco,
      { routineId: PERNAS.id, exerciseId: ITEM.exercicioId, weightKg: pesoKg, reps: 8 },
      novoIdDeTeste,
      agora,
    );
    const sessao = sessaoDoDia(aparelho.banco, PERNAS.id, agora);
    const series = aparelho.banco.consultar<{ id: string }>(
      'select id from set_log where session_id = ? order by set_number desc',
      [sessao],
    );
    return series[0].id;
  }

  beforeEach(async () => {
    antigo = novoAparelho(redePorFetch, CONFIG);
    await antigo.sincronizar();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('celular novo recebe tudo igual, inclusive treino editado e série excluída', async () => {
    const criado = criarExercicio(
      antigo.banco,
      // 15,88 kg é uma barra de 35 libras: dois decimais que precisam voltar iguais.
      { nome: `Exercício ${novoIdDeTeste()}`, grupo: 'Pernas', equipamento: 'barbell', barraKg: 15.88 },
      novoIdDeTeste,
      new Date(),
    );
    if (criado.ok === false) {
      throw new Error(criado.motivo);
    }
    porNoTreino(antigo.banco, PERNAS.id, criado.id, novoIdDeTeste, new Date());
    fazerSerie(antigo, 62.5);
    const excluida = fazerSerie(antigo, 18.38);
    const sessao = sessaoDoDia(antigo.banco, PERNAS.id, new Date()) ?? '';
    const antesDeDesfazer = seriesDaSessao(antigo.banco, sessao, ITEM.exercicioId).length;
    desfazerUltimaSerie(antigo.banco, sessao, ITEM.exercicioId, new Date());

    expect(await antigo.sincronizar()).toMatchObject({ ok: true, recebidas: 0 });

    const novo = novoAparelho(redePorFetch, CONFIG);
    const resultado = await novo.sincronizar();

    expect(resultado).toMatchObject({ ok: true, enviadas: 0 });
    expect(conteudo(novo.banco)).toEqual(conteudo(antigo.banco));
    expect(linhaLocal(novo.banco, 'exercise', criado.id)).toMatchObject({ equipment: 'barbell', bar_weight_kg: 15.88 });
    expect(linhaLocal(novo.banco, 'set_log', excluida).deleted_at).not.toBeNull();
    expect(seriesDaSessao(novo.banco, sessao, ITEM.exercicioId)).toHaveLength(antesDeDesfazer - 1);
    expect(novo.avisos()).toBe(1);
  });

  it('eco do próprio envio volta idêntico do Postgres e não conta como recebida', async () => {
    fazerSerie(antigo, 72.75);
    // A série, e a sessão do dia se nenhum teste anterior a criou neste servidor.
    const aEnviar = contarPendentes(antigo.banco);

    expect(await antigo.sincronizar()).toEqual({ ok: true, enviadas: aEnviar, recebidas: 0 });
    expect(await antigo.sincronizar()).toEqual({ ok: true, enviadas: 0, recebidas: 0 });
    expect(antigo.avisos()).toBeLessThanOrEqual(1);
  });

  it('semente intocada dá lugar à do servidor, e a editada aqui sobe', async () => {
    const outroItem = PERNAS.itens[1];
    atualizarLinha(antigo.banco, 'routine_exercise', ITEM.id, { target_reps: 21 }, new Date());
    await antigo.sincronizar();

    const novo = novoAparelho(redePorFetch, CONFIG);
    atualizarLinha(novo.banco, 'routine_exercise', outroItem.id, { target_reps: 33 }, new Date());
    await novo.sincronizar();
    await antigo.sincronizar();

    expect(linhaLocal(novo.banco, 'routine_exercise', ITEM.id).target_reps).toBe(21);
    expect(linhaLocal(antigo.banco, 'routine_exercise', outroItem.id).target_reps).toBe(33);
    expect(conteudo(antigo.banco)).toEqual(conteudo(novo.banco));
  });

  it('edição feita durante o envio continua pendente e sobe na próxima', async () => {
    const serie = fazerSerie(antigo, 60);
    const corrigirNoMeioDoEnvio: Rede = (pedido) => {
      if (pedido.metodo === 'POST') {
        atualizarLinha(antigo.banco, 'set_log', serie, { weight_kg: 70 }, new Date());
      }
      return redePorFetch(pedido);
    };

    await antigo.sincronizar(corrigirNoMeioDoEnvio);
    expect(contarPendentes(antigo.banco)).toBe(1);

    expect(await antigo.sincronizar()).toEqual({ ok: true, enviadas: 1, recebidas: 0 });
    const novo = novoAparelho(redePorFetch, CONFIG);
    await novo.sincronizar();
    expect(linhaLocal(novo.banco, 'set_log', serie).weight_kg).toBe(70);
  });

  it('linha de outro aparelho que entra entre o GET e o POST não se perde', async () => {
    const novo = novoAparelho(redePorFetch, CONFIG);
    await novo.sincronizar();
    fazerSerie(antigo, 60);
    atualizarLinha(novo.banco, 'routine', PERNAS.id, { name: `Pernas ${novoIdDeTeste()}` }, new Date());

    const outroEnviaAntes: Rede = async (pedido) => {
      if (pedido.metodo === 'POST') {
        await novo.sincronizar();
      }
      return redePorFetch(pedido);
    };
    await antigo.sincronizar(outroEnviaAntes);

    expect(await antigo.sincronizar()).toEqual({ ok: true, enviadas: 0, recebidas: 1 });
    await novo.sincronizar();
    expect(conteudo(antigo.banco)).toEqual(conteudo(novo.banco));
  });

  it('servidor gravou e a resposta se perdeu: na próxima o aparelho reconhece e não reenvia', async () => {
    fazerSerie(antigo, 60);
    const respostaPerdida: Rede = async (pedido) => {
      const resposta = await redePorFetch(pedido);
      if (pedido.metodo === 'POST') {
        throw new TypeError('Network request failed');
      }
      return resposta;
    };

    expect(await antigo.sincronizar(respostaPerdida)).toEqual({ ok: false, motivo: 'rede' });
    expect(await antigo.sincronizar()).toEqual({ ok: true, enviadas: 0, recebidas: 0 });
    expect(contarPendentes(antigo.banco)).toBe(0);
  });

  it('aparelho que vinha de outro servidor não perde nada ao chegar neste', async () => {
    fazerSerie(antigo, 60);
    const aEnviar = contarPendentes(antigo.banco);
    const antes = conteudo(antigo.banco);
    antigo.banco.rodar('update sync_state set server_id = ?, cursor = 999999', [novoIdDeTeste()]);

    expect(await antigo.sincronizar()).toMatchObject({ ok: true, enviadas: aEnviar, recebidas: 0 });

    expect(conteudo(antigo.banco)).toEqual(antes);
    const novo = novoAparelho(redePorFetch, CONFIG);
    await novo.sincronizar();
    expect(conteudo(novo.banco)).toEqual(antes);
  });

  it('token errado, lote recusado e servidor fora do ar têm cada um o seu motivo', async () => {
    const avisos = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const semToken = novoAparelho(redePorFetch, { baseUrl: API, token: 'outro' });
    expect(await semToken.sincronizar()).toEqual({ ok: false, motivo: 'token' });

    const semServidor = novoAparelho(redePorFetch, { baseUrl: 'http://localhost:1', token: TOKEN });
    expect(await semServidor.sincronizar()).toEqual({ ok: false, motivo: 'rede' });

    // Direto no banco, porque o aplicativo não deixaria digitar este peso.
    const serie = fazerSerie(antigo, 60);
    atualizarLinha(antigo.banco, 'set_log', serie, { weight_kg: 70000 }, new Date());
    expect(await antigo.sincronizar()).toEqual({ ok: false, motivo: 'recusado' });
    expect(String(avisos.mock.calls)).toContain('weight_kg');
  });
});
