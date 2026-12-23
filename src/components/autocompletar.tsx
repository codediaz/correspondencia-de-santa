"use client";

import { ComboBox, Input, Label, ListBox, ListBoxItem, Popover } from "react-aria-components";
import { sugerir } from "@/lib/origen";
import { Bandera } from "./bandera";
import { useLanguage } from "./language";

type Opcion = { id: string; nombre: string };

export function Autocompletar({ campo, etiqueta, ayuda, valor, opciones, codigo, buscando = false, alElegir, cambiar }: {
  campo: "pais" | "ciudad";
  etiqueta: string;
  ayuda: string;
  valor: string;
  opciones: Opcion[];
  codigo?: string;
  /** Se está resolviendo la ubicación: el campo se ve en espera, pero escribir en él sigue siendo posible. */
  buscando?: boolean;
  alElegir: () => void;
  cambiar: (texto: string) => void;
}) {
  const { t } = useLanguage();
  const pais = campo === "pais";
  // La lista solo se abre si ya tenía opciones: sin texto se cargan tres, pero no se muestran.
  let items = valor.trim() ? sugerir(opciones, valor) : opciones.slice(0, 3);
  // El país debe salir de la lista: ante una errata se conserva lo sugerido hasta la última letra acertada.
  if (pais) for (let i = valor.length - 1; !items.length && i > 0; i--) items = sugerir(opciones, valor.slice(0, i));
  return (
    <ComboBox className="campo-origen" name={campo} formValue="text" allowsCustomValue
      inputValue={buscando ? "" : valor} onInputChange={texto => { if (!buscando || texto) cambiar(texto); }}
      onSelectionChange={id => { if (id !== null) alElegir(); }}
      items={items} menuTrigger="input">
      <Label>{etiqueta}</Label>
      <div className="entrada-origen" data-buscando={buscando || undefined}>
        {codigo && !buscando && <Bandera codigo={codigo} />}
        <Input maxLength={pais ? undefined : 30} autoComplete="off" placeholder={buscando ? t("Detectando…") : ayuda} />
      </div>
      <Popover className={valor.trim() && !buscando ? "lista-origen" : "hidden"} placement="bottom start" offset={4}>
        <ListBox<Opcion>>
          {item => (
            <ListBoxItem id={item.id} textValue={item.nombre}>
              {pais && <Bandera codigo={item.id} />}
              {item.nombre}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}
