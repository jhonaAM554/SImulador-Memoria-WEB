/*
 * tiempo.js — ayudas para trabajar con tiempos decimales (0.3 s, 0.1 s...).
 *
 * El motor solo sabe contar ticks ENTEROS. calcularEscala mira cuántos
 * decimales usa el usuario y devuelve 1, 10, 100 o 1000:
 *     todo entero       -> escala 1    (1 tick = 1 unidad)
 *     hasta 1 decimal   -> escala 10   (1 tick = 0.1)
 *     hasta 2 decimales -> escala 100  (1 tick = 0.01)
 */
const MAX_DECIMALES = 3;

/** Cuántos decimales tiene un número: 0.25 -> 2, 3 -> 0. */
function decimales(valor) {
  const texto = Number(valor).toFixed(6).replace(/0+$/, "");   // 0.250000 -> "0.25"
  const punto = texto.indexOf(".");
  return punto < 0 ? 0 : texto.length - punto - 1;
}

function calcularEscala(valores) {
  const dec = Math.max(0, ...valores.map(decimales));
  return Math.pow(10, Math.min(dec, MAX_DECIMALES));
}

/** Convierte ticks a texto: (3, 10) -> "0.3" ; (20, 10) -> "2". */
function formatear(ticks, escala, dec) {
  if (dec === undefined) dec = String(escala).length - 1;
  let texto = (ticks / escala).toFixed(dec);
  if (texto.includes(".")) texto = texto.replace(/0+$/, "").replace(/\.$/, "");
  return texto;
}

/** Promedios con hasta 3 decimales (1.21666 -> "1.217"). */
function formatearPromedio(ticks, escala) {
  return formatear(ticks, escala, 3);
}

/** Número escrito por el usuario, sin ceros sobrantes (2.0 -> "2"). */
function numero(valor) {
  return String(Number(Number(valor).toFixed(6)));
}

/** Porcentaje con hasta 1 decimal: 55 -> "55%", 12.5 -> "12.5%". */
function pct(valor) {
  return Number(valor).toFixed(1).replace(/0+$/, "").replace(/\.$/, "") + "%";
}
