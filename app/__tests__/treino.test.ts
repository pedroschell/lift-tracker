import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, novoIdDeTeste } from './bancoNode';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import { exerciciosDaRotina, rotinas, todosOsExercicios } from '../src/db/queries';
import { concluirSerie } from '../src/db/sessaoDoDia';
import {
  ajustarSeries,
  buscarExercicios,
  criarExercicio,
  excluirTreino,
  itensDoTreino,
  salvarTreino,
  type ItemDoTreinoNovo,
  type ResultadoDoTreino,
} from '../src/db/treino';
import { semearTreinos } from './treinosDeTeste';
import type { Banco } from '../src/db/banco';

const CEDO = new Date('2026-12-24T10:00:00.000Z');
const DEPOIS = new Date('2026-12-24T10:05:00.000Z');
const ENVIADO_EM = '2026-12-24T10:01:00.000Z';

let banco: Banco;
let pernas: string;

beforeEach(() => {
  banco = bancoDeTeste();
  aplicarSchema(banco);
  semear(banco);
  semearTreinos(banco);
  pernas = rotinas(banco)[2].id;
  for (const tabela of ['exercise', 'routine', 'routine_exercise']) {
    banco.rodar(`update ${tabela} set synced_at = ?`, [ENVIADO_EM]);
  }
});

function idDoExercicio(nome: string): string {
  return banco.consultar<{ id: string }>('select id from exercise where name = ?', [nome])[0].id;
}

function nomesDoTreino(): string[] {
  return exerciciosDaRotina(banco, pernas).map((exercicio) => exercicio.name);
}

/** As linhas do treino que a próxima sincronização vai enviar. */
function pendentes(): unknown[] {
  return banco.consultar(
    `select e.name as nome, re.deleted_at as deleted_at, re.updated_at as updated_at
     from routine_exercise re
     join exercise e on e.id = re.exercise_id
     where re.synced_at is null`,
  );
}

function salvar(id: string | null, nome: string, itens: ItemDoTreinoNovo[], agora: Date): ResultadoDoTreino {
  return salvarTreino(banco, { id, nome, itens }, novoIdDeTeste, agora);
}

function item(nome: string, series = 3, reps = 10): ItemDoTreinoNovo {
  return { exerciseId: idDoExercicio(nome), series, reps };
}

function alvos(routineId: string): unknown[] {
  return exerciciosDaRotina(banco, routineId).map((exercicio) => [
    exercicio.name,
    exercicio.position,
    exercicio.targetSets,
    exercicio.targetReps,
  ]);
}

describe('criar treino', () => {
  it('guarda nome, exercícios na ordem escolhida e o alvo de cada um, pendentes de envio', () => {
    const resultado = salvar(null, '  Treino  de sábado ', [item('Leg press', 5, 12), item('Supino reto', 4, 6)], CEDO);

    expect(resultado.ok).toBe(true);
    const criado = rotinas(banco)[3];
    expect(resultado).toEqual({ ok: true, id: criado.id });
    expect(criado).toMatchObject({ name: 'Treino de sábado', position: 4 });
    expect(alvos(criado.id)).toEqual([
      ['Leg press', 1, 5, 12],
      ['Supino reto', 2, 4, 6],
    ]);
    expect(pendentes()).toHaveLength(2);
    expect(banco.consultar('select name from routine where synced_at is null')).toEqual([{ name: 'Treino de sábado' }]);
  });

  it('o primeiro treino do aparelho fica na posição 1', () => {
    for (const rotina of rotinas(banco)) {
      excluirTreino(banco, rotina.id, CEDO);
    }

    salvar(null, 'Meu treino', [item('Supino reto')], DEPOIS);

    expect(rotinas(banco)).toMatchObject([{ name: 'Meu treino', position: 1 }]);
  });

  it('recusa sem nome, sem exercício ou com nome repetido, e não grava nada', () => {
    expect(salvar(null, '   ', [item('Supino reto')], CEDO)).toEqual({ ok: false, motivo: 'Dê um nome ao treino' });
    expect(salvar(null, 'Treino novo', [], CEDO)).toEqual({
      ok: false,
      motivo: 'Escolha pelo menos um exercício',
    });
    expect(salvar(null, 'PERNAS', [item('Supino reto')], CEDO)).toEqual({
      ok: false,
      motivo: 'Já existe um treino com esse nome',
    });
    expect(rotinas(banco)).toHaveLength(3);
    expect(pendentes()).toEqual([]);
  });

  it('uma falha no meio não deixa treino pela metade', () => {
    const itens = [item('Supino reto'), { exerciseId: 'não existe', series: 3, reps: 10 }];

    expect(() => salvar(null, 'Quebrado', itens, CEDO)).toThrow();

    expect(rotinas(banco)).toHaveLength(3);
    expect(pendentes()).toEqual([]);
  });
});

