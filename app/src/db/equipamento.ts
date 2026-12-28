/**
 * O equipamento decide três coisas na tela de carga: o desenho, o passo do botão
 * de peso e o texto da unidade. Os valores são os mesmos da coluna equipment, no
 * celular e no servidor.
 */
export type Equipamento = 'barbell' | 'dumbbell' | 'stack' | 'bodyweight';

export const EQUIPAMENTOS: Equipamento[] = ['barbell', 'dumbbell', 'stack', 'bodyweight'];
