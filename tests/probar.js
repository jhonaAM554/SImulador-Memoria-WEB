/*
 * probar.js — pruebas del motor (sin navegador).  Uso:  node tests/probar.js
 * Comprueba que el simulador web da los MISMOS resultados que los talleres de clase.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

// Se juntan los archivos del motor y se ejecutan juntos (igual que hace el navegador).
const archivos = ["tiempo", "modelos", "algoritmos", "memoria", "motor", "importar", "comparar", "paginacion", "ejemplos"];
const codigo = archivos.map(a => fs.readFileSync(path.join(__dirname, "..", "js", a + ".js"), "utf8")).join("\n");
const api = vm.runInNewContext(codigo + "\n({simular, vistaInicial, cargarEjemplo, Proceso, Configuracion, pct, leerTablaCSV, leerTablaXLSX, procesosDeTabla, compararAjustes, datosPaginas, traducirDireccion, tiempoEfectivo, aciertoMinimo, fallosMaximos, bitsPara})",
  { TextDecoder, DecompressionStream, Blob, Response });
const { simular, vistaInicial, cargarEjemplo, leerTablaCSV, leerTablaXLSX, procesosDeTabla, compararAjustes,
        datosPaginas, traducirDireccion, tiempoEfectivo, aciertoMinimo, fallosMaximos, bitsPara } = api;

let ok = 0, mal = 0;
function igual(nombre, obtenido, esperado) {
  const a = JSON.stringify(obtenido), b = JSON.stringify(esperado);
  if (a === b) { ok++; console.log("  ok   ", nombre); }
  else { mal++; console.log("  FALLA", nombre, "\n         obtenido:", a, "\n         esperado:", b); }
}
const correr = (i, cambios) => {
  const { config, procesos } = cargarEjemplo(i);
  if (cambios) cambios(config);
  return simular(config, procesos);
};
const K = f => [f.ind.ocupado, f.ind.libre, f.ind.fi, f.ind.fe];
const gantt = r => {            // [[proceso, desde, hasta], ...] en ticks
  const out = [];
  r.historia.forEach(f => {
    const u = out[out.length - 1];
    if (u && u[0] === f.cpu) u[2] = f.t + 1; else out.push([f.cpu, f.t, f.t + 1]);
  });
  return out;
};
const ubic = (r, n) => r.procesos.find(p => p.nombre === n).ubicacion;

console.log("Ejemplo 1: taller de particiones fijas");
let r = correr(0);
igual("retorno medio", r.fmtPromedio(r.retornoMedio()), "1.217");
igual("espera media", r.fmtPromedio(r.esperaMedia()), "0.833");
igual("duración total (ticks)", r.totalTicks, 23);
igual("t=2.1 -> ocupado,libre,F.I.,F.E.", K(r.historia[21]), [22, 14, 4, 0]);
igual("t=2.1 -> % ocupado/libre/F.I.", [55, 35, 10].map((x, i) => r.historia[21].ind.pct([22, 14, 4][i])), [55, 35, 10]);
igual("F.E. = 14K en t=0 y t=2.0", [r.historia[0].ind.fe, r.historia[20].ind.fe], [14, 14]);
igual("t=0   (ocupado,libre,F.I.,F.E.)", K(r.historia[0]), [14, 14, 12, 14]);
igual("t=0.3", K(r.historia[3]), [12, 14, 14, 14]);
igual("t=0.4", K(r.historia[4]), [17, 14, 9, 14]);
igual("t=0.9", K(r.historia[9]), [25, 14, 1, 14]);

console.log("Ejemplo 2: dónde cae P1 y P2 con cada ajuste (dinámicas, 170K)");
for (const [aj, p1, p2] of [["primer", 40, 86], ["mejor", 86, 112], ["peor", 147, 40]]) {
  r = correr(1, c => c.ajuste = aj);
  igual(aj, [ubic(r, "P1"), ubic(r, "P2")], [`dirección ${p1}K`, `dirección ${p2}K`]);
}

console.log("Ejemplo 3: fragmentación interna (100K, una cola, mejor ajuste)");
r = correr(2);
igual("t=4 -> (87, 0, 13, 0)", K(r.historia[4]), [87, 0, 13, 0]);

console.log("Ejemplo 4: fragmentación externa");
r = correr(3);
igual("F.E. = 50K en t=5", r.historia[5].ind.fe, 50);
igual("sin compactar: retorno 9.75, espera 5.25", [r.fmtPromedio(r.retornoMedio()), r.fmtPromedio(r.esperaMedia())], ["9.75", "5.25"]);
igual("sin compactar: P4 admitido en 15", r.procesos.find(p => p.nombre === "P4").admision, 15);
r = correr(3, c => c.compactar = true);
igual("compactando: retorno 8, espera 3.5", [r.fmtPromedio(r.retornoMedio()), r.fmtPromedio(r.esperaMedia())], ["8", "3.5"]);
igual("compactando: P4 admitido en 5, P2 fin 18", [r.procesos.find(p => p.nombre === "P4").admision, r.procesos.find(p => p.nombre === "P2").fin], [5, 18]);

console.log("Ejemplo 5: espera media según el algoritmo (P0 0/6, P1 1/3, P2 3/2, P3 5/4)");
for (const [alg, esp, ret] of [["FCFS", "4.25", "8"], ["SJF", "4", "7.75"], ["SRTF", "2.75", "6.5"], ["RR", "5.25", "9"]]) {
  r = correr(4, c => c.algoritmo = alg);
  igual(alg, [r.fmtPromedio(r.esperaMedia()), r.fmtPromedio(r.retornoMedio())], [esp, ret]);
}
r = correr(4, c => c.algoritmo = "SJF");
igual("Gantt SJF", gantt(r), [["P0", 0, 6], ["P2", 6, 8], ["P1", 8, 11], ["P3", 11, 15]]);
r = correr(4);
igual("Gantt FCFS", gantt(r).map(x => x[0]), ["P0", "P1", "P2", "P3"]);

console.log("Ejemplo 6: prioridades sin desalojo");
r = correr(5);
igual("Gantt", gantt(r), [["P2", 0, 1], ["P5", 1, 6], ["P1", 6, 16], ["P3", 16, 18], ["P4", 18, 19]]);
igual("espera media 8.2 y retorno medio 12", [r.fmtPromedio(r.esperaMedia()), r.fmtPromedio(r.retornoMedio())], ["8.2", "12"]);

console.log("Tiempo de respuesta (inicio - llegada)");
r = correr(4);
igual("FCFS ej.5: 0, 5, 6, 6 (media 4.25)", [r.procesos.map(p => p.respuesta), r.fmtPromedio(r.respuestaMedia())], [[0, 5, 6, 6], "4.25"]);
r = correr(4, c => c.algoritmo = "SRTF");
igual("SRTF ej.5: 0, 0, 1, 1", r.procesos.map(p => p.respuesta), [0, 0, 1, 1]);

console.log("% de uso de la CPU (nuevo)");
r = correr(4);
igual("ej.5 FCFS: CPU ocupada 100%", r.usoCpu(), 100);
// P0 llega en t=2 -> la CPU está ociosa 2 ticks de 8 -> 75%
{
  const c = new api.Configuracion(); c.tipoMemoria = "dinamica"; c.memoriaTotal = 100; c.memoriaSO = 20;
  const rr = simular(c, [new api.Proceso("A", 2, 6, 10)]);
  igual("2 ticks ociosos de 8 -> 75%", rr.usoCpu(), 75);
  igual("acumulado en t=1 (ociosa) 0%", rr.historia[1].cpuUsoAcum, 0);
  igual("acumulado en t=3 (1 de 4 ticks... 2 ocupados de 4) 50%", rr.historia[3].cpuUsoAcum, 50);
}

console.log("Errores de datos");
{
  const c = new api.Configuracion(); c.particiones = [4, 10];
  let msg = "";
  try { simular(c, [new api.Proceso("A", 0, 1, 2)]); } catch (e) { msg = e.message; }
  igual("particiones que no suman", msg, "Las particiones suman 14K, pero deben sumar 30K (memoria total 40K - SO 10K).");
  c.particiones = [4, 10, 16];
  igual("proceso demasiado grande se rechaza", simular(c, [new api.Proceso("G", 0, 1, 99)]).procesos[0].estado, "Rechazado");
}

console.log("Vista inicial (después de Cargar, antes de Simular)");
{
  const f = vistaInicial(cargarEjemplo(0).config).historia[0];
  igual("fijas: solo el SO ocupado (K)", K(f), [10, 30, 0, 0]);
  const g = vistaInicial(cargarEjemplo(3).config).historia[0];
  igual("dinámicas: SO 10K y 80K libres", K(g), [10, 80, 0, 0]);
}

console.log("Comparación de ajustes");
{
  const resumen = i => { const e = cargarEjemplo(i); return compararAjustes(e.config, e.procesos).filas; };
  let f = resumen(0);
  igual("taller de fijas: F.I. máxima primer/mejor/peor", f.map(x => x.m.fiMax), [8, 8, 14]);
  igual("taller de fijas: tiempo con F.E. (ticks) primer/mejor/peor", f.map(x => x.m.feTicks), [0, 0, 21]);
  f = resumen(2);
  igual("ejemplo F.I.: F.I. máxima", f.map(x => x.m.fiMax), [13, 13, 25]);
  igual("ejemplo F.I.: F.I. media (K)", f.map(x => Math.round(x.m.fiMedia * 100) / 100), [8.32, 8.32, 10.37]);
  f = resumen(1);
  const dirP1 = x => x.ubicaciones.find(u => u[0] === "P1")[1].match(/\d+K/)[0];
  igual("dinámicas 170K: dirección de P1 con cada ajuste", f.map(dirP1), ["40K", "86K", "147K"]);
}

// --- Paginación (sesión 6) ---
{
  console.log("Paginación: cálculos de las actividades");
  const redondea = (x, d = 4) => Math.round(x * 10 ** d) / 10 ** d;
  igual("Actividad 1: 18K con páginas de 4K", (d => [d.paginas, d.ultimaUsa, d.fi, d.asignada])(datosPaginas(18, 4)), [5, 2, 2, 20]);
  igual("Actividad 2: 10K con páginas de 1K", (d => [d.paginas, d.fi, d.bytes])(datosPaginas(10, 1)), [10, 0, 10240]);
  igual("Actividad 3: F.I. de P1..P4 (7,10,17,25 con 4K)", [7, 10, 17, 25].map(m => datosPaginas(m, 4).fi), [1, 2, 3, 3]);
  igual("Actividad 3: páginas de P1..P4", [7, 10, 17, 25].map(m => datosPaginas(m, 4).paginas), [2, 3, 5, 7]);
  const tabla = [10, 3, 12, 5, 7, 1].map(m => ({ marco: m, valida: true }));
  igual("Actividad 4: 500, 2500, 4500, 7500, 10500", [500, 2500, 4500, 7500, 10500].map(d => traducirDireccion(d, 2048, tabla).fisica),
        [20980, 6596, 24980, 11596, 2308]);
  igual("Actividad 4: dirección fuera del espacio lógico", traducirDireccion(13000, 2048, tabla).estado, "error");
  igual("Actividad 4: bits (6 páginas, 2K de página)", [bitsPara(6), bitsPara(2048), bitsPara(6 * 2048)], [3, 11, 14]);
  igual("Slide: página 3 en marco 6, desplazamiento 200 (1024 B)", traducirDireccion(3 * 1024 + 200, 1024, [0, 0, 0, 6].map(m => ({ marco: m, valida: true }))).fisica, 6344);
  igual("Slide: página 2 en marco 7, desplazamiento 100", traducirDireccion(2 * 1024 + 100, 1024, [0, 0, 7].map(m => ({ marco: m, valida: true }))).fisica, 7268);
  const demanda = [[3, 1], [4, 1], [3, 0], [4, 0], [1, 0], [3, 0], [4, 0], [8, 1], [1, 0], [3, 0]].map(([marco, v]) => ({ marco, valida: !!v }));
  igual("Taller 2: 1000, 3500, 8000, 19500", [1000, 3500, 8000, 19500].map(d => { const t = traducirDireccion(d, 2048, demanda); return t.estado === "ok" ? t.fisica : t.estado; }),
        [7144, 9644, "fallo", "fallo"]);
  igual("Taller 3: aciertos mínimos de TLB", aciertoMinimo({ mem: 80, tlb: 10, niveles: 1 }, 100), 0.875);
  igual("Taller 3: tasa máxima de fallos (hit 90%, disco 10 ms, 200 ns)", redondea(fallosMaximos({ mem: 80, tlb: 10, hit: 0.9, niveles: 1, fallo: 10e6 }, 200) * 1e5, 3), 1.02);
  const t4 = { mem: 80, tlb: 10, hit: 0.95, niveles: 2, p: 1e-6, fallo: 20e6 };
  igual("Taller 4: (a) sin fallos y (b) con 1 fallo por millón (≈118 ns)", [redondea(tiempoEfectivo(t4).normal, 2), redondea(tiempoEfectivo(t4).conFallos, 2)], [98, 118]);
  igual("Taller 4: (c) tasa de fallos máxima < 100 ns", redondea(fallosMaximos(t4, 100) * 1e7, 2), 1);

  console.log("Paginación: dentro de la simulación (ejemplo 7)");
  r = correr(6);
  const ind = i => K(r.historia[i]);
  igual("t=0: ocupado, libre, F.I., F.E.", ind(0), [50, 8, 6, 0]);
  igual("nunca hay fragmentación externa", r.historia.every(f => f.ind.fe === 0), true);
  igual("en todo instante ocupado + libre + F.I. = 64", r.historia.every(f => f.ind.ocupado + f.ind.libre + f.ind.fi === 64), true);
  igual("P4 espera a que terminen P1 y P2 y entra en el t=5", r.procesos.find(p => p.nombre === "P4").admision, 5);
  igual("P4 usa marcos no contiguos", ubic(r, "P4"), "7 marcos: 4, 5, 6, 7, 8, 14, 15");
  igual("F.I. total con los 4 procesos = 9K", [7, 10, 17, 25].reduce((a, m) => a + datosPaginas(m, 4).fi, 0), 9);
  igual("proceso más grande que la memoria libre: rechazado", (() => {
    const { config, procesos } = cargarEjemplo(6); procesos[3].memoria = 60;
    return simular(config, procesos).procesos.find(p => p.nombre === "P4").estado;
  })(), "Rechazado");
  igual("memoria no múltiplo de la página: error", (() => {
    const { config, procesos } = cargarEjemplo(6); config.tamPagina = 5;
    try { simular(config, procesos); return "sin error"; } catch (e) { return e.message.includes("múltiplos"); }
  })(), true);
}

// --- Importar archivos (CSV y Excel) ---
const firma = l => l.map(p => [p.nombre, p.llegada, p.duracion, p.memoria, p.prioridad, p.base].join("|")).join(";");
(async () => {
  console.log("Importar CSV y Excel");
  const esperado = firma(cargarEjemplo(0).procesos);
  const carpeta = path.join(__dirname, "..", "datos_ejemplo");
  igual("CSV con coma", firma(procesosDeTabla(leerTablaCSV(fs.readFileSync(path.join(carpeta, "procesos_taller.csv"), "utf8")))), esperado);
  igual("CSV con ; y coma decimal, columnas desordenadas",
        firma(procesosDeTabla(leerTablaCSV("Memoria (K);Proceso;Duración;Llegada\r\n4;P1;0,3;0\r\n2;P2;0,1;0\r\n7;P3;0,5;0\r\n15;P4;0,4;0\r\n8;P5;0,8;0\r\n12;P6;0,2;0")))
        , esperado);
  igual("sin encabezado, tabulador y nombres numéricos",
        firma(procesosDeTabla(leerTablaCSV("1\t0\t0.3\t4K\n2\t0\t0.1\t2K\n3\t0\t0.5\t7K\n4\t0\t0.4\t15K\n5\t0\t0.8\t8K\n6\t0\t0.2\t12K"))),
        esperado);
  const xlsx = fs.readFileSync(path.join(carpeta, "procesos_taller.xlsx"));
  const filas = await leerTablaXLSX(xlsx.buffer.slice(xlsx.byteOffset, xlsx.byteOffset + xlsx.byteLength));
  igual("Excel .xlsx", firma(procesosDeTabla(filas)), esperado);
  let msg = "";
  try { procesosDeTabla(leerTablaCSV("Proceso,Llegada,Duración,Memoria\nP1,x,2,3")); } catch (e) { msg = e.message; }
  igual("error: llegada no numérica", msg, "Fila 2 (P1): revisa Llegada.");

  console.log(`\n${ok} bien, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