describe('editar treino', () => {
  it('salvar sem mudar nada não marca nada como pendente', () => {
    salvar(pernas, 'Pernas', itensDoTreino(banco, pernas), CEDO);

    expect(pendentes()).toEqual([]);
    expect(banco.consultar('select id from routine where synced_at is null')).toEqual([]);
  });

  it('trocar o nome mexe só no treino', () => {
    salvar(pernas, 'Inferiores', itensDoTreino(banco, pernas), CEDO);

    expect(rotinas(banco)[2]).toMatchObject({ id: pernas, name: 'Inferiores', position: 3 });
    expect(pendentes()).toEqual([]);
  });

  it('mudar séries e repetições de um exercício mexe só nele', () => {
    const itens = itensDoTreino(banco, pernas);
    itens[1] = { ...itens[1], series: 6, reps: 15 };

    salvar(pernas, 'Pernas', itens, CEDO);

    expect(alvos(pernas)[1]).toEqual(['Leg press', 2, 6, 15]);
    expect(pendentes()).toEqual([{ nome: 'Leg press', deleted_at: null, updated_at: CEDO.toISOString() }]);
  });

  it('tirar um exercício mexe só nele: os outros não vão à toa para o servidor', () => {
    const itens = itensDoTreino(banco, pernas).filter((outro) => outro.exerciseId !== idDoExercicio('Leg press'));

    salvar(pernas, 'Pernas', itens, CEDO);

    expect(nomesDoTreino()).toEqual(['Agachamento frontal', 'Mesa flexora', 'Cadeira flexora', 'Levantamento terra']);
    expect(pendentes()).toEqual([
      { nome: 'Leg press', deleted_at: CEDO.toISOString(), updated_at: CEDO.toISOString() },
    ]);
  });

  it('pôr de volta o que saiu revive a mesma linha, com o alvo novo', () => {
    const antes = itensDoTreino(banco, pernas);
    const idDaLinha = exerciciosDaRotina(banco, pernas)[1].routineExerciseId;
    const semLegPress = antes.filter((outro) => outro.exerciseId !== idDoExercicio('Leg press'));

    salvar(pernas, 'Pernas', semLegPress, CEDO);
    salvar(pernas, 'Pernas', [...semLegPress, item('Leg press', 5, 20)], DEPOIS);

    const exercicios = exerciciosDaRotina(banco, pernas);
    expect(exercicios).toHaveLength(5);
    expect(exercicios[4]).toMatchObject({ routineExerciseId: idDaLinha, targetSets: 5, targetReps: 20, position: 6 });
  });

  it('dois aparelhos sem rede deixaram o exercício repetido: salvar fica com um só', () => {
    banco.rodar(
      `insert into routine_exercise (id, user_id, routine_id, exercise_id, position, target_sets, target_reps, updated_at, synced_at)
       values ('repetido', 'usuario-local', ?, ?, 9, 3, 10, ?, ?)`,
      [pernas, idDoExercicio('Leg press'), ENVIADO_EM, ENVIADO_EM],
    );

    salvar(pernas, 'Pernas', itensDoTreino(banco, pernas), CEDO);

    expect(nomesDoTreino().filter((nome) => nome === 'Leg press')).toHaveLength(1);
  });
});

describe('excluir treino', () => {
  it('sai da lista, a exclusão fica pendente e as séries feitas continuam', () => {
    concluirSerie(
      banco,
      { routineId: pernas, exerciseId: idDoExercicio('Leg press'), weightKg: 100, reps: 10 },
      novoIdDeTeste,
      CEDO,
    );

    excluirTreino(banco, pernas, DEPOIS);

    expect(rotinas(banco).map((rotina) => rotina.name)).toEqual(['Costas e bíceps', 'Peito e tríceps']);
    expect(banco.consultar('select name, deleted_at from routine where synced_at is null')).toEqual([
      { name: 'Pernas', deleted_at: DEPOIS.toISOString() },
    ]);
    expect(banco.consultar('select weight_kg from set_log where deleted_at is null')).toEqual([{ weight_kg: 100 }]);
  });
});

