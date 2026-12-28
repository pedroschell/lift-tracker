import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bancoDeTeste, novoIdDeTeste } from './bancoNode';
import {
  CONFIG,
  conteudo,
  cursorLocal,
  linhaLocal,
  novoAparelho,
  servidorFalso,
  type Aparelho,
  type ServidorFalso,
} from './syncServidorFalso';
import { guardarFoto, fotosDosExercicios } from '../src/db/foto';
import { atualizarLinha, exerciciosDaRotina, rotinas } from '../src/db/queries';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import { concluirSerie, desfazerUltimaSerie, sessaoDoDia, seriesDaSessao } from '../src/db/sessaoDoDia';
import { criarExercicio } from '../src/db/treino';
import { coletarPendentes, contarPendentes, sincronizar, type Rede } from '../src/sync/queue';
import type { Lote } from '../src/sync/tabelas';
import { TREINOS_INICIAIS, porNoTreino, tirarDoTreino } from './treinosDeTeste';

const AGORA = new Date('2026-12-24T10:00:00.000Z');

const COSTAS = TREINOS_INICIAIS[0].id;
const [ITEM_BARRA_FIXA, ITEM_REMADA] = TREINOS_INICIAIS[0].itens;
const SUPINO = 'c1ea3602-a557-5239-9356-f1abacae47d4';

function depoisDe(minutos: number): Date {
  return new Date(AGORA.getTime() + minutos * 60_000);
}

function fazerSerie(aparelho: Aparelho, pesoKg: number, quando: Date): void {
  concluirSerie(
    aparelho.banco,
    { routineId: COSTAS, exerciseId: ITEM_REMADA.exercicioId, weightKg: pesoKg, reps: 10 },
    novoIdDeTeste,
    quando,
  );
}

function idsDasSeries(aparelho: Aparelho): string[] {
  const linhas = aparelho.banco.consultar<{ id: string }>('select id from set_log order by set_number');
  return linhas.map((linha) => linha.id);
}

