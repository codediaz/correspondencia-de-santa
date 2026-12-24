/** Topes de resolución del lienzo 3D: densidad máxima y píxeles totales. */
export type TopesRender = { densidad: number; pixeles: number };

/** Para escenas con ajuste automático (taller) o lienzos pequeños (globo del formulario). */
export const topesNitidos = (movil: boolean): TopesRender =>
  movil ? { densidad: 2, pixeles: 2_000_000 } : { densidad: 2, pixeles: 3_700_000 };

/** Para escenas a pantalla completa que no miden su fluidez y, por tanto, no pueden bajar solas. */
export const topesFijos = (movil: boolean): TopesRender =>
  movil ? { densidad: 1.5, pixeles: 1_200_000 } : { densidad: 2, pixeles: 1_800_000 };

export const escalaMaxima = (ancho: number, alto: number, topes: TopesRender) =>
  Math.min(topes.densidad, Math.sqrt(topes.pixeles / (ancho * alto)));

const MINIMA = .7;
const LENTO = 21, FLUIDO = 17.3;

/**
 * Ajuste automático: empieza en 1×, sube poco a poco si va fluido y baja si va lento.
 * Recuerda el nivel que no aguantó y espera cada vez más para reintentarlo, así no sube y baja sin parar.
 */
export class CalidadRender {
  escala = 1;
  private muestras = 0;
  private acumulado = 0;
  private ultimoAjuste = 0;
  private fallida = Infinity;
  private reintento = 0;
  private espera = 15_000;

  /** Anota un fotograma; devuelve `true` si cambió la escala. `leerMaxima` da la que admiten la pantalla y los topes. */
  medir(delta: number, ahora: number, leerMaxima: () => number) {
    if (delta <= 0 || delta > 1000 || ahora - this.ultimoAjuste < 1200) return false;
    this.acumulado += delta;
    this.muestras++;
    if (this.muestras < 15 || (this.muestras < 120 && this.acumulado / this.muestras <= LENTO)) return false;
    const media = this.acumulado / this.muestras;
    this.muestras = this.acumulado = 0;
    const maxima = leerMaxima();
    // Por encima de `maxima` el lienzo ya está recortado: se parte de la escala que de verdad se ve.
    const actual = Math.min(this.escala, maxima);
    let siguiente = actual;
    if (media > LENTO) {
      siguiente = Math.min(actual, Math.max(MINIMA, actual - .15));
      if (siguiente < actual) {
        this.fallida = actual;
        this.reintento = ahora + this.espera;
        this.espera = Math.min(this.espera * 2, 600_000);
      }
    } else if (media < FLUIDO) {
      siguiente = Math.min(maxima, actual + .1);
      if (siguiente > this.fallida - .05 && ahora < this.reintento) siguiente = actual;
    }
    if (siguiente === this.escala) return false;
    this.ultimoAjuste = ahora;
    this.escala = siguiente;
    return true;
  }
}
