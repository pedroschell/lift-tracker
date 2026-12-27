import type { Parametro } from '../db/banco';

/** Uma linha como ela trafega. A versão dela é o updated_at. */
export type Linha = { id: string; updated_at: string } & Record<string, Parametro>;

export type NomeDaLista = 'exercises' | 'routines' | 'routine_exercises' | 'sessions' | 'set_logs';

/** O corpo do envio e também o que o servidor devolve: o que sobe e o que desce tem um formato só. */
export type Lote = Record<NomeDaLista, Linha[]>;

export type Tabela = {
  nome: string;
  lista: NomeDaLista;
  colunas: string[];
};

/**
 * O que sincroniza, numa lista só para os dois sentidos. Com uma lista em cada consulta,
 * a coluna esquecida no envio chegaria vazia ao servidor, e ele apagaria o valor que tem.
 * O teste compara esta lista com o schema.
 *
 * As cinco tabelas vão sempre juntas: sem exercise, routine e routine_exercise, um
 * celular novo receberia série de um exercício que não existe nele. E a ordem é pai
 * antes de filho, que é a que a chave estrangeira aceita na hora de gravar.
 *
 * user_id e synced_at ficam de fora: cada lado tem o seu.
 */
export const TABELAS: Tabela[] = [
  {
    nome: 'exercise',
    lista: 'exercises',
    colunas: ['id', 'name', 'muscle_group', 'equipment', 'bar_weight_kg', 'notes', 'updated_at', 'deleted_at'],
  },
  {
    nome: 'routine',
    lista: 'routines',
    colunas: ['id', 'name', 'position', 'updated_at', 'deleted_at'],
  },
  {
    nome: 'routine_exercise',
    lista: 'routine_exercises',
    colunas: [
      'id', 'routine_id', 'exercise_id', 'position', 'target_sets', 'target_reps', 'updated_at', 'deleted_at',
    ],
  },
  {
    nome: 'session',
    lista: 'sessions',
    colunas: ['id', 'routine_id', 'started_at', 'finished_at', 'updated_at', 'deleted_at'],
  },
  {
    nome: 'set_log',
    lista: 'set_logs',
    colunas: [
      'id', 'session_id', 'exercise_id', 'set_number', 'weight_kg', 'reps', 'duration_seconds', 'done_at',
      'updated_at', 'deleted_at',
    ],
  },
];
