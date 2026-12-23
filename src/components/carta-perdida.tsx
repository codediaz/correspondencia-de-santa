"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { MensajeroVoxel } from "@/components/retratos-polares";
import { preferredLocale, translate, type Locale } from "@/lib/locale";
import estilos from "./carta-perdida.module.css";

/** Idioma de la ruta, luego el guardado y por último el del navegador (la página 404 es estática). */
function idioma(): Locale {
  const ruta = window.location.pathname.split("/")[1];
  if (ruta === "es" || ruta === "en-US") return ruta;
  const guardado = document.cookie.match(/(?:^|;\s*)santa-language=(es|en-US)(?:;|$)/)?.[1];
  return guardado ? guardado as Locale : preferredLocale(navigator.languages.join(","));
}
const sinCambios = () => () => {};

export function CartaPerdida() {
  const locale = useSyncExternalStore<Locale>(sinCambios, idioma, () => "es");
  const t = (texto: string) => translate(locale, texto);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = translate(locale, "Dirección no encontrada · Cartas a Santa");
  }, [locale]);

  return (
    <main className={estilos.pagina}>
      <div className={estilos.sobre} aria-hidden="true">
        <div className={estilos.papel}>
          <p className={estilos.direccion}>
            <span>{t("Casa sin número")}</span>
            <span>{t("Calle que no existe")}</span>
            <span>{t("Cerca del Polo Norte")}</span>
          </p>
          <div className={estilos.estampilla}><MensajeroVoxel sello="Rodolfo" /></div>
          <p className={estilos.devuelta}><b>404</b>{t("Devuelta al remitente")}</p>
        </div>
      </div>
      <div className={estilos.texto}>
        <h1>{t("Rodolfo no encontró esta dirección")}</h1>
        <p>{t("La página que buscas no existe o cambió de lugar. El buzón de Santa sigue abierto y listo para recibir tu carta.")}</p>
        <Link href={`/${locale}`} prefetch={false} className={estilos.volver}>{t("Volver al buzón de Santa")}</Link>
      </div>
    </main>
  );
}
