import { sellos, type Sello } from "@/lib/santa";
import { MensajeroVoxel } from "./retratos-polares";

export function SelloPostal({ sello }: { sello: Sello }) {
  if (sello === "Elfo" || sello === "Reno" || sello === "Muñeco de nieve" || sello === "Duende navideño" || sello === "Rodolfo") {
    return <MensajeroVoxel sello={sello} className="sello-ilustrado" />;
  }
  return <>{sellos[sello]}</>;
}