describe('séries e repetições do alvo', () => {
  it('andam de um em um e param nos limites', () => {
    expect(ajustarSeries(3, 1)).toBe(4);
    expect(ajustarSeries(1, -1)).toBe(1);
    expect(ajustarSeries(10, 1)).toBe(10);
  });
});

describe('criar exercício', () => {
  it('nasce no catálogo, com o equipamento escolhido e pendente de envio', () => {
    const resultado = criarExercicio(
      banco,
      { nome: '  Remada  na máquina ', grupo: 'Costas', equipamento: 'stack', barraKg: null },
      novoIdDeTeste,
      CEDO,
    );

    expect(resultado.ok).toBe(true);
    const linhas = banco.consultar(
      'select name, muscle_group, equipment, bar_weight_kg, updated_at from exercise where synced_at is null',
    );
    expect(linhas).toEqual([
      {
        name: 'Remada na máquina',
        muscle_group: 'Costas',
        equipment: 'stack',
        bar_weight_kg: null,
        updated_at: CEDO.toISOString(),
      },
    ]);
  });

  it('só a barra guarda peso de barra', () => {
    criarExercicio(banco, { nome: 'Remada com barra W', grupo: 'Costas', equipamento: 'barbell', barraKg: 10 }, novoIdDeTeste, CEDO);
    criarExercicio(banco, { nome: 'Remada com halter', grupo: 'Costas', equipamento: 'dumbbell', barraKg: 10 }, novoIdDeTeste, CEDO);

    const linhas = banco.consultar('select name, bar_weight_kg from exercise where synced_at is null order by name');
    expect(linhas).toEqual([
      { name: 'Remada com barra W', bar_weight_kg: 10 },
      { name: 'Remada com halter', bar_weight_kg: null },
    ]);
  });

  it('recusa nome vazio', () => {
    const resultado = criarExercicio(banco, { nome: '   ', grupo: 'Costas', equipamento: 'stack', barraKg: null }, novoIdDeTeste, CEDO);

    expect(resultado).toEqual({ ok: false, motivo: 'Escreva o nome do exercício' });
    expect(todosOsExercicios(banco)).toHaveLength(46);
  });

  it('recusa nome que já existe, mesmo escrito sem acento ou em maiúscula', () => {
    const resultado = criarExercicio(banco, { nome: 'TRICEPS TESTA', grupo: 'Tríceps', equipamento: 'barbell', barraKg: 10 }, novoIdDeTeste, CEDO);

    expect(resultado).toEqual({ ok: false, motivo: 'Já existe um exercício com esse nome' });
    expect(todosOsExercicios(banco)).toHaveLength(46);
  });
});

describe('buscar exercícios', () => {
  function buscar(texto: string): string[] {
    return buscarExercicios(todosOsExercicios(banco), texto).map((exercicio) => exercicio.name);
  }

  it('não diferencia acento nem maiúscula', () => {
    expect(buscar('TRICEPS TESTA')).toEqual(['Tríceps testa']);
    expect(buscar('flexora em pe')).toEqual(['Flexora em pé']);
  });

  it('acha pelo grupo também', () => {
    expect(buscar('ombros')).toEqual([
      'Desenvolvimento com barra',
      'Desenvolvimento com halteres',
      'Elevação lateral',
      'Encolhimento com barra',
      'Encolhimento com halteres',
    ]);
  });

  it('as palavras podem vir em qualquer ordem, misturando nome e grupo', () => {
    expect(buscar('halteres ombro')).toEqual(['Desenvolvimento com halteres', 'Encolhimento com halteres']);
  });

  it('hífen e espaço a mais não atrapalham', () => {
    expect(buscar(' cross over ')).toEqual(['Cross-over na polia']);
  });

  it('texto vazio devolve tudo; texto sem resultado, nada', () => {
    expect(buscar('  ')).toHaveLength(46);
    expect(buscar('natação')).toEqual([]);
  });
});
