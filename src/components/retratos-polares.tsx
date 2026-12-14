import type { Sello } from "@/lib/santa";

// Sprites con caras iluminadas y laterales en sombra, sin otro contexto WebGL.
export function MensajeroVoxel({ sello, className }: { sello: Sello; className?: string }) {
  const nieve = sello === "Muñeco de nieve";
  const reno = sello === "Rodolfo" || sello === "Reno";
  const piel = nieve ? "#fff9ea" : reno ? "#c7854e" : "#ffcca0";
  const traje = nieve ? "#eefaff" : reno ? "#995534" : "#267859";
  return (
    <svg className={className} viewBox="0 0 32 36" aria-hidden="true" shapeRendering="crispEdges">
      <path fill="#412332" d="M8 31h7v4H7v-2h1zm10 0h6v2h2v2h-8z"/>
      <path fill={traje} d="M8 21h16v11H8zM4 23h4v7H4zm20-1h4v7h-4z"/>
      <path fill="#342137" opacity=".3" d="M21 22h3v10h-3zM8 30h13v2H8z"/>
      <path fill="#b61d32" d="M7 20h18v4H7zm11 4h4v5h-4z"/>
      <path fill="#ffcf64" d="M14 25h2v2h-2zm0 4h2v2h-2z"/>
      <path fill={piel} d="M6 9h20v12H6zM3 12h3v5H3zm23 0h3v5h-3z"/>
      <path fill="#542839" opacity=".23" d="M23 9h3v12h-3zM6 19h17v2H6z"/>
      {reno ? <>
        <path fill="#653825" d="M4 1h3v5h2V3h3v7H6V8H2V4h2zm24 0h-3v5h-2V3h-3v7h6V8h4V4h-2z"/>
        <path fill="#ffe2ad" d="M10 16h12v5H10z"/>
      </> : nieve ? <>
        <path fill="#292734" d="M9 1h14v7h5v3H4V8h5z"/>
        <path fill="#cf2534" d="M9 6h14v2H9z"/>
      </> : <>
        <path fill="#238056" d="M6 10V7h3V4h4V1h10v3h4v4h-6V6h-3v4z"/>
        <path fill="#ffcf64" d="M25 6h5v5h-5z"/>
        <path fill="#ce2337" d="M5 9h22v3H5z"/>
      </>}
      <path fill="#2a2025" d="M10 13h3v3h-3zm9 0h3v3h-3z"/>
      <path fill={nieve ? "#ff8525" : "#d62031"} d={nieve ? "M14 16h7v2h-7z" : reno ? "M13 15h6v4h-6z" : "M14 18h4v1h-4z"}/>
    </svg>
  );
}

export function MedallaSanta({ hablando }: { hablando: boolean }) {
  return (
    <svg aria-hidden="true" className="medalla-santa no-print" data-hablando={hablando || undefined} viewBox="0 0 32 32">
      <path fill="#ab162c" d="M2 32v-5h4v-3h20v3h4v5z"/>
      <g className="cabeza-santa">
        <path fill="#bb2032" d="M6 12V8h3V5h4V3h10v2h4v3h2v4z"/>
        <path fill="#f94340" d="M10 8V6h4V4h6v2h-4v2z"/>
        <path fill="#fff9dc" d="M26 9h5v5h-5zM5 10h21v12H5z"/>
        <path fill="#f4aa74" d="M7 13h17v8H7z"/>
        <path fill="#fff9ec" d="M8 13h6v2H8zm9 0h6v2h-6z"/>
        <path fill="#382337" d="M10 15h2v3h-2zm9 0h2v3h-2z"/>
        <path fill="#de644d" d="M13 17h5v3h-5zm-6 1h4v2H7zm13 0h4v2h-4z"/>
        <path fill="#671c25" d="M12 20h7v5h-7z"/>
        <g className="barba-santa">
          <path fill="#d5e3f2" d="M5 20h7v2h7v-2h7v5h-3v3h-4v2h-7v-2H8v-3H5z"/>
          <path fill="#fffbed" d="M6 20h5v3h9v-3h4v4h-3v2h-3v2h-6v-2H9v-2H6z"/>
        </g>
        <path fill="white" d="M8 20h5v-1h5v1h5v2h-6v-1h-3v1H8z"/>
      </g>
    </svg>
  );
}
