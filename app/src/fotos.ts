import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { novoIdDoDispositivo } from './db/id';

export type EscolhaDeFoto =
  | { ok: true; arquivo: string }
  /** Sem motivo, foi ele que desistiu, e não há nada a avisar. */
  | { ok: false; motivo: string | null };

/** Preenchido na versão web, onde não há como guardar foto (ver fotos.web.ts). */
export const AVISO_SEM_FOTO: string | null = null;

const PASTA = 'fotos';

const OPCOES: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  // A maior imagem do app tem 220 pontos de largura; a qualidade cheia da câmera só ocuparia espaço.
  quality: 0.6,
};

/** O endereço é montado na hora, porque no iOS a pasta do aplicativo muda a cada atualização. */
export function enderecoDaFoto(arquivo: string): string {
  return new File(Paths.document, PASTA, arquivo).uri;
}

/**
 * Copia para a pasta do aplicativo. O que a câmera e a galeria devolvem é um arquivo
 * temporário, que o sistema apaga quando precisa de espaço.
 *
 * O nome é novo a cada foto: repetindo o nome, a tela continuaria mostrando a antiga,
 * que ficou na memória com aquele endereço.
 */
async function guardar(resultado: ImagePicker.ImagePickerResult): Promise<EscolhaDeFoto> {
  if (resultado.canceled) {
    return { ok: false, motivo: null };
  }

  const temporario = new File(resultado.assets[0].uri);
  const pasta = new Directory(Paths.document, PASTA);
  pasta.create({ intermediates: true, idempotent: true });

  let extensao = temporario.extension;
  if (extensao === '') {
    extensao = '.jpg';
  }

  const arquivo = `${novoIdDoDispositivo()}${extensao}`;
  await temporario.copy(new File(pasta, arquivo));
  return { ok: true, arquivo };
}

export async function tirarFoto(): Promise<EscolhaDeFoto> {
  const permissao = await ImagePicker.requestCameraPermissionsAsync();
  if (permissao.granted === false) {
    return { ok: false, motivo: 'A câmera está bloqueada. Libere nos ajustes do celular.' };
  }

  return guardar(await ImagePicker.launchCameraAsync(OPCOES));
}

/** A galeria não pede permissão: quem abre é o sistema, e o app só recebe a foto escolhida. */
export async function escolherDaGaleria(): Promise<EscolhaDeFoto> {
  return guardar(await ImagePicker.launchImageLibraryAsync(OPCOES));
}

export function apagarArquivo(arquivo: string): void {
  const foto = new File(Paths.document, PASTA, arquivo);
  if (foto.exists) {
    foto.delete();
  }
}
