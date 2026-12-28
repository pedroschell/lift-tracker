import { USUARIO_FIXO, type Banco } from './banco';
import { quandoFoi } from './datas';
import { rotinas } from './queries';
import { treinoDoDia } from './sessaoDoDia';

/** Um cartão da home. */
export type TreinoSalvo = {
  id: string;
  nome: string;
  exerciseIds: string[];
  seriesFeitas: number;
  seriesPrevistas: number;
  /** Começou hoje e ainda tem série por fazer. */
  emAndamento: boolean;
  /** Quando ele treinou este pela última vez, contando hoje. */
  ultimaVez: Date | null;
};

function ultimaVezDoTreino(banco: Banco, routineId: string): Date | null {
  // A sessão com todas as séries desfeitas continua no banco, e não é treino feito.
  const linhas = banco.consultar<{ ultima: string | null }>(
    `select max(s.started_at) as ultima
     from session s
     where s.routine_id = ? and s.user_id = ? and s.deleted_at is null
       and exists (select 1 from set_log sl where sl.session_id = s.id and sl.deleted_at is null)`,
    [routineId, USUARIO_FIXO],
  );

  const ultima = linhas[0].ultima;
  if (ultima === null) {
    return null;
  }
  return new Date(ultima);
}

/** O que está em andamento vem primeiro: no meio do treino é ele que se procura. */
export function treinosSalvos(banco: Banco, agora: Date): TreinoSalvo[] {
  const emAndamento: TreinoSalvo[] = [];
  const outros: TreinoSalvo[] = [];

  for (const rotina of rotinas(banco)) {
    const { exercicios, seriesFeitas, seriesPrevistas } = treinoDoDia(banco, rotina.id, agora);
    const treino: TreinoSalvo = {
      id: rotina.id,
      nome: rotina.name,
      exerciseIds: exercicios.map((exercicio) => exercicio.exerciseId),
      seriesFeitas,
      seriesPrevistas,
      emAndamento: seriesFeitas > 0 && seriesFeitas < seriesPrevistas,
      ultimaVez: ultimaVezDoTreino(banco, rotina.id),
    };

    if (treino.emAndamento) {
      emAndamento.push(treino);
    } else {
      outros.push(treino);
    }
  }

  return [...emAndamento, ...outros];
}

/** A linha de apoio do cartão. */
export function situacaoDoTreino(treino: TreinoSalvo, agora: Date): string {
  if (treino.emAndamento) {
    return `Hoje: ${treino.seriesFeitas} de ${treino.seriesPrevistas} séries`;
  }
  if (treino.seriesFeitas > 0) {
    return 'Feito hoje';
  }

  let quantidade = `${treino.exerciseIds.length} exercícios`;
  if (treino.exerciseIds.length === 1) {
    quantidade = '1 exercício';
  }

  if (treino.ultimaVez === null) {
    return `${quantidade}, ainda não feito`;
  }
  return `${quantidade}, feito ${quandoFoi(treino.ultimaVez, agora)}`;
}
