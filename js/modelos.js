/*
 * modelos.js — los "datos" del simulador: Proceso, Bloque, Configuracion,
 * Indicadores, Instantanea y las validaciones.
 */

// ---------- Estados de un proceso ----------
const NUEVO = "Nuevo";                    // todavía no llega
const ESPERANDO = "Esperando memoria";    // ya llegó, pero aún no le dan memoria
const LISTO = "Listo";                    // ya está en memoria, espera su turno de CPU
const EJECUTANDO = "Ejecutando";          // está usando la CPU
const TERMINADO = "Terminado";
const RECHAZADO = "Rechazado";            // su tamaño nunca cabe en esta memoria

// ---------- Textos de los menús ----------
const ALGORITMOS = {
  FCFS: "FCFS (primero en llegar)",
  SJF: "SJF (el más corto primero)",
  SRTF: "SRTF (SJF expulsivo)",
  RR: "Round Robin (quantum)",
  PRIORIDAD: "Prioridades",
};
const AJUSTES = {
  primer: "Primer ajuste (First Fit)",
  mejor: "Mejor ajuste (Best Fit)",
  peor: "Peor ajuste (Worst Fit)",
};
const TIPOS_MEMORIA = { fija: "Particiones fijas", dinamica: "Particiones dinámicas", paginada: "Paginación" };

/**
 * Proceso: lo que el usuario escribe (llegada, duración, memoria...) y lo que
 * la simulación va anotando (admisión, inicio, fin...).
 * Cada tiempo tiene dos versiones: llegada (como la escribió, 0.3) y
 * llegadaT (en ticks enteros, 3).
 */
class Proceso {
  constructor(nombre, llegada, duracion, memoria, prioridad = 0, base = null) {
    this.nombre = nombre;
    this.llegada = llegada;      // instante de llegada
    this.duracion = duracion;    // ráfaga de CPU = "tiempo de estancia" en memoria
    this.memoria = memoria;      // tamaño que pide, en K
    this.prioridad = prioridad;  // menor número = mayor prioridad
    this.base = base;            // dirección fija opcional (solo particiones dinámicas)
    this.preparar(1);
  }

  /** Convierte a ticks y borra cualquier rastro de una simulación anterior. */
  preparar(escala, orden = 0) {
    this.orden = orden;                              // posición en la lista (desempates)
    this.llegadaT = Math.round(this.llegada * escala);
    this.duracionT = Math.round(this.duracion * escala);
    this.restante = this.duracionT;                  // lo que le falta de CPU
    this.estado = NUEVO;
    this.admision = null;    // tick en que le dieron memoria
    this.inicio = null;      // tick en que usó la CPU por primera vez
    this.fin = null;         // tick en que terminó
    this.ubicacion = "";     // texto: "partición de 16K (dir. 14K)"
  }

  copia() {
    return new Proceso(this.nombre, this.llegada, this.duracion, this.memoria, this.prioridad, this.base);
  }

  /** Tiempo de retorno = fin - llegada (en ticks). */
  get retorno() { return this.fin === null ? null : this.fin - this.llegadaT; }
  /** Tiempo de respuesta = primera vez en la CPU - llegada. */
  get respuesta() { return this.inicio === null ? null : this.inicio - this.llegadaT; }
  /** Tiempo de espera = retorno - duración (lo que pasó sin usar la CPU). */
  get espera() { return this.fin === null ? null : this.retorno - this.duracionT; }
}

/** Un trozo de memoria: libre (proceso = null) u ocupado por un proceso. */
class Bloque {
  constructor(inicio, tam, proceso = null) {
    this.inicio = inicio;
    this.tam = tam;
    this.proceso = proceso;
  }
  get fin() { return this.inicio + this.tam; }
  get libre() { return this.proceso === null; }
  get usado() { return this.proceso ? this.proceso.memoria : 0; }
  get fragInterna() { return this.proceso ? this.tam - this.proceso.memoria : 0; }
}

/**
 * Un MARCO de la memoria paginada: un bloque de tamaño fijo (el tamaño de página)
 * que guarda UNA página de un proceso. Es un Bloque, pero además recuerda qué número
 * de página guarda y cuántos K de esa página se usan de verdad (en la última página
 * de un proceso sobra espacio: eso es la fragmentación interna).
 */
class Marco extends Bloque {
  constructor(inicio, tam) {
    super(inicio, tam, null);
    this.pagina = null;      // número de página del proceso que guarda
    this.ocupadoK = 0;       // K usados dentro del marco
  }
  get usado() { return this.proceso ? this.ocupadoK : 0; }
  get fragInterna() { return this.proceso ? this.tam - this.ocupadoK : 0; }
}

class Configuracion {
  constructor() {
    // --- planificación de CPU ---
    this.algoritmo = "FCFS";
    this.quantum = 2;            // solo Round Robin
    this.expulsiva = false;      // solo Prioridades
    // --- memoria ---
    this.tipoMemoria = "fija";   // "fija" o "dinamica"
    this.ajuste = "peor";        // "primer", "mejor" o "peor"
    this.memoriaTotal = 40;      // K (incluye al sistema operativo)
    this.memoriaSO = 10;         // K reservados al sistema operativo
    this.particiones = [4, 10, 16];   // solo fijas: tamaños de arriba hacia abajo
    this.colaPorParticion = true;     // solo fijas: una cola por partición
    this.compactar = false;           // solo dinámicas: compactar si hace falta
    this.tamPagina = 4;               // solo paginación: tamaño de página y de marco, en K
  }
}

