/*
 * importar.js — LEER PROCESOS DESDE UN ARCHIVO (CSV, TXT o Excel .xlsx)
 * =====================================================================
 * No usa librerías externas: funciona sin internet.
 *
 *   archivo .csv / .txt  -> leerTablaCSV(texto)        -> filas (listas de textos)
 *   archivo .xlsx        -> leerTablaXLSX(buffer)      -> filas (listas de textos)
 *   filas                -> procesosDeTabla(filas)     -> lista de Proceso
 *
 * Columnas que entiende (en cualquier orden, si el archivo tiene encabezado):
 *   Proceso | Llegada | Duración | Memoria (K) | Prioridad (opcional) | Dir. fija (opcional)
 * Si NO hay encabezado, se asume ese mismo orden.
 */

// ---------------------------------------------------------------------
// 1. CSV / TXT
// ---------------------------------------------------------------------

/** Parte un texto CSV en filas y celdas. Separador: ; o tabulador o coma (se detecta solo). */
function leerTablaCSV(texto) {
  texto = texto.replace(/^﻿/, "");                       // quita la marca BOM de Excel
  const primera = texto.split(/\r?\n/).find(l => l.trim() !== "") || "";
  // el separador es el símbolo que más aparece en la primera línea (si empatan: ; luego tab luego coma)
  const cuenta = s => primera.split(s).length - 1;
  const sep = [";", "\t", ","].reduce((mejor, s) => (cuenta(s) > cuenta(mejor) ? s : mejor), ";");

  const filas = [];
  let fila = [], celda = "", entreComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') { celda += '"'; i++; }   // "" = una comilla
      else if (c === '"') entreComillas = false;
      else celda += c;
    } else if (c === '"') entreComillas = true;
    else if (c === sep) { fila.push(celda); celda = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(celda); celda = ""; filas.push(fila); fila = [];
    } else celda += c;
  }
  fila.push(celda); filas.push(fila);
  return filas;
}

// ---------------------------------------------------------------------
// 2. EXCEL (.xlsx)
// Un .xlsx es un ZIP con archivos XML. Aquí se abre el ZIP, se toma la
// primera hoja (xl/worksheets/sheet1.xml) y los textos compartidos.
// ---------------------------------------------------------------------

/** Descomprime un trozo "deflate" (lo usa el ZIP). El navegador ya sabe hacerlo. */
async function inflarRaw(bytes) {
  const flujo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

/** Lee un ZIP y devuelve {nombre_de_archivo: Uint8Array con su contenido}. */
async function abrirZip(buffer) {
  const datos = new Uint8Array(buffer);
  const v = new DataView(buffer);
  // 1) buscar el "final del directorio central" (firma 0x06054b50) desde el final
  let fin = -1;
  for (let i = datos.length - 22; i >= 0 && i >= datos.length - 70000; i--) {
    if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  }
  if (fin < 0) throw new Error("El archivo no parece un Excel .xlsx válido.");
  const cantidad = v.getUint16(fin + 10, true);
  let p = v.getUint32(fin + 16, true);

  // 2) recorrer el directorio central: una entrada por archivo del ZIP
  const archivos = {};
  const texto = new TextDecoder("utf-8");
  for (let k = 0; k < cantidad; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const metodo = v.getUint16(p + 10, true);          // 0 = guardado, 8 = comprimido
    const tamComprimido = v.getUint32(p + 20, true);
    const largoNombre = v.getUint16(p + 28, true);
    const largoExtra = v.getUint16(p + 30, true);
    const largoComentario = v.getUint16(p + 32, true);
    const posLocal = v.getUint32(p + 42, true);
    const nombre = texto.decode(datos.subarray(p + 46, p + 46 + largoNombre));
    p += 46 + largoNombre + largoExtra + largoComentario;

    if (!nombre.startsWith("xl/worksheets/") && nombre !== "xl/sharedStrings.xml") continue;   // solo lo necesario
    // 3) el contenido empieza después de la cabecera local del archivo
    const inicio = posLocal + 30 + v.getUint16(posLocal + 26, true) + v.getUint16(posLocal + 28, true);
    const crudo = datos.subarray(inicio, inicio + tamComprimido);
    archivos[nombre] = metodo === 0 ? crudo : await inflarRaw(crudo);
  }
  return archivos;
}

/** Convierte &amp; &lt; etc. del XML en texto normal. */
function desescaparXML(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
          .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");
}

/** Junta el texto de todos los <t>...</t> de un trozo de XML. */
function textosXML(xml) {
  let s = "";
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) s += m[1];
  return desescaparXML(s);
}