describe('dois aparelhos e um servidor', () => {
  let servidor: ServidorFalso;
  let antigo: Aparelho;

  beforeEach(() => {
    servidor = servidorFalso();
    antigo = novoAparelho(servidor.rede);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('os treinos prontos que ficaram no servidor não aparecem num celular novo, e saem de lá', async () => {
    await antigo.sincronizar();
    expect(servidor.linha(COSTAS)?.deleted_at).toBeNull();
    const novo = bancoDeTeste();
    aplicarSchema(novo);
    semear(novo);

    // O que o app faz ao receber: semear de novo, antes de a tela reler o banco.
    await sincronizar(novo, CONFIG, servidor.rede, () => semear(novo));

    expect(rotinas(novo)).toEqual([]);
    expect(servidor.linha(COSTAS)?.deleted_at).not.toBeNull();
    expect(contarPendentes(novo)).toBe(0);
  });

  it('celular novo recebe tudo, inclusive treino editado e série excluída', async () => {
    porNoTreino(antigo.banco, COSTAS, SUPINO, novoIdDeTeste, AGORA);
    tirarDoTreino(antigo.banco, COSTAS, ITEM_BARRA_FIXA.exercicioId, novoIdDeTeste, AGORA);
    criarExercicio(
      antigo.banco,
      { nome: 'Remada no cavalinho', grupo: 'Costas', equipamento: 'barbell', barraKg: 0 },
      novoIdDeTeste,
      AGORA,
    );
    fazerSerie(antigo, 60, depoisDe(1));
    fazerSerie(antigo, 62.5, depoisDe(4));
    fazerSerie(antigo, 65, depoisDe(7));
    const sessao = sessaoDoDia(antigo.banco, COSTAS, AGORA) ?? '';
    desfazerUltimaSerie(antigo.banco, sessao, ITEM_REMADA.exercicioId, depoisDe(8));
    await antigo.sincronizar();

    const novo = novoAparelho(servidor.rede);
    const resultado = await novo.sincronizar();

    // 1 exercício criado, 1 item posto, 1 item tirado, 1 sessão e 3 séries.
    expect(resultado).toEqual({ ok: true, enviadas: 0, recebidas: 7 });
    expect(conteudo(novo.banco)).toEqual(conteudo(antigo.banco));
    expect(exerciciosDaRotina(novo.banco, COSTAS)).toEqual(exerciciosDaRotina(antigo.banco, COSTAS));
    expect(seriesDaSessao(novo.banco, sessao, ITEM_REMADA.exercicioId)).toHaveLength(2);
    expect(idsDasSeries(novo)).toHaveLength(3);
    expect(contarPendentes(novo.banco)).toBe(0);
    expect(novo.avisos()).toBe(1);
  });

  it('semente intocada dá lugar à do servidor, e a editada aqui sobe', async () => {
    atualizarLinha(antigo.banco, 'routine_exercise', ITEM_BARRA_FIXA.id, { target_sets: 6 }, AGORA);
    await antigo.sincronizar();

    const novo = novoAparelho(servidor.rede);
    atualizarLinha(novo.banco, 'routine_exercise', ITEM_REMADA.id, { target_sets: 2 }, AGORA);
    const resultado = await novo.sincronizar();

    expect(resultado).toEqual({ ok: true, enviadas: 1, recebidas: 1 });
    expect(linhaLocal(novo.banco, 'routine_exercise', ITEM_BARRA_FIXA.id).target_sets).toBe(6);
    expect(servidor.linha(ITEM_REMADA.id)?.target_sets).toBe(2);

    await antigo.sincronizar();
    expect(conteudo(antigo.banco)).toEqual(conteudo(novo.banco));
  });

  it('as duas pontas editam a mesma linha: vale a última que chegar ao servidor', async () => {
    await antigo.sincronizar();
    const novo = novoAparelho(servidor.rede);
    await novo.sincronizar();

    // O relógio do antigo está adiantado, e isso não pode decidir nada.
    atualizarLinha(antigo.banco, 'routine_exercise', ITEM_REMADA.id, { target_reps: 6 }, depoisDe(600));
    atualizarLinha(novo.banco, 'routine_exercise', ITEM_REMADA.id, { target_reps: 15 }, AGORA);
    await antigo.sincronizar();
    await novo.sincronizar();
    await antigo.sincronizar();

    expect(servidor.linha(ITEM_REMADA.id)?.target_reps).toBe(15);
    expect(conteudo(antigo.banco)).toEqual(conteudo(novo.banco));
  });

  it('edição feita durante o envio continua pendente e sobe na próxima', async () => {
    fazerSerie(antigo, 60, AGORA);
    const [serie] = idsDasSeries(antigo);
    const corrigirNoMeioDoEnvio: Rede = (pedido) => {
      if (pedido.metodo === 'POST') {
        atualizarLinha(antigo.banco, 'set_log', serie, { weight_kg: 70 }, AGORA);
      }
      return servidor.rede(pedido);
    };

    await antigo.sincronizar(corrigirNoMeioDoEnvio);
    expect(contarPendentes(antigo.banco)).toBe(1);
    expect(servidor.linha(serie)?.weight_kg).toBe(60);

    // Aqui o GET devolve a versão antiga, a de 60, e ela não pode passar por cima.
    const resultado = await antigo.sincronizar();
    expect(resultado).toEqual({ ok: true, enviadas: 1, recebidas: 0 });
    expect(linhaLocal(antigo.banco, 'set_log', serie).weight_kg).toBe(70);
    expect(servidor.linha(serie)?.weight_kg).toBe(70);
  });

  it('edição feita enquanto o GET está no ar não é atropelada pela resposta dele', async () => {
    await antigo.sincronizar();
    const novo = novoAparelho(servidor.rede);
    await novo.sincronizar();
    atualizarLinha(novo.banco, 'routine_exercise', ITEM_REMADA.id, { target_sets: 9 }, AGORA);
    await novo.sincronizar();

    const editarNoMeioDaLeitura: Rede = async (pedido) => {
      const resposta = await servidor.rede(pedido);
      if (pedido.metodo === 'GET') {
        atualizarLinha(antigo.banco, 'routine_exercise', ITEM_REMADA.id, { target_sets: 5 }, AGORA);
      }
      return resposta;
    };
    await antigo.sincronizar(editarNoMeioDaLeitura);

    expect(linhaLocal(antigo.banco, 'routine_exercise', ITEM_REMADA.id).target_sets).toBe(5);
    expect(servidor.linha(ITEM_REMADA.id)?.target_sets).toBe(5);
  });

  it('falha no meio da aplicação não deixa metade gravada nem anda o cursor', async () => {
    await antigo.sincronizar();
    const novo = novoAparelho(servidor.rede);
    await novo.sincronizar();
    porNoTreino(antigo.banco, COSTAS, SUPINO, novoIdDeTeste, AGORA);
    fazerSerie(antigo, 60, AGORA);
    await antigo.sincronizar();

    const antes = conteudo(novo.banco);
    const cursorAntes = cursorLocal(novo.banco);
    const semASessao: Rede = async (pedido) => {
      const resposta = await servidor.rede(pedido);
      const corpo = resposta.body as Lote;
      // A série é a última a entrar. Sem a sessão dela, a chave estrangeira recusa.
      return { status: resposta.status, body: { ...corpo, sessions: [] } };
    };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const resultado = await novo.sincronizar(semASessao);

    expect(resultado).toEqual({ ok: false, motivo: 'servidor' });
    expect(conteudo(novo.banco)).toEqual(antes);
    expect(cursorLocal(novo.banco)).toBe(cursorAntes);
    expect(novo.avisos()).toBe(0);

    // Com o cursor parado, a próxima tentativa traz tudo de novo e completa.
    expect(await novo.sincronizar()).toEqual({ ok: true, enviadas: 0, recebidas: 3 });
    expect(conteudo(novo.banco)).toEqual(conteudo(antigo.banco));
  });

  it('server_id novo reenvia tudo e não apaga nada', async () => {
    fazerSerie(antigo, 60, AGORA);
    await antigo.sincronizar();
    await antigo.sincronizar();
    const antes = conteudo(antigo.banco);
    const totalAntes = servidor.total();

    servidor.recriar();
    servidor.chamadas.length = 0;
    const resultado = await antigo.sincronizar();

    // O cursor antigo não vale no servidor novo, então ele pergunta outra vez, do zero.
    expect(servidor.chamadas).toEqual([`GET ${totalAntes}`, 'GET 0', `POST ${totalAntes}`]);
    expect(resultado).toEqual({ ok: true, enviadas: totalAntes, recebidas: 0 });
    expect(conteudo(antigo.banco)).toEqual(antes);

    const novo = novoAparelho(servidor.rede);
    await novo.sincronizar();
    expect(conteudo(novo.banco)).toEqual(antes);

    // Reconhecido o servidor, a vida volta ao normal: ele não recomeça a cada vez.
    servidor.chamadas.length = 0;
    await antigo.sincronizar();
    await antigo.sincronizar();
    expect(servidor.chamadas).toEqual(['GET 0', `GET ${totalAntes}`]);
  });

  it('server_id novo com a rede caindo no meio: a tentativa seguinte completa', async () => {
    fazerSerie(antigo, 60, AGORA);
    await antigo.sincronizar();
    await antigo.sincronizar();
    const antes = conteudo(antigo.banco);
    servidor.recriar();
    // Outro aparelho chega antes, com linhas que o cursor antigo pularia calado.
    const outro = novoAparelho(servidor.rede);
    fazerSerie(outro, 80, depoisDe(1));
    await outro.sincronizar();

    let chamadas = 0;
    const caiNaSegunda: Rede = (pedido) => {
      chamadas = chamadas + 1;
      if (chamadas === 2) {
        return Promise.reject(new TypeError('Network request failed'));
      }
      return servidor.rede(pedido);
    };
    expect(await antigo.sincronizar(caiNaSegunda)).toEqual({ ok: false, motivo: 'rede' });
    expect(conteudo(antigo.banco)).toEqual(antes);

    expect(await antigo.sincronizar()).toMatchObject({ ok: true, enviadas: 2, recebidas: 2 });
    await outro.sincronizar();
    expect(conteudo(outro.banco)).toEqual(conteudo(antigo.banco));
  });

  it('campo que a API não mandou para tudo, em vez de apagar o valor daqui', async () => {
    await antigo.sincronizar();
    const avisos = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const semBarra: Rede = async (pedido) => {
      const resposta = await servidor.rede(pedido);
      const corpo = resposta.body as Lote;
      const exercicios = corpo.exercises.map(({ bar_weight_kg, ...resto }) => resto);
      return { status: resposta.status, body: { ...corpo, exercises: exercicios } };
    };

    expect(await antigo.sincronizar(semBarra)).toEqual({ ok: false, motivo: 'servidor' });
    expect(String(avisos.mock.calls)).toContain('O servidor não mandou bar_weight_kg em exercise');
  });

  it('no primeiro contato não baixa o histórico duas vezes', async () => {
    await antigo.sincronizar();
    servidor.chamadas.length = 0;

    await novoAparelho(servidor.rede).sincronizar();

    expect(servidor.chamadas).toEqual(['GET 0']);
  });

  it('eco do próprio envio dá recebidas zero e não faz a tela reler', async () => {
    fazerSerie(antigo, 60, AGORA);
    const primeira = await antigo.sincronizar();
    const segunda = await antigo.sincronizar();

    expect(primeira).toEqual({ ok: true, enviadas: servidor.total(), recebidas: 0 });
    expect(segunda).toEqual({ ok: true, enviadas: 0, recebidas: 0 });
    expect(cursorLocal(antigo.banco)).toBe(servidor.total());
    expect(antigo.avisos()).toBe(0);
  });

  it('data que chega em outro formato é gravada no formato do aparelho, e continua sendo eco', async () => {
    const comMilissegundosZerados = new Date('2026-12-24T10:00:00.000Z');
    fazerSerie(antigo, 60, comMilissegundosZerados);
    await antigo.sincronizar();
    const antes = conteudo(antigo.banco);

    const semMilissegundos: Rede = async (pedido) => {
      const resposta = await servidor.rede(pedido);
      const texto = JSON.stringify(resposta.body).replaceAll('.000Z', '+00:00');
      return { status: resposta.status, body: JSON.parse(texto) };
    };

    expect(await antigo.sincronizar(semMilissegundos)).toEqual({ ok: true, enviadas: 0, recebidas: 0 });
    expect(conteudo(antigo.banco)).toEqual(antes);

    const novo = novoAparelho(semMilissegundos);
    await novo.sincronizar();
    expect(conteudo(novo.banco)).toEqual(antes);
  });

  it('servidor gravou e a resposta se perdeu: na próxima o aparelho reconhece e não reenvia', async () => {
    fazerSerie(antigo, 60, AGORA);
    const respostaPerdida: Rede = async (pedido) => {
      const resposta = await servidor.rede(pedido);
      if (pedido.metodo === 'POST') {
        throw new TypeError('Network request failed');
      }
      return resposta;
    };

    expect(await antigo.sincronizar(respostaPerdida)).toEqual({ ok: false, motivo: 'rede' });
    expect(contarPendentes(antigo.banco)).toBe(2);

    expect(await antigo.sincronizar()).toEqual({ ok: true, enviadas: 0, recebidas: 0 });
    expect(contarPendentes(antigo.banco)).toBe(0);
    expect(coletarPendentes(antigo.banco).exercises).toHaveLength(0);
  });

  it('linha de outro aparelho que entra entre o GET e o POST não se perde', async () => {
    await antigo.sincronizar();
    const novo = novoAparelho(servidor.rede);
    await novo.sincronizar();
    fazerSerie(antigo, 60, AGORA);
    porNoTreino(novo.banco, COSTAS, SUPINO, novoIdDeTeste, AGORA);

    const outroEnviaAntes: Rede = async (pedido) => {
      if (pedido.metodo === 'POST') {
        await novo.sincronizar();
      }
      return servidor.rede(pedido);
    };
    await antigo.sincronizar(outroEnviaAntes);

    // O número que o POST devolveu já passou da linha do outro. Por isso ele não vira cursor.
    expect(await antigo.sincronizar()).toEqual({ ok: true, enviadas: 0, recebidas: 1 });
    await novo.sincronizar();
    expect(conteudo(antigo.banco)).toEqual(conteudo(novo.banco));
  });

  it('o que chegou aparece na tela mesmo que o envio seguinte falhe', async () => {
    fazerSerie(antigo, 60, AGORA);
    await antigo.sincronizar();
    const novo = novoAparelho(servidor.rede);
    atualizarLinha(novo.banco, 'routine_exercise', ITEM_BARRA_FIXA.id, { target_sets: 2 }, AGORA);

    const envioFalha: Rede = async (pedido) => {
      if (pedido.metodo === 'POST') {
        return { status: 500, body: null };
      }
      return servidor.rede(pedido);
    };

    expect(await novo.sincronizar(envioFalha)).toEqual({ ok: false, motivo: 'servidor' });
    expect(novo.avisos()).toBe(1);
    expect(idsDasSeries(novo)).toHaveLength(1);
    expect(contarPendentes(novo.banco)).toBe(1);
  });

  it('a foto do exercício continua quando a linha dele é trocada pela do servidor', async () => {
    atualizarLinha(antigo.banco, 'exercise', SUPINO, { notes: 'Banco no terceiro furo' }, AGORA);
    await antigo.sincronizar();

    const novo = novoAparelho(servidor.rede);
    guardarFoto(novo.banco, SUPINO, 'supino.jpg', AGORA);
    await novo.sincronizar();

    expect(linhaLocal(novo.banco, 'exercise', SUPINO).notes).toBe('Banco no terceiro furo');
    expect(fotosDosExercicios(novo.banco)).toEqual({ [SUPINO]: 'supino.jpg' });
  });
});
