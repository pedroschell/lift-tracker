import type { EscolhaDeFoto } from './fotos';

/**
 * No navegador não há pasta do aplicativo onde guardar a foto. O Metro troca este
 * arquivo pelo fotos.ts sozinho, pela extensão, e assim a versão web nem carrega os
 * módulos de câmera e de arquivo.
 */
export const AVISO_SEM_FOTO: string | null = 'No navegador não dá para guardar foto. Use o app no celular.';

export function enderecoDaFoto(arquivo: string): string {
  return arquivo;
}

export async function tirarFoto(): Promise<EscolhaDeFoto> {
  return { ok: false, motivo: AVISO_SEM_FOTO };
}

export async function escolherDaGaleria(): Promise<EscolhaDeFoto> {
  return { ok: false, motivo: AVISO_SEM_FOTO };
}

export function apagarArquivo(_arquivo: string): void {}
