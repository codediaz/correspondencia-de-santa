"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { CartaRecord } from "@/lib/santa";

const MAX_CARTA_LENGTH = 500;

const SUGERENCIAS_RAPIDAS = [
  {
    icono: "✨",
    texto: "Este año me esforcé mucho y quiero desearte una Feliz Navidad.",
  },
  {
    icono: "🎁",
    texto:
      "Me encantaría recibir un libro de aventuras y mucha alegría para mi familia.",
  },
  {
    icono: "🦌",
    texto:
      "Mándale un saludo especial a Rodolfo y a todos los elfos del taller.",
  },
  {
    icono: "🍪",
    texto: "Prometo dejar leche y galletas junto al árbol en Nochebuena.",
  },
];

type TabActiva = "postal" | "recientes";

const COPOS_NIEVE = [
  { left: "6%", size: 5, duration: "14s", delay: "0s", opacity: 0.5 },
  { left: "15%", size: 4, duration: "17s", delay: "-4s", opacity: 0.4 },
  { left: "24%", size: 6, duration: "15s", delay: "-8s", opacity: 0.45 },
  { left: "34%", size: 4, duration: "19s", delay: "-2s", opacity: 0.35 },
  { left: "44%", size: 5, duration: "16s", delay: "-10s", opacity: 0.5 },
  { left: "54%", size: 4, duration: "18s", delay: "-5s", opacity: 0.4 },
  { left: "63%", size: 6, duration: "14.5s", delay: "-1s", opacity: 0.45 },
  { left: "72%", size: 4, duration: "17.5s", delay: "-7s", opacity: 0.4 },
  { left: "81%", size: 5, duration: "15.5s", delay: "-3s", opacity: 0.5 },
  { left: "90%", size: 4, duration: "19.5s", delay: "-9s", opacity: 0.35 },
];