/** Devuelve una lista de mensajes de error (vacía si todo está bien). */
function validarConfig(cfg) {
  const errores = [];
  if (cfg.memoriaTotal <= 0) errores.push("La memoria total debe ser mayor que 0.");
  if (cfg.memoriaSO < 0) errores.push("La memoria del sistema operativo no puede ser negativa.");
  if (cfg.memoriaSO >= cfg.memoriaTotal) errores.push("La memoria del SO debe ser menor que la memoria total.");
  if (cfg.algoritmo === "RR" && cfg.quantum <= 0) errores.push("El quantum debe ser mayor que 0.");
  if (cfg.tipoMemoria === "fija" && errores.length === 0) {
    if (cfg.particiones.length === 0 || cfg.particiones.some(p => p <= 0)) {
      errores.push("Escribe los tamaños de las particiones (mayores que 0), por ejemplo: 4, 10, 16");
    } else {
      const suma = cfg.particiones.reduce((a, b) => a + b, 0);
      const libre = cfg.memoriaTotal - cfg.memoriaSO;
      if (suma !== libre) {
        errores.push(`Las particiones suman ${suma}K, pero deben sumar ${libre}K ` +
                     `(memoria total ${cfg.memoriaTotal}K - SO ${cfg.memoriaSO}K).`);
      }
    }
  }
  if (cfg.tipoMemoria === "paginada" && errores.length === 0) {
    if (!Number.isInteger(cfg.tamPagina) || cfg.tamPagina <= 0) {
      errores.push("El tamaño de página debe ser un número entero mayor que 0.");
    } else if (cfg.memoriaTotal % cfg.tamPagina !== 0 || cfg.memoriaSO % cfg.tamPagina !== 0) {
      errores.push(`La memoria total (${cfg.memoriaTotal}K) y la del SO (${cfg.memoriaSO}K) deben ser ` +
                   `múltiplos del tamaño de página (${cfg.tamPagina}K).`);
    }
  }
  return errores;
}

/** Revisa la lista de procesos. Devuelve una lista de errores. */
function validarProcesos(procesos, cfg) {
  if (procesos.length === 0) return ["Agrega al menos un proceso."];
  const errores = [];
  const nombres = procesos.map(p => p.nombre);
  if (new Set(nombres).size !== nombres.length) errores.push("Hay nombres de proceso repetidos.");
  const ocupados = [];   // [inicio, fin, nombre] de los procesos con dirección fija
  for (const p of procesos) {
    if (!p.nombre) errores.push("Todos los procesos necesitan un nombre.");
    if (p.llegada < 0) errores.push(`${p.nombre}: la llegada no puede ser negativa.`);
    if (p.duracion <= 0) errores.push(`${p.nombre}: la duración debe ser mayor que 0.`);
    if (p.memoria <= 0) errores.push(`${p.nombre}: la memoria debe ser mayor que 0.`);
    if (p.base !== null && cfg.tipoMemoria === "dinamica") {
      if (p.base < cfg.memoriaSO || p.base + p.memoria > cfg.memoriaTotal) {
        errores.push(`${p.nombre}: la dirección fija ${p.base}K no cabe dentro de la memoria.`);
      }
      for (const [a, b, otro] of ocupados) {
        if (p.base < b && a < p.base + p.memoria) {
          errores.push(`${p.nombre} y ${otro} se pisan en la memoria (direcciones fijas).`);
        }
      }
      ocupados.push([p.base, p.base + p.memoria, p.nombre]);
    }
  }
  return errores;
}

/**
 * Los indicadores del taller (en K). Siempre se cumple:
 *     ocupado + libre + fi = total      (los % suman 100)
 */
class Indicadores {
  constructor(total, so, usado, libre, fi, fe) {
    this.total = total;
    this.so = so;                // K del sistema operativo
    this.usado = usado;          // K que piden los procesos en memoria
    this.ocupado = so + usado;   // OCUPADO = SO + procesos
    this.libre = libre;          // LIBRE = bloques sin proceso
    this.fi = fi;                // fragmentación interna
    this.fe = fe;                // fragmentación externa (parte de la memoria libre)
  }
  pct(valor) { return this.total ? 100 * valor / this.total : 0; }
}

/** La "fotografía" de la simulación en un instante t (una por tick). */
class Instantanea {
  constructor(t) {
    this.t = t;
    this.bloques = [];       // lista de {inicio, tam, proceso, usado, fe}
    this.cpu = null;         // nombre del proceso que usa la CPU (null = ociosa)
    this.cpuRestante = 0;    // ticks que le faltan antes de ejecutar este tick
    this.cpuUsoAcum = 0;     // % de uso de CPU desde t=0 hasta este instante (inclusive)
    this.listos = [];
    this.esperando = [];
    this.terminados = [];
    this.estados = {};
    this.eventos = [];       // frases que explican qué pasó
    this.ind = null;         // Indicadores
  }
}
