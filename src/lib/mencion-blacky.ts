const blacky = /\bblacky\b/i;

export function mencionaBlacky(nombre: string, mensaje: string) {
  return blacky.test(nombre) || blacky.test(mensaje);
}
