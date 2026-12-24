import estilos from "./blacky.module.css";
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

export function TallerPolar({ ref, puedeRecordar }: { ref: Ref<TallerPolarHandle>; puedeRecordar: boolean }) {
  const { locale, t } = useLanguage();
  const postal = useRef<HTMLDialogElement>(null);
  const [foto, setFoto] = useState<"pendiente" | "lista" | "ausente">("pendiente");
  const host = useRef<HTMLDivElement>(null);
  const taller = useRef<ReturnType<typeof import("./taller-voxel").montarTaller>>(null);
  // Carga diferida de Three.js. El cambio de idioma no vuelve a montar la escena: solo redibuja sus rótulos.
  const idioma = useRef(locale);
  const recursos = useMemo(() => reservaDeRecursos(), []);
  // La pantalla de carga se desvanece en cuanto la escena 3D dibuja su primer fotograma.
  const [lista, setLista] = useState(false);
  // Los móviles pueden retirar la memoria gráfica en segundo plano: la aldea se vuelve a montar, con un tope de intentos.
  const [montaje, setMontaje] = useState(0);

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
      if (!activo) return;
      clearTimeout(respaldo);
      taller.current = montarTaller(node, recursos.obtener(crearRecursosTaller), marcarLista, idioma.current, () => {
        postal.current?.showModal();
      });
    }).catch(() => {
      // La carta y la postal siguen disponibles si WebGL no se puede iniciar.
      marcarLista();
    });
    let reintento: ReturnType<typeof setTimeout> | undefined;
    const remontar = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", remontar);
      reintento = setTimeout(() => setMontaje(n => n + 1), 600);
    };
    const alPerder = () => {
      if (montaje >= 4) return;
      document.addEventListener("visibilitychange", remontar);
      remontar();
    };
    node.addEventListener("webglcontextlost", alPerder, { capture: true });
    return () => {
      activo = false;
      clearTimeout(respaldo);
      clearTimeout(reintento);
      document.removeEventListener("visibilitychange", remontar);
      node.removeEventListener("webglcontextlost", alPerder, { capture: true });
      taller.current?.limpiar();
      taller.current = null;
    };
  }, [recursos, montaje]);
  useEffect(() => {
    if (idioma.current === locale) return;
    idioma.current = locale;
    taller.current?.traducir(locale);
  }, [locale]);

  useEffect(() => () => recursos.liberar(), [recursos]);

  return (
    <figure className="taller-polar" aria-label={t("Taller de Santa Claus")}>
      <div ref={host} className="taller-viewport" aria-hidden="true" />
      <div className="carga-taller" data-lista={lista || undefined} role="status" aria-live="polite">
        <span className="carga-copo" aria-hidden="true">✦</span>
        <span className="carga-texto">{lista ? t("El Polo Norte está listo") : t("Encendiendo el Polo Norte…")}</span>
      </div>
      <figcaption><span aria-hidden="true">✦</span> {t("Taller de Santa Claus")}</figcaption>
      {puedeRecordar && <dialog ref={postal} className={estilos.postal} aria-labelledby="titulo-blacky"
        onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <article>
          <button type="button" aria-label={t("Cerrar panel")} onClick={() => postal.current?.close()}>✕</button>
          <div className={estilos.retrato}>
            {foto !== "lista" && <svg aria-hidden="true" viewBox="0 0 100 100" width="84" fill="currentColor">
              <ellipse cx="18" cy="40" rx="9" ry="13" /><ellipse cx="38" cy="24" rx="9" ry="14" />
              <ellipse cx="62" cy="24" rx="9" ry="14" /><ellipse cx="82" cy="40" rx="9" ry="13" />
              <path d="M50 43 C32 43 10 79 27 86 Q33 89 50 83 Q67 89 73 86 C90 79 68 43 50 43" />
            </svg>}
            {/* Se descarga en cuanto la aldea está lista, sin competir con ella: al abrir la postal ya está. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {foto !== "ausente" && <img loading={lista ? "eager" : "lazy"} fetchPriority="low" src={process.env.NEXT_PUBLIC_BLACKY_PHOTO || "/images/blacky.webp"}
              alt="Blacky" style={{ opacity: foto === "lista" ? 1 : 0 }} onLoad={() => setFoto("lista")} onError={() => setFoto("ausente")} />}
          </div>
          <h2 id="titulo-blacky">{t("En honor a Blacky")}</h2>
          <p>{t("15 años · Siempre en nuestro corazón")}</p>
        </article>
      </dialog>}
    </figure>
  );
}
