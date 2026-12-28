import { emTransacao, USUARIO_FIXO, type Banco, type GeradorDeId } from './banco';
import type { Equipamento } from './equipamento';
import { atualizarLinha, exerciciosDaRotina, rotinas, todosOsExercicios, type Exercicio } from './queries';
import { REPS_PADRAO, SERIES_PADRAO } from './sessaoDoDia';

export type NovoExercicio = {
  nome: string;
  grupo: string;
  equipamento: Equipamento;
  barraKg: number | null;
};

export type ResultadoDaCriacao = { ok: true; id: string } | { ok: false; motivo: string };

/** Um exercício do treino em edição: a ordem na lista é a ordem no treino. */
export type ItemDoTreinoNovo = {
  exerciseId: string;
  series: number;
  reps: number;
};

export type TreinoEditado = {
  /** Nulo quando o treino está sendo criado. */
  id: string | null;
  nome: string;
  itens: ItemDoTreinoNovo[];
};

export type ResultadoDoTreino = { ok: true; id: string } | { ok: false; motivo: string };

/** Mais que isso não cabe na tela de carga, que mostra um quadradinho por série. */
const SERIES_MAXIMO = 10;

export function ajustarSeries(series: number, direcao: 1 | -1): number {
  return Math.min(SERIES_MAXIMO, Math.max(1, series + direcao));
}

/** O que está salvo, no formato da tela de edição. */
export function itensDoTreino(banco: Banco, routineId: string): ItemDoTreinoNovo[] {
  const itens: ItemDoTreinoNovo[] = [];
  const vistos = new Set<string>();

  // Dois aparelhos sem rede podem ter posto o mesmo exercício: na edição ele aparece uma vez.
  for (const exercicio of exerciciosDaRotina(banco, routineId)) {
    if (vistos.has(exercicio.exerciseId) === false) {
      vistos.add(exercicio.exerciseId);
      itens.push({
        exerciseId: exercicio.exerciseId,
        series: exercicio.targetSets ?? SERIES_PADRAO,
        reps: exercicio.targetReps ?? REPS_PADRAO,
      });
    }
  }

  return itens;
}

function limparNome(nome: string): string {
  return nome.trim().replace(/\s+/g, ' ');
}

function motivoParaRecusar(banco: Banco, treino: TreinoEditado): string | null {
  if (limparNome(treino.nome) === '') {
    return 'Dê um nome ao treino';
  }

  for (const existente of rotinas(banco)) {
    if (existente.id !== treino.id && normalizar(existente.name) === normalizar(treino.nome)) {
      return 'Já existe um treino com esse nome';
    }
  }

  if (treino.itens.length === 0) {
    return 'Escolha pelo menos um exercício';
  }

  return null;
}

/** Cria a linha do treino, ou troca o nome da que existe. Devolve o id. */
function gravarRotina(banco: Banco, treino: TreinoEditado, novoId: GeradorDeId, agora: Date): string {
  const nome = limparNome(treino.nome);
  const existentes = rotinas(banco);

  if (treino.id !== null) {
    const atual = existentes.find((rotina) => rotina.id === treino.id);
    if (atual?.name !== nome) {
      // Pode ter sido excluído em outro aparelho com a edição aberta: salvar o traz de volta.
      atualizarLinha(banco, 'routine', treino.id, { name: nome, deleted_at: null }, agora);
    }
    return treino.id;
  }

  let position = 1;
  if (existentes.length > 0) {
    position = existentes[existentes.length - 1].position + 1;
  }

  const id = novoId();
  banco.rodar(
    `insert into routine (id, user_id, name, position, updated_at, deleted_at, synced_at)
     values (?, ?, ?, ?, ?, null, null)`,
    [id, USUARIO_FIXO, nome, position, agora.toISOString()],
  );
  return id;
}

type LinhaDoItem = {
  id: string;
  exerciseId: string;
  position: number;
  series: number | null;
  reps: number | null;
  apagada: number;
};

/**
 * Grava só o que mudou: linha igual não ganha versão nova, e uma edição não reenvia nem
 * disputa com outro aparelho o que ela não tocou. Pelo mesmo motivo a posição só muda
 * quando a ordem pede, e tirar um exercício deixa um buraco na numeração.
 *
 * Exercício que já esteve no treino revive a linha antiga em vez de criar outra.
 */
