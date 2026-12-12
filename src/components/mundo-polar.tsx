import { useEffect, useRef } from "react";

export function MundoPolar() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let cancelado = false;
    let limpiar: (() => void) | undefined;
    import("./villa-voxel").then(({ montarVilla }) => {
      if (!cancelado) limpiar = montarVilla(node);
    }).catch(() => { /* La ilustración de fondo funciona sin WebGL. */ });
    return () => { cancelado = true; limpiar?.(); };
  }, []);
  return <div className="polar-world" aria-hidden="true"><div ref={host} className="polar-viewport" /></div>;
}
