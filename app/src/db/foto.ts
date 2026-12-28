import type { Banco } from './banco';

/**
 * A foto que ele tirou do aparelho da academia, no lugar do desenho.
 *
 * Fica só neste celular: não tem synced_at e nenhuma fila a enxerga. No banco vai o
 * nome do arquivo; quem monta o caminho é a tela, porque no iOS a pasta do
 * aplicativo muda de endereço a cada atualização.
 */
export function fotosDosExercicios(banco: Banco): Record<string, string> {
  const linhas = banco.consultar<{ exercise_id: string; arquivo: string }>(
    'select exercise_id, arquivo from exercise_photo',
  );

  const fotos: Record<string, string> = {};
  for (const linha of linhas) {
    fotos[linha.exercise_id] = linha.arquivo;
  }
  return fotos;
}

function fotoAtual(banco: Banco, exerciseId: string): string | null {
  const linhas = banco.consultar<{ arquivo: string }>(
    'select arquivo from exercise_photo where exercise_id = ?',
    [exerciseId],
  );
  if (linhas.length === 0) {
    return null;
  }
  return linhas[0].arquivo;
}

/** Devolve o arquivo da foto anterior, que ninguém mais usa, para a tela apagar. */
export function guardarFoto(banco: Banco, exerciseId: string, arquivo: string, agora: Date): string | null {
  const anterior = fotoAtual(banco, exerciseId);

  banco.rodar(
    `insert into exercise_photo (exercise_id, arquivo, updated_at)
     values (?, ?, ?)
     on conflict (exercise_id) do update set arquivo = excluded.arquivo, updated_at = excluded.updated_at`,
    [exerciseId, arquivo, agora.toISOString()],
  );

  return anterior;
}

/** Volta ao desenho original. Também devolve o arquivo que sobrou. */
export function removerFoto(banco: Banco, exerciseId: string): string | null {
  const anterior = fotoAtual(banco, exerciseId);
  banco.rodar('delete from exercise_photo where exercise_id = ?', [exerciseId]);
  return anterior;
}
