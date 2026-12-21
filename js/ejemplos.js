/*
 * ejemplos.js — ejemplos listos para cargar (salen de los talleres de clase).
 * Cada ejemplo: nombre, descripción, función que ajusta la configuración y la
 * lista de procesos: [nombre, llegada, duración, memoria K, prioridad, dirección fija o null]
 */
const EJEMPLOS = [
  {
    nombre: "1. Taller: particiones fijas (peor ajuste)",
    descripcion: "Taller de clase: SO de 10K y particiones fijas de 4K, 10K y 16K, una cola por partición, " +
      "FCFS y peor ajuste. Con peor ajuste todos caen en la partición de 16K y se atienden en fila. " +
      "Resultado esperado a los 2.1 s: Ocupado 22K (55%), Libre 14K (35%), F.I. 4K (10%), F.E. 0K.",
    ajustar(c) {
      c.algoritmo = "FCFS"; c.tipoMemoria = "fija"; c.ajuste = "peor";
      c.memoriaTotal = 40; c.memoriaSO = 10; c.particiones = [4, 10, 16]; c.colaPorParticion = true;
    },
    procesos: [["P1", 0, 0.3, 4, 0, null], ["P2", 0, 0.1, 2, 0, null], ["P3", 0, 0.5, 7, 0, null],
               ["P4", 0, 0.4, 15, 0, null], ["P5", 0, 0.8, 8, 0, null], ["P6", 0, 0.2, 12, 0, null]],
  },
  {
    nombre: "2. Taller: particiones dinámicas (170K)",
    descripcion: "Taller de las diapositivas: 170K, con 4 bloques ya cargados (A-D, dirección fija). Llega P1 de 13K " +
      "y luego P2 de 5K. Cambia el ajuste y vuelve a simular: con Primer ajuste caen en 40K y 86K, " +
      "con Mejor ajuste en 86K y 112K, con Peor ajuste en 147K y 40K.",
    ajustar(c) {
      c.algoritmo = "FCFS"; c.tipoMemoria = "dinamica"; c.ajuste = "primer";
      c.memoriaTotal = 170; c.memoriaSO = 0; c.compactar = false;
    },
    procesos: [["A", 0, 6, 40, 0, 0], ["B", 0, 6, 30, 0, 56], ["C", 0, 6, 12, 0, 100], ["D", 0, 6, 30, 0, 117],
               ["P1", 1, 3, 13, 0, null], ["P2", 2, 2, 5, 0, null]],
  },
  {
    nombre: "3. Fragmentación interna (particiones fijas)",
    descripcion: "Particiones fijas de 20K, 25K y 35K con una sola cola y mejor ajuste. Cada proceso desperdicia " +
      "lo que sobra dentro de su partición (F.I.).",
    ajustar(c) {
      c.algoritmo = "FCFS"; c.tipoMemoria = "fija"; c.ajuste = "mejor";
      c.memoriaTotal = 100; c.memoriaSO = 20; c.particiones = [20, 25, 35]; c.colaPorParticion = false;
    },
    procesos: [["P1", 0, 4, 18, 0, null], ["P2", 0, 3, 22, 0, null], ["P3", 0, 5, 30, 0, null],
               ["P4", 1, 3, 15, 0, null], ["P5", 2, 4, 33, 0, null]],
  },
  {
    nombre: "4. Fragmentación externa (particiones dinámicas)",
    descripcion: "80K para procesos. P1, P2 y P3 llenan la memoria; al terminar P1 y P3 quedan 50K libres pero " +
      "partidos en dos huecos, y P4 (40K) no cabe. Prueba activar «Compactar» y vuelve a simular.",
    ajustar(c) {
      c.algoritmo = "SJF"; c.tipoMemoria = "dinamica"; c.ajuste = "primer";
      c.memoriaTotal = 90; c.memoriaSO = 10; c.compactar = false;
    },
    procesos: [["P1", 0, 2, 20, 0, null], ["P2", 0, 10, 30, 0, null], ["P3", 0, 3, 30, 0, null],
               ["P4", 1, 3, 40, 0, null]],
  },
  {
    nombre: "5. Taller de planificación: ejercicio 1",
    descripcion: "P0, P1, P2 y P3 del ejercicio 1 del taller. Cambia el algoritmo (FCFS, SJF, SRTF, RR con quantum 2) " +
      "y compara el tiempo de espera medio en Resultados. La memoria es amplia para que solo se note la CPU.",
    ajustar(c) {
      c.algoritmo = "FCFS"; c.quantum = 2; c.tipoMemoria = "dinamica"; c.ajuste = "primer";
      c.memoriaTotal = 100; c.memoriaSO = 20; c.compactar = false;
    },
    procesos: [["P0", 0, 6, 20, 0, null], ["P1", 1, 3, 10, 0, null], ["P2", 3, 2, 15, 0, null],
               ["P3", 5, 4, 25, 0, null]],
  },
  {
    nombre: "6. Taller de planificación: ejercicio 7 (prioridades)",
    descripcion: "P1 a P5 llegan en t=0 con su ráfaga y prioridad (número menor = más prioridad). " +
      "Planificación por prioridades sin desalojo.",
    ajustar(c) {
      c.algoritmo = "PRIORIDAD"; c.expulsiva = false; c.tipoMemoria = "dinamica"; c.ajuste = "primer";
      c.memoriaTotal = 100; c.memoriaSO = 20; c.compactar = false;
    },
    procesos: [["P1", 0, 10, 10, 3, null], ["P2", 0, 1, 10, 1, null], ["P3", 0, 2, 10, 3, null],
               ["P4", 0, 1, 10, 4, null], ["P5", 0, 5, 10, 2, null]],
  },
  {
    nombre: "7. Paginación (Actividad 3 de la sesión)",
    descripcion: "Memoria de 64K con SO de 16K y páginas de 4K: quedan 12 marcos. P1 (7K), P2 (10K), P3 (17K) y P4 (25K) " +
      "necesitan 2, 3, 5 y 7 páginas, y desperdician 1K, 2K, 3K y 3K en su última página (F.I. total 9K). " +
      "P4 no entra al llegar (solo hay 2 marcos libres) y entra cuando terminan P1 y P2, en marcos NO contiguos. " +
      "Con paginación nunca hay fragmentación externa.",
    ajustar(c) {
      c.algoritmo = "FCFS"; c.tipoMemoria = "paginada"; c.tamPagina = 4;
      c.memoriaTotal = 64; c.memoriaSO = 16;
    },
    procesos: [["P1", 0, 3, 7, 0, null], ["P2", 0, 2, 10, 0, null], ["P3", 0, 4, 17, 0, null],
               ["P4", 1, 3, 25, 0, null]],
  },
];

/** Devuelve {config, procesos, descripcion} del ejemplo pedido. */
function cargarEjemplo(indice) {
  const e = EJEMPLOS[indice];
  const config = new Configuracion();
  e.ajustar(config);
  const procesos = e.procesos.map(([n, ll, du, me, pr, ba]) => new Proceso(n, ll, du, me, pr, ba));
  return { config, procesos, descripcion: e.descripcion };
}
