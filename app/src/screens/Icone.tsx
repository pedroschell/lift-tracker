import Svg, { Circle, Path } from 'react-native-svg';

export type NomeDoIcone =
  | 'treino'
  | 'carga'
  | 'evolucao'
  | 'camera'
  | 'mais'
  | 'menos'
  | 'feito'
  | 'fechar'
  | 'voltar'
  | 'editar'
  | 'salvo'
  | 'aEnviar'
  | 'enviando'
  | 'semConexao'
  | 'atencao';

type Props = {
  nome: NomeDoIcone;
  tamanho: number;
  cor: string;
  traco?: number;
};

const NUVEM = 'M7 19a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 17.9 9.6 4.75 4.75 0 0 1 17.25 19z';

/** Os traços são os da prévia aprovada, todos em uma grade de 24 por 24. */
const TRACOS: Record<NomeDoIcone, string> = {
  treino: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12',
  carga: '',
  evolucao: 'M4 20V10M10 20V4M16 20v-8M21 20H3',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4z',
  mais: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  feito: 'M5 12.5l4.5 4.5L19 7.5',
  fechar: 'M6 6l12 12M18 6L6 18',
  voltar: 'M19 12H5M11.5 5.5L5 12l6.5 6.5',
  editar: 'M4 20l1-4.5L16.5 4 20 7.5 8.5 19z',
  salvo: `${NUVEM}M9 13.6l2.3 2.3 4-4.3`,
  aEnviar: `${NUVEM}M12 16.4v-5.2M9.6 13.4L12 11l2.4 2.4`,
  enviando: `${NUVEM}M8.1 14a.3.3 0 1 0 .6 0 .3.3 0 1 0-.6 0M11.7 14a.3.3 0 1 0 .6 0 .3.3 0 1 0-.6 0M15.3 14a.3.3 0 1 0 .6 0 .3.3 0 1 0-.6 0`,
  // A mesma nuvem, aberta dos dois lados do risco para ele não virar borrão no tamanho real.
  semConexao: 'M10.4 5.78A6 6 0 0 1 17.9 9.6 4.75 4.75 0 0 1 21.1 16.6M14.5 19H7a4.5 4.5 0 0 1-1.5-8.82M4 4l16 16',
  atencao: `${NUVEM}M12 10v3.4M12 16.2h.01`,
};

export function Icone({ nome, tamanho, cor, traco = 2.4 }: Props) {
  return (
    <Svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke={cor}
      strokeWidth={traco}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {TRACOS[nome] !== '' && <Path d={TRACOS[nome]} />}
      {nome === 'camera' && <Circle cx={12} cy={13} r={3.4} />}
      {nome === 'carga' && <Circle cx={12} cy={12} r={9.5} />}
      {nome === 'carga' && <Circle cx={12} cy={12} r={3} />}
    </Svg>
  );
}
