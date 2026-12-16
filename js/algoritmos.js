/*
 * algoritmos.js — los 5 planificadores de CPU.
 *
 * Cada algoritmo es una clase pequeña con UNA decisión importante:
 *
 *     elegir(actual, enMemoria)  ->  [proceso, motivo]
 *
 *   actual     : el proceso que usó la CPU en el tick anterior (null si terminó
 *                o si la CPU estaba ociosa)
 *   enMemoria  : todos los procesos que YA tienen memoria (incluye a `actual`)
 *   motivo     : frase que explica la decisión (se muestra en pantalla)
 *
 * La CPU solo puede elegir entre procesos que ya están en memoria.
 */

/** Devuelve el elemento con la clave MENOR. La clave es un arreglo y se compara en orden. */
function minPor(lista, clave) {
  let mejor = null, mejorClave = null;
  for (const x of lista) {
    const k = clave(x);
    if (mejor === null || comparar(k, mejorClave) < 0) { mejor = x; mejorClave = k; }
  }
  return mejor;
}
function comparar(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

class Planificador {
  constructor(fmt) { this.fmt = fmt; }   // fmt: convierte ticks a texto
  alAdmitir(proc) {}                     // un proceso recibe memoria
  despuesDeEjecutar(proc) {}             // `proc` usó la CPU un tick
}

/** FCFS: se atiende en el orden en que reciben memoria. No expulsa. */
class FCFS extends Planificador {
  elegir(actual, enMemoria) {
    if (actual !== null) return [actual, `FCFS no expulsa: ${actual.nombre} sigue hasta terminar.`];
    const p = minPor(enMemoria, x => [x.admision, x.orden]);
    return [p, `FCFS: ${p.nombre} es el primero de la cola de listos.`];
  }
}

/** SJF: se elige la ráfaga MÁS CORTA cuando la CPU queda libre. No expulsa. */
class SJF extends Planificador {
  elegir(actual, enMemoria) {
    if (actual !== null) return [actual, `SJF no expulsa: ${actual.nombre} sigue hasta terminar.`];
    const p = minPor(enMemoria, x => [x.duracionT, x.admision, x.orden]);
    return [p, `SJF: ${p.nombre} tiene la ráfaga más corta (${this.fmt(p.duracionT)}) entre los listos.`];
  }
}

/** SRTF: SJF expulsivo. En cada tick gana al que le falta MENOS tiempo. */
class SRTF extends Planificador {
  elegir(actual, enMemoria) {
    const p = minPor(enMemoria, x => [x.restante, x === actual ? 0 : 1, x.admision, x.orden]);
    if (p === actual) return [p, `SRTF: ${p.nombre} sigue, es al que menos le falta (${this.fmt(p.restante)}).`];
    return [p, `SRTF: ${p.nombre} es al que menos le falta (${this.fmt(p.restante)}).`];
  }
}

/**
 * Round Robin: cada proceso usa la CPU como máximo un QUANTUM seguido.
 * Si no terminó vuelve al final de la cola. Si en ese mismo instante entra un
 * proceso nuevo a la cola, queda ANTES del que acaba de ser expulsado.
 */
class RoundRobin extends Planificador {
  constructor(fmt, quantum) {
    super(fmt);
    this.quantum = quantum;   // en ticks
    this.cola = [];           // procesos en memoria esperando turno
    this.quedan = 0;          // ticks de quantum que le quedan al proceso actual
  }
  alAdmitir(proc) { this.cola.push(proc); }
  elegir(actual, enMemoria) {
    if (actual !== null && this.quedan > 0) {
      return [actual, `RR: a ${actual.nombre} le quedan ${this.fmt(this.quedan)} de quantum.`];
    }
    let expulsado = "";
    if (actual !== null) {   // se le acabó el quantum
      this.cola.push(actual);
      expulsado = `Se acabó el quantum de ${actual.nombre}, va al final de la cola. `;
    }
    const p = this.cola.shift();
    this.quedan = this.quantum;
    return [p, `${expulsado}RR: ${p.nombre} es el primero de la cola (quantum ${this.fmt(this.quantum)}).`];
  }
  despuesDeEjecutar(proc) { this.quedan -= 1; }
}

/** Prioridades: número MENOR = MAYOR prioridad. Con o sin desalojo. */
class Prioridad extends Planificador {
  constructor(fmt, expulsiva) { super(fmt); this.expulsiva = expulsiva; }
  elegir(actual, enMemoria) {
    if (actual !== null && !this.expulsiva) {
      return [actual, `Prioridades sin desalojo: ${actual.nombre} sigue hasta terminar.`];
    }
    const p = minPor(enMemoria, x => [x.prioridad, x === actual ? 0 : 1, x.admision, x.orden]);
    return [p, `Prioridades: ${p.nombre} tiene la mejor prioridad (${p.prioridad}) entre los listos.`];
  }
}

/** Devuelve el planificador que corresponde a la configuración. */
function crearPlanificador(config, quantumT, fmt) {
  if (config.algoritmo === "FCFS") return new FCFS(fmt);
  if (config.algoritmo === "SJF") return new SJF(fmt);
  if (config.algoritmo === "SRTF") return new SRTF(fmt);
  if (config.algoritmo === "RR") return new RoundRobin(fmt, quantumT);
  return new Prioridad(fmt, config.expulsiva);
}
