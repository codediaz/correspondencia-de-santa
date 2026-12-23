import { paises } from "@/lib/origen";

// En el mapa el nombre del país ya se muestra junto a la bandera.
export function Bandera({ codigo, locale }: { codigo: string; locale?: string }) {
  if (typeof codigo !== "string") return null;
  const iso = codigo.trim().toUpperCase();
  if (!Object.hasOwn(paises, iso)) return null;
  const nombre = locale ? new Intl.DisplayNames(locale, { type: "region" }).of(iso) : undefined;
  return <span role={nombre ? "img" : undefined} aria-label={nombre} aria-hidden={nombre ? undefined : true}
    className="bandera-iso"
    style={{ backgroundImage: `url(/banderas/${iso.toLowerCase()}.svg)` }} />;
}
