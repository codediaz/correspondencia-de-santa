import { useEffect, useRef } from "react";

export function DescensoTaller() {
  const tramo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const escena = tramo.current;
    if (!escena) return;
    const movimiento = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    function actualizar() {
      frame = 0;
      if (!escena || movimiento.matches) return;
      const rect = escena.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;
      const avance = Math.min(1, Math.max(0, (window.innerHeight - rect.top) / (window.innerHeight + rect.height)));
      escena.style.setProperty("--descenso", avance.toFixed(4));
    }

    function programar() {
      if (!frame && !movimiento.matches) frame = requestAnimationFrame(actualizar);
    }

    actualizar();
    window.addEventListener("scroll", programar, { passive: true });
    window.addEventListener("resize", programar);
    movimiento.addEventListener("change", programar);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", programar);
      window.removeEventListener("resize", programar);
      movimiento.removeEventListener("change", programar);
    };
  }, []);

  return <div ref={tramo} className="descenso-taller" aria-hidden="true">
    <div className="vista-taller"><div className="camara-taller">
      <div className="pared-fondo"><div className="ventana-taller" /></div>
      <div className="pared lateral-izquierda" /><div className="pared lateral-derecha" />
      <div className="suelo-taller" />
      <div className="mesa-taller"><i className="papel-taller" /><i className="vela-taller" /></div>
    </div></div>
  </div>;
}
