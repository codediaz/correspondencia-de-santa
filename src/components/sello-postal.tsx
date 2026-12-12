import { sellos, type Sello } from "@/lib/santa";

export function SelloPostal({ sello }: { sello: Sello }) {
  const duende = sello === "Duende navideño" || sello === "Elfo";
  const rodolfo = sello === "Rodolfo" || sello === "Reno";
  const muneco = sello === "Muñeco de nieve";
  if (muneco) return (
    <svg viewBox="0 0 80 80" className="sello-ilustrado" aria-hidden="true">
      <circle cx="40" cy="58" r="19" fill="#f4f8ff" stroke="#c9d6e6" strokeWidth="2"/>
      <circle cx="40" cy="30" r="14" fill="#f4f8ff" stroke="#c9d6e6" strokeWidth="2"/>
      <path fill="#2b2a2e" d="M27 18h26v4H27z"/><path fill="#2b2a2e" d="M31 3h18v16H31z"/>
      <path fill="#bd3437" d="M31 14h18v4H31z"/>
      <g fill="#2b2a2e"><circle cx="35" cy="28" r="2"/><circle cx="45" cy="28" r="2"/><circle cx="40" cy="52" r="2"/><circle cx="40" cy="61" r="2"/></g>
      <path fill="#f08a2c" d="m40 31 11 3-11 2z"/>
      <path fill="#bd3437" d="M25 41q15 6 30 0v5q-15 5-30 0z"/><path fill="#bd3437" d="M47 44h6l-1 12h-6z"/>
    </svg>
  );
  if (!duende && !rodolfo) return <>{sellos[sello]}</>;

  return (
    <svg viewBox="0 0 80 80" className="sello-ilustrado" aria-hidden="true">
      {duende ? <>
        <path fill="#e8b185" d="M21 45 6 34q1 23 18 22m32-11 17-11q-2 22-20 22"/>
        <path fill="#266446" d="M13 79q2-21 27-22 23 0 27 22"/>
        <ellipse cx="40" cy="47" rx="22" ry="23" fill="#ffcea0"/>
        <path fill="#287952" d="M16 38Q21 20 36 10 49 2 68 17L55 19Q43 16 54 35Z"/>
        <circle cx="67" cy="18" r="5" fill="#ffd47c"/>
        <path d="m17 34 38-5 3 10-40 6Z" fill="#bd3437"/>
        <path d="m24 68 10 6 7-5 7 5 9-8" fill="#dd393d"/>
        <g fill="#483029"><circle cx="31" cy="48" r="2.4"/><circle cx="47" cy="46" r="2.4"/></g>
        <path d="M34 57q7 7 14-2" fill="none" stroke="#963f39" strokeWidth="2.5" strokeLinecap="round"/>
      </> : <>
        <g fill="none" stroke="#d6aa72" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M28 34 17 18 16 5m4 18L8 18m10-3 7-8M52 34l11-16 1-13m-4 18 12-5m-10-3-7-8"/>
        </g>
        <path fill="#bd8259" d="M29 38Q12 21 5 29q4 16 23 18m24-9q17-17 23-9-4 16-23 18"/>
        <ellipse cx="40" cy="48" rx="20" ry="24" fill="#bb8055"/>
        <ellipse cx="40" cy="58" rx="15" ry="12" fill="#f4c899"/>
        <g fill="#322a26"><circle cx="31" cy="46" r="2.5"/><circle cx="49" cy="46" r="2.5"/></g>
        <path fill="#277454" d="m23 66 32 1-1 8-12-2-5 7-8-2 4-7-10-1Z"/>
        <ellipse cx="40" cy="55" rx="8" ry="6" fill="#da303b"/><circle cx="37" cy="53" r="2" fill="#ffd3a2"/>
      </>}
    </svg>
  );
}
