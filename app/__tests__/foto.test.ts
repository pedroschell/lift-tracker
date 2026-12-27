import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste } from './bancoNode';
import { aplicarSchema } from '../src/db/schema';
import { semear } from '../src/db/seed';
import { fotosDosExercicios, guardarFoto, removerFoto } from '../src/db/foto';
import { coletarPendentes } from '../src/sync/queue';
import type { Banco } from '../src/db/banco';
import { semearTreinos } from './treinosDeTeste';

const SUPINO = 'c1ea3602-a557-5239-9356-f1abacae47d4';
const AGORA = new Date('2026-12-24T10:00:00.000Z');

describe('foto do exercício', () => {
  let banco: Banco;

  beforeEach(() => {
    banco = bancoDeTeste();
    aplicarSchema(banco);
    semear(banco);
    semearTreinos(banco);
  });

  it('sem foto, a lista é vazia e o app usa o desenho', () => {
    expect(fotosDosExercicios(banco)).toEqual({});
  });

  it('guarda o nome do arquivo, sem caminho', () => {
    guardarFoto(banco, SUPINO, 'a.jpg', AGORA);

    expect(fotosDosExercicios(banco)).toEqual({ [SUPINO]: 'a.jpg' });
  });

  it('trocar a foto devolve a anterior, para o arquivo dela ser apagado', () => {
    expect(guardarFoto(banco, SUPINO, 'a.jpg', AGORA)).toBeNull();
    expect(guardarFoto(banco, SUPINO, 'b.jpg', AGORA)).toBe('a.jpg');

    expect(fotosDosExercicios(banco)).toEqual({ [SUPINO]: 'b.jpg' });
  });

  it('voltar ao desenho remove a foto e devolve o arquivo que sobrou', () => {
    guardarFoto(banco, SUPINO, 'a.jpg', AGORA);

    expect(removerFoto(banco, SUPINO)).toBe('a.jpg');
    expect(removerFoto(banco, SUPINO)).toBeNull();
    expect(fotosDosExercicios(banco)).toEqual({});
  });

  it('a foto é só deste aparelho: não deixa nada a mais para enviar', () => {
    const antes = coletarPendentes(banco);

    guardarFoto(banco, SUPINO, 'a.jpg', AGORA);

    expect(coletarPendentes(banco)).toEqual(antes);
  });
});
