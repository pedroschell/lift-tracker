import { useEffect, useRef } from 'react';

/** Segurar o botão continua andando, para ir de 20 a 100 sem trinta toques. */
export function useRepeticao(aoMudar: () => void): { aoSegurar: () => void; aoSoltar: () => void } {
  const repeticao = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  function repetir(): void {
    aoMudar();
    repeticao.current = setInterval(aoMudar, 110);
  }

  function parar(): void {
    clearInterval(repeticao.current);
  }

  useEffect(() => parar, []);

  return { aoSegurar: repetir, aoSoltar: parar };
}
