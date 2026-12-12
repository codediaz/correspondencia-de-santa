import { useLanguage } from "@/components/language";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";

export type TallerPolarHandle = { entregar: (recibir: () => void) => Promise<void> };

export function TallerPolar({ ref }: { ref: Ref<TallerPolarHandle> }) {
  const { locale, t } = useLanguage();
  const host = useRef<HTMLDivElement>(null);
  const taller = useRef<ReturnType<typeof import("./taller-voxel").montarTaller>>(null);
  // La pantalla de carga se desvanece en cuanto la escena 3D dibuja su primer fotograma.
  const [lista, setLista] = useState(false);

  useImperativeHandle(ref, () => ({
    entregar: (recibir) => taller.current?.entregar(recibir) ?? Promise.resolve(),
  }), []);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let activo = true;
    const marcarLista = () => { if (activo) setLista(true); };
    // Respaldo: si algo tarda demasiado, no dejamos la pantalla de carga para siempre.
    const respaldo = setTimeout(marcarLista, 15000);
    import("./taller-voxel").then(({ montarTaller }) => {
      if (activo) taller.current = montarTaller(node, marcarLista, locale);
    }).catch(() => {
      // La carta y la postal siguen disponibles si WebGL no se puede iniciar.
      marcarLista();
    });
    return () => {
      activo = false;
      clearTimeout(respaldo);
      taller.current?.limpiar();
      taller.current = null;
    };
  }, [locale]);

  return (
    <figure className="taller-polar" aria-label={t("Taller de Santa Claus")}>
      <div ref={host} className="taller-viewport" aria-hidden="true" />
      <div className="carga-taller" data-lista={lista || undefined} role="status" aria-live="polite">
        <span className="carga-copo" aria-hidden="true">✦</span>
        <span className="carga-texto">{lista ? t("El Polo Norte está listo") : t("Encendiendo el Polo Norte…")}</span>
      </div>
      <figcaption><span aria-hidden="true">✦</span> {t("Taller de Santa Claus")}</figcaption>
    </figure>
  );
}
