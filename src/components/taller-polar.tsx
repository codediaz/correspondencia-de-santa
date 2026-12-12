import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

export type TallerPolarHandle = { entregar: (recibir: () => void) => Promise<void> };

export function TallerPolar({ ref }: { ref: Ref<TallerPolarHandle> }) {
  const host = useRef<HTMLDivElement>(null);
  const taller = useRef<ReturnType<typeof import("./taller-voxel").montarTaller>>(null);

  useImperativeHandle(ref, () => ({
    entregar: (recibir) => taller.current?.entregar(recibir) ?? Promise.resolve(),
  }), []);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let activo = true;
    import("./taller-voxel").then(({ montarTaller }) => {
      if (activo) taller.current = montarTaller(node);
    }).catch(() => {
      // La carta y la postal siguen disponibles si WebGL no se puede iniciar.
    });
    return () => {
      activo = false;
      taller.current?.limpiar();
      taller.current = null;
    };
  }, []);

  return (
    <figure className="taller-polar" aria-label="Taller de Santa Claus">
      <div ref={host} className="taller-viewport" aria-hidden="true" />
      <figcaption><span aria-hidden="true">✦</span> Taller de Santa Claus</figcaption>
    </figure>
  );
}
