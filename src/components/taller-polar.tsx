import { useLanguage } from "@/components/language";
import { soltarReloj } from "@/lib/hora-polar";
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";

// Solicitar la aldea junto con la interfaz, sin esperar al montaje de React.
const moduloTaller = typeof window === "undefined" ? null : import("./taller-voxel");

export type TallerPolarHandle = { finalizar: () => void; entregar: () => Promise<void> };

function reservaDeRecursos() {
  type Crear = typeof import("./taller-voxel").crearRecursosTaller;
  let compartidos: ReturnType<Crear> | undefined;
  return {
    obtener: (crear: Crear) => compartidos ??= crear(),
    liberar() { compartidos?.liberar(); compartidos = undefined; },
  };
}

export function TallerPolar({ ref }: { ref: Ref<TallerPolarHandle> }) {
  const { locale, t } = useLanguage();
  const host = useRef<HTMLDivElement>(null);
  const taller = useRef<ReturnType<typeof import("./taller-voxel").montarTaller>>(null);
  // Carga diferida de Three.js. La geometría y la paleta sobreviven al cambio de idioma.
  const recursos = useMemo(() => reservaDeRecursos(), []);
  // La pantalla de carga se desvanece en cuanto la escena 3D dibuja su primer fotograma.
  const [lista, setLista] = useState(false);

  useImperativeHandle(ref, () => ({
    finalizar: () => taller.current?.finalizar(),
    entregar: () => taller.current?.entregar() ?? Promise.resolve(),
  }), []);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let activo = true;
    const marcarLista = () => { if (activo) { setLista(true); soltarReloj(); } };
    // Respaldo: si algo tarda demasiado, no dejamos la pantalla de carga para siempre.
    const respaldo = setTimeout(marcarLista, 15000);
    moduloTaller?.then(({ montarTaller, crearRecursosTaller }) => {
      if (activo) taller.current = montarTaller(node, recursos.obtener(crearRecursosTaller), marcarLista, locale);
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
  }, [locale, recursos]);

  useEffect(() => () => recursos.liberar(), [recursos]);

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