export default function Home() {
  const [nombre, setNombre] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [carta, setCarta] = useState("");

  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [postalActual, setPostalActual] = useState<CartaRecord | null>(null);
  const [cartasRecientes, setCartasRecientes] = useState<CartaRecord[]>([]);
  const [cargandoRecientes, setCargandoRecientes] = useState(false);
  const [tabActiva, setTabActiva] = useState<TabActiva>("postal");

  async function cargarCartasRecientes() {
    setCargandoRecientes(true);
    try {
      const res = await fetch("/api/carta");
      if (res.ok) {
        const data = (await res.json()) as { cartas: CartaRecord[] };
        setCartasRecientes(data.cartas ?? []);
      }
    } catch {
      // Silencioso en carga inicial; se reintenta al cambiar de pestaña o enviar
    } finally {
      setCargandoRecientes(false);
    }
  }

  useEffect(() => {
    let activo = true;
    fetch("/api/carta")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { cartas?: CartaRecord[] } | null) => {
        if (activo && data?.cartas) {
          setCartasRecientes(data.cartas);
        }
      })
      .catch(() => {
        // Silencioso en carga inicial; se reintenta al cambiar de pestaña o enviar
      });
    return () => {
      activo = false;
    };
  }, []);

  function aplicarSugerencia(sugerencia: string) {
    setCarta((prev) => {
      const base = prev.trim();
      const combinado = base ? `${base} ${sugerencia}` : sugerencia;
      return combinado.slice(0, MAX_CARTA_LENGTH);
    });
    if (error) setError(null);
  }

  async function manejarEnvio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!nombre.trim() || !ciudad.trim() || !carta.trim()) {
      setError("Por favor completa tu nombre, tu ciudad y tu carta para Santa.");
      return;
    }

    setEnviando(true);
    try {
      const res = await fetch("/api/carta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: nombre.trim(),
          ciudad: ciudad.trim(),
          carta: carta.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data?.error ?? "Ocurrió un error al enviar tu carta.");
        return;
      }

      const nuevaCarta = data.carta as CartaRecord;
      setPostalActual(nuevaCarta);
      setCartasRecientes((prev) => [nuevaCarta, ...prev]);
      setTabActiva("postal");
      setCarta("");
    } catch {
      setError("No pudimos conectar con el Polo Norte. Inténtalo de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="editorial-holiday-bg relative min-h-screen overflow-x-hidden text-[#1f1612]">
      {/* Nieve ambiental sutil */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {COPOS_NIEVE.map((copo, idx) => (
          <span
            key={idx}
            className="snowflake"
            style={{
              left: copo.left,
              width: `${copo.size}px`,
              height: `${copo.size}px`,
              opacity: copo.opacity,
              animationDuration: copo.duration,
              animationDelay: copo.delay,
            }}
          />
        ))}
      </div>

      {/* Header editorial con glassmorphism */}
      <header className="animate-fade-slide-up sticky top-0 z-20 border-b border-[#C59B27]/25 bg-white/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-5 text-center sm:flex-row sm:px-6 sm:text-left">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#C59B27]">
              Oficina Postal del Polo Norte
            </p>
            <h1 className="mt-0.5 font-serif text-3xl font-bold tracking-tight text-[#8B1E24] sm:text-4xl">
              La Correspondencia de Santa
            </h1>
          </div>

          <span className="inline-flex items-center gap-2.5 rounded-full border border-[#C59B27]/35 bg-[#163A28]/5 px-4 py-1.5 text-sm font-medium text-[#163A28] shadow-sm">
            <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-600" />
            </span>
            Buzón mágico abierto
          </span>
        </div>
      </header>

      {/* Grid Principal */}
      <main className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:py-12">
        {/* Panel Izquierdo: Formulario */}
        <section
          aria-labelledby="titulo-formulario"
          className="animate-fade-slide-up-1 rounded-2xl border border-[#C59B27]/25 bg-white p-6 shadow-xl shadow-amber-950/5 sm:p-8 lg:col-span-6"
        >
          <div className="mb-6">
            <h2
              id="titulo-formulario"
              className="font-serif text-2xl font-bold text-[#8B1E24] sm:text-[26px]"
            >
              Escribe tu carta
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5c4b43]">
              Cuéntale a Santa tus deseos navideños y recibe una postal
              personalizada directa desde el Polo Norte.
            </p>
          </div>

          <form onSubmit={manejarEnvio} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="nombre"
                  className="block text-sm font-semibold text-[#2d211c]"
                >
                  Tu nombre
                </label>
                <input
                  id="nombre"
                  name="nombre"
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Sofía"
                  maxLength={80}
                  required
                  className="mt-1.5 w-full rounded-xl border border-stone-200 bg-[#FDFBF7] px-3.5 py-2.5 text-base text-[#1f1612] placeholder:text-stone-400 transition-all duration-200 ease-out focus:border-[#8B1E24] focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
              </div>

              <div>
                <label
                  htmlFor="ciudad"
                  className="block text-sm font-semibold text-[#2d211c]"
                >
                  Tu ciudad
                </label>
                <input
                  id="ciudad"
                  name="ciudad"
                  type="text"
                  value={ciudad}
                  onChange={(e) => setCiudad(e.target.value)}
                  placeholder="Ej. Madrid"
                  maxLength={80}
                  required
                  className="mt-1.5 w-full rounded-xl border border-stone-200 bg-[#FDFBF7] px-3.5 py-2.5 text-base text-[#1f1612] placeholder:text-stone-400 transition-all duration-200 ease-out focus:border-[#8B1E24] focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="carta"
                  className="block text-sm font-semibold text-[#2d211c]"
                >
                  Tu carta para Santa
                </label>
                <span
                  className={`text-xs font-medium transition-colors ${
                    carta.length >= MAX_CARTA_LENGTH
                      ? "text-[#8B1E24]"
                      : "text-stone-500"
                  }`}
                >
                  {carta.length}/{MAX_CARTA_LENGTH}
                </span>
              </div>
              <textarea
                id="carta"
                name="carta"
                rows={5}
                value={carta}
                onChange={(e) =>
                  setCarta(e.target.value.slice(0, MAX_CARTA_LENGTH))
                }
                placeholder="Querido Santa, esta Navidad me gustaría..."
                maxLength={MAX_CARTA_LENGTH}
                required
                className="mt-1.5 w-full resize-y rounded-xl border border-stone-200 bg-[#FDFBF7] px-3.5 py-2.5 text-base leading-relaxed text-[#1f1612] placeholder:text-stone-400 transition-all duration-200 ease-out focus:border-[#8B1E24] focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>

            <div>
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
                Sugerencias rápidas
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGERENCIAS_RAPIDAS.map((sugerencia) => (
                  <button
                    key={sugerencia.texto}
                    type="button"
                    onClick={() => aplicarSugerencia(sugerencia.texto)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#C59B27]/30 bg-[#FDFBF7] px-3.5 py-1.5 text-left text-xs font-medium text-[#3d2e27] shadow-xs transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#8B1E24]/40 hover:bg-amber-50/80 hover:text-[#8B1E24]"
                  >
                    <span aria-hidden="true">{sugerencia.icono}</span>
                    <span>{sugerencia.texto}</span>
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#8B1E24]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={enviando}
              className="group relative flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-gradient-to-r from-[#991B1B] to-[#7F1D1D] px-5 py-3.5 text-base font-semibold text-white shadow-lg shadow-red-900/25 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:brightness-110 hover:shadow-xl hover:shadow-red-900/30 focus:outline-none focus:ring-2 focus:ring-[#C59B27] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-75 disabled:hover:translate-y-0"
            >
              {enviando ? (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-block animate-bounce text-lg"
                  >
                    ✉️
                  </span>
                  <span>Enviando al Polo Norte...</span>
                </>
              ) : (
                <>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 group-hover:translate-x-0.5"
                  >
                    ✉️
                  </span>
                  <span>Enviar carta al Polo Norte</span>
                </>
              )}
            </button>
          </form>
        </section>

        {/* Panel Derecho: Buzón postal navideño */}
        <section
          aria-labelledby="titulo-buzon"
          className="animate-fade-slide-up-2 flex flex-col rounded-2xl border border-[#C59B27]/25 bg-white p-6 shadow-xl shadow-amber-950/5 sm:p-8 lg:col-span-6"
        >
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="titulo-buzon"
              className="font-serif text-2xl font-bold text-[#163A28] sm:text-[26px]"
            >
              Buzón postal navideño
            </h2>

            {/* Segmented control moderno */}
            <div
              role="tablist"
              aria-label="Vistas del buzón"
              className="relative inline-grid grid-cols-2 rounded-xl border border-stone-200/80 bg-[#F4EFE6] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tabActiva === "postal"}
                onClick={() => setTabActiva("postal")}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all duration-200 ease-out ${
                  tabActiva === "postal"
                    ? "bg-[#163A28] text-white shadow-sm"
                    : "text-[#4a3b34] hover:text-[#163A28]"
                }`}
              >
                Postal de Santa
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tabActiva === "recientes"}
                onClick={() => {
                  setTabActiva("recientes");
                  void cargarCartasRecientes();
                }}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all duration-200 ease-out ${
                  tabActiva === "recientes"
                    ? "bg-[#163A28] text-white shadow-sm"
                    : "text-[#4a3b34] hover:text-[#163A28]"
                }`}
              >
                Cartas recientes ({cartasRecientes.length})
              </button>
            </div>
          </div>

          {tabActiva === "postal" ? (
            <div className="flex flex-1 flex-col">
              {enviando ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#C59B27]/40 bg-[#FDFBF7] p-8 text-center">
                  <p className="animate-bounce text-4xl" aria-hidden="true">
                    🛷
                  </p>
                  <p className="mt-3 font-serif text-xl font-semibold text-[#8B1E24]">
                    Los elfos están entregando tu carta...
                  </p>
                  <p className="mt-1 text-sm text-[#5c4b43]">
                    Santa está preparando tu postal desde el taller.
                  </p>
                </div>
              ) : postalActual ? (
                <div
                  key={postalActual.id}
                  className="animate-postcard-arrive postcard-frame flex flex-1 flex-col rounded-xl shadow-lg"
                >
                  <article className="cotton-paper flex flex-1 flex-col justify-between rounded-lg p-6 shadow-inner sm:p-7">
                    <div>
                      <div className="flex items-start justify-between gap-4 border-b border-[#C59B27]/25 pb-4">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#8B1E24]">
                            Correo Aéreo · Polo Norte
                          </p>
                          <p className="mt-1 text-sm font-medium text-[#5c4b43]">
                            Para:{" "}
                            <strong className="text-[#1f1612]">
                              {postalActual.nombre}
                            </strong>{" "}
                            ({postalActual.ciudad})
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          {/* Matasellos circular vintage */}
                          <div
                            aria-hidden="true"
                            className="hidden h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full border border-[#8B1E24]/35 text-center text-[8px] font-bold uppercase leading-tight tracking-wider text-[#8B1E24]/70 sm:flex"
                          >
                            <span>Polo Norte</span>
                            <span className="my-0.5 h-px w-8 bg-[#8B1E24]/30" />
                            <span>Oficial</span>
                          </div>

                          {/* Estampilla con borde dentado y destello dorado */}
                          <div className="animate-stamp-glow flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-sm border-2 border-dashed border-[#8B1E24]/70 bg-gradient-to-b from-red-50 to-amber-50/70 text-center shadow-sm">
                            <span className="text-xl" aria-hidden="true">
                              🎅
                            </span>
                            <span className="text-[8px] font-bold uppercase tracking-wider text-[#8B1E24]">
                              Polo Norte
                            </span>
                          </div>
                        </div>
                      </div>

                      <p
                        style={{ fontFamily: "var(--font-handwriting), cursive" }}
                        className="mt-5 whitespace-pre-line text-2xl leading-relaxed text-[#1f1612] sm:text-[26px]"
                      >
                        {postalActual.respuesta}
                      </p>
                    </div>

                    <div className="mt-6 flex flex-col gap-1 border-t border-[#C59B27]/20 pt-3 sm:flex-row sm:items-center sm:justify-between">
                      <p
                        style={{ fontFamily: "var(--font-handwriting), cursive" }}
                        className="text-2xl font-bold text-[#8B1E24]"
                      >
                        Santa Claus, Polo Norte
                      </p>
                      <span className="text-xs text-stone-500">
                        Matasellos oficial ·{" "}
                        {new Date(postalActual.fecha).toLocaleString("es-ES", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                    </div>
                  </article>
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#C59B27]/40 bg-[#FDFBF7] p-8 text-center">
                  <p className="text-4xl" aria-hidden="true">
                    📮
                  </p>
                  <h3 className="mt-3 font-serif text-xl font-bold text-[#2d211c]">
                    Tu postal aparecerá aquí
                  </h3>
                  <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-[#5c4b43]">
                    Completa el formulario de la izquierda y envíale tu carta a
                    Santa para recibir su respuesta.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {cargandoRecientes && cartasRecientes.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#5c4b43]">
                  Cargando cartas recientes...
                </p>
              ) : cartasRecientes.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#C59B27]/40 bg-[#FDFBF7] p-8 text-center">
                  <p className="text-3xl" aria-hidden="true">
                    ❄️
                  </p>
                  <p className="mt-2 text-sm font-medium text-[#5c4b43]">
                    Aún no hay cartas en el buzón. ¡Sé la primera persona en
                    escribirle a Santa!
                  </p>
                </div>
              ) : (
                cartasRecientes.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl border border-[#C59B27]/20 bg-[#FDFBF7] p-4 shadow-xs transition-all duration-200 ease-out hover:border-[#C59B27]/45 hover:bg-white hover:shadow-md"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#8B1E24]">
                        {item.nombre}{" "}
                        <span className="font-normal text-[#5c4b43]">
                          desde {item.ciudad}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setPostalActual(item);
                          setTabActiva("postal");
                        }}
                        className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#163A28] transition-all duration-200 ease-out hover:bg-[#163A28]/10"
                      >
                        Ver postal →
                      </button>
                    </div>
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#2d211c]">
                      “{item.carta}”
                    </p>
                  </article>
                ))
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