function gravarItens(
  banco: Banco,
  routineId: string,
  itens: ItemDoTreinoNovo[],
  novoId: GeradorDeId,
  agora: Date,
): void {
  // As vivas primeiro: se houver uma viva e uma apagada do mesmo exercício, vale a viva.
  const linhas = banco.consultar<LinhaDoItem>(
    `select id, exercise_id as exerciseId, position, target_sets as series, target_reps as reps,
            deleted_at is not null as apagada
     from routine_exercise
     where routine_id = ? and user_id = ?
     order by apagada, position`,
    [routineId, USUARIO_FIXO],
  );
  const usadas = new Set<string>();
  let posicaoAnterior = 0;

  for (const item of itens) {
    const linha = linhas.find((outra) => outra.exerciseId === item.exerciseId);

    if (linha === undefined) {
      const position = posicaoAnterior + 1;
      banco.rodar(
        `insert into routine_exercise (id, user_id, routine_id, exercise_id, position,
                                       target_sets, target_reps, updated_at, deleted_at, synced_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, null, null)`,
        [novoId(), USUARIO_FIXO, routineId, item.exerciseId, position, item.series, item.reps, agora.toISOString()],
      );
      posicaoAnterior = position;
    } else {
      let position = linha.position;
      if (position <= posicaoAnterior || linha.apagada === 1) {
        position = posicaoAnterior + 1;
      }

      const mudou =
        linha.apagada === 1 ||
        position !== linha.position ||
        item.series !== linha.series ||
        item.reps !== linha.reps;
      if (mudou) {
        atualizarLinha(
          banco,
          'routine_exercise',
          linha.id,
          { position, target_sets: item.series, target_reps: item.reps, deleted_at: null },
          agora,
        );
      }
      usadas.add(linha.id);
      posicaoAnterior = position;
    }
  }

  for (const linha of linhas) {
    if (linha.apagada === 0 && usadas.has(linha.id) === false) {
      atualizarLinha(banco, 'routine_exercise', linha.id, { deleted_at: agora.toISOString() }, agora);
    }
  }
}

/** Cria ou edita, tudo ou nada: um treino nunca fica salvo pela metade. */
export function salvarTreino(
  banco: Banco,
  treino: TreinoEditado,
  novoId: GeradorDeId,
  agora: Date,
): ResultadoDoTreino {
  const motivo = motivoParaRecusar(banco, treino);
  if (motivo !== null) {
    return { ok: false, motivo };
  }

  const id = emTransacao(banco, () => {
    const routineId = gravarRotina(banco, treino, novoId, agora);
    gravarItens(banco, routineId, treino.itens, novoId, agora);
    return routineId;
  });

  return { ok: true, id };
}

/** As séries feitas nele continuam no histórico: a exclusão é só do treino. */
export function excluirTreino(banco: Banco, routineId: string, agora: Date): void {
  atualizarLinha(banco, 'routine', routineId, { deleted_at: agora.toISOString() }, agora);
}

/** Sem acento, maiúscula nem pontuação, que é como se escreve com pressa no celular. */
function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Todas as palavras precisam aparecer no nome ou no grupo, em qualquer ordem. */
export function buscarExercicios(exercicios: Exercicio[], texto: string): Exercicio[] {
  const palavras = normalizar(texto).split(' ');

  return exercicios.filter((exercicio) => {
    const ondeProcurar = normalizar(`${exercicio.name} ${exercicio.muscleGroup ?? ''}`);
    return palavras.every((palavra) => ondeProcurar.includes(palavra));
  });
}

export function criarExercicio(
  banco: Banco,
  novo: NovoExercicio,
  novoId: GeradorDeId,
  agora: Date,
): ResultadoDaCriacao {
  const nome = limparNome(novo.nome);
  if (nome === '') {
    return { ok: false, motivo: 'Escreva o nome do exercício' };
  }

  for (const existente of todosOsExercicios(banco)) {
    if (normalizar(existente.name) === normalizar(nome)) {
      return { ok: false, motivo: 'Já existe um exercício com esse nome' };
    }
  }

  let barraKg: number | null = null;
  if (novo.equipamento === 'barbell') {
    barraKg = novo.barraKg;
  }

  const id = novoId();
  banco.rodar(
    `insert into exercise (id, user_id, name, muscle_group, equipment, bar_weight_kg,
                           notes, updated_at, deleted_at, synced_at)
     values (?, ?, ?, ?, ?, ?, null, ?, null, null)`,
    [id, USUARIO_FIXO, nome, novo.grupo, novo.equipamento, barraKg, agora.toISOString()],
  );

  return { ok: true, id };
}