/** "B3" -> columna 1 (A = 0, B = 1, ...). */
function columnaDeReferencia(ref) {
  let n = 0;
  for (const c of ref.replace(/[0-9]/g, "")) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

/** Lee la primera hoja de un .xlsx y devuelve filas de textos (la fila 1 de Excel es filas[0]). */
async function leerTablaXLSX(buffer) {
  const zip = await abrirZip(buffer);
  const nombresHojas = Object.keys(zip).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort();
  if (!nombresHojas.length) throw new Error("No encontré ninguna hoja en el archivo Excel.");
  const hoja = nombresHojas.includes("xl/worksheets/sheet1.xml") ? "xl/worksheets/sheet1.xml" : nombresHojas[0];
  const decodificar = new TextDecoder("utf-8");

  // textos compartidos: Excel guarda cada texto una sola vez y las celdas apuntan a él
  const compartidos = [];
  if (zip["xl/sharedStrings.xml"]) {
    const xml = decodificar.decode(zip["xl/sharedStrings.xml"]);
    for (const m of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) compartidos.push(textosXML(m[1]));
  }

  const xml = decodificar.decode(zip[hoja]);
  const filas = [];
  for (const m of xml.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const atributos = m[1], contenido = m[2] || "";
    const ref = /\br="([A-Z]+)(\d+)"/.exec(atributos);
    if (!ref) continue;
    const tipo = (/\bt="(\w+)"/.exec(atributos) || [])[1];
    const valor = (/<v>([\s\S]*?)<\/v>/.exec(contenido) || [])[1];
    let texto = "";
    if (tipo === "s" && valor !== undefined) texto = compartidos[Number(valor)] ?? "";     // texto compartido
    else if (tipo === "inlineStr") texto = textosXML(contenido);                           // texto dentro de la celda
    else if (valor !== undefined) {
      texto = desescaparXML(valor);
      if (tipo !== "str" && tipo !== "b" && tipo !== "e" && texto !== "" && !Number.isNaN(Number(texto))) {
        texto = String(Number(Number(texto).toFixed(9)));        // 0.30000000000000004 -> 0.3
      }
    }
    const fila = Number(ref[2]) - 1, col = columnaDeReferencia(ref[1] + "1");
    while (filas.length <= fila) filas.push([]);
    while (filas[fila].length <= col) filas[fila].push("");
    filas[fila][col] = texto;
  }
  return filas;
}

// ---------------------------------------------------------------------
// 3. De filas a procesos
// ---------------------------------------------------------------------

/** "Duración (s)" -> "duracion": sin tildes, sin paréntesis, sin signos. */
function normalizarTitulo(t) {
  return String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
                  .replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");
}

// nombres de columna que se aceptan para cada campo
const TITULOS = {
  nombre:    ["proceso", "nombre", "id", "pid"],
  llegada:   ["llegada", "arribo", "tllegada", "tiempodellegada"],
  duracion:  ["duracion", "rafaga", "cpu", "tiempodecpu", "estancia", "tiempodeestancia"],
  memoria:   ["memoria", "tamano", "size", "mem"],
  prioridad: ["prioridad", "prio"],
  base:      ["dirfija", "base", "direccion", "dirbase"],
};

/** Texto -> número (acepta coma decimal y un "K" al final: 20K). Devuelve null si no es número. */
function numeroDeTexto(texto) {
  const t = String(texto).trim().replace(/k$/i, "").replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isNaN(n) ? null : n;
}

/** Convierte las filas leídas en una lista de Proceso. Si algo está mal, lanza Error con las filas problemáticas. */
function procesosDeTabla(filas) {
  filas = filas.map(f => f.map(c => String(c).trim()));
  const noVacia = f => f.some(c => c !== "");

  // ¿la primera fila es un encabezado? (si reconoce al menos 2 títulos conocidos)
  let primera = filas.findIndex(noVacia);
  if (primera < 0) throw new Error("El archivo está vacío.");
  const columna = { nombre: 0, llegada: 1, duracion: 2, memoria: 3, prioridad: 4, base: 5 };   // orden por defecto
  const titulos = filas[primera].map(normalizarTitulo);
  const encontrados = {};
  for (const [campo, nombres] of Object.entries(TITULOS)) {
    const i = titulos.findIndex(t => nombres.includes(t));
    if (i >= 0) encontrados[campo] = i;
  }
  let inicio = primera;                      // primera fila de datos
  if (Object.keys(encontrados).length >= 2) {
    for (const campo of ["nombre", "llegada", "duracion", "memoria"]) {
      if (!(campo in encontrados)) throw new Error(`Falta la columna «${campo === "duracion" ? "Duración" : campo[0].toUpperCase() + campo.slice(1)}» en el encabezado.`);
    }
    for (const campo of Object.keys(columna)) columna[campo] = campo in encontrados ? encontrados[campo] : -1;
    inicio = primera + 1;
  }

  const procesos = [], errores = [], vistos = new Set();
  for (let i = inicio; i < filas.length; i++) {
    const f = filas[i];
    if (!noVacia(f)) continue;
    const dato = campo => (columna[campo] >= 0 ? (f[columna[campo]] ?? "") : "");
    const donde = `Fila ${i + 1}`;
    let nombre = dato("nombre");
    if (nombre === "") { errores.push(`${donde}: falta el nombre del proceso.`); continue; }
    if (/^\d+$/.test(nombre)) nombre = "P" + nombre;            // 1 -> P1
    if (vistos.has(nombre)) { errores.push(`${donde}: el proceso ${nombre} está repetido.`); continue; }

    const llegada = numeroDeTexto(dato("llegada"));
    const duracion = numeroDeTexto(dato("duracion"));
    const memoria = numeroDeTexto(dato("memoria"));
    const prioridad = dato("prioridad") === "" ? 0 : numeroDeTexto(dato("prioridad"));
    const base = dato("base") === "" || dato("base") === "-" ? null : numeroDeTexto(dato("base"));
    const malos = [];
    if (llegada === null) malos.push("Llegada");
    if (duracion === null) malos.push("Duración");
    if (memoria === null || !Number.isInteger(memoria)) malos.push("Memoria (entero)");
    if (prioridad === null || !Number.isInteger(prioridad)) malos.push("Prioridad (entero)");
    if (dato("base") !== "" && dato("base") !== "-" && (base === null || !Number.isInteger(base))) malos.push("Dir. fija (entero)");
    if (malos.length) { errores.push(`${donde} (${nombre}): revisa ${malos.join(", ")}.`); continue; }

    vistos.add(nombre);
    procesos.push(new Proceso(nombre, llegada, duracion, memoria, prioridad, base));
  }

  if (errores.length) {
    const mostrar = errores.slice(0, 8).join("\n");
    throw new Error(mostrar + (errores.length > 8 ? `\n... y ${errores.length - 8} errores más.` : ""));
  }
  if (!procesos.length) throw new Error("No encontré procesos en el archivo.");
  return procesos;
}
