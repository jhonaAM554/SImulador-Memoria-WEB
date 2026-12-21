/*
 * motor.js — MOTOR DE SIMULACIÓN
 * ==============================
 * Un solo reloj (tick = 1 unidad de tiempo) maneja CPU y memoria a la vez.
 * En cada instante t pasan SIEMPRE estas 6 cosas, en este orden:
 *
 *   1. Se LIBERA la memoria de los procesos que terminaron en el tick anterior.
 *   2. LLEGAN los procesos cuya llegada es t (si uno nunca cabría, se RECHAZA).
 *   3. ADMISIÓN: los que esperan memoria entran si encuentran dónde.
 *   4. El PLANIFICADOR elige qué proceso (de los que ya están en memoria) usa la CPU.
 *   5. Se toma la FOTO del instante (memoria, CPU, colas, indicadores, explicación).
 *   6. El proceso elegido ejecuta 1 tick. Si termina, su fin es t+1 y su memoria
 *      se libera al inicio de t+1 (paso 1 del siguiente instante).
 *
 * La simulación termina cuando todos los procesos están TERMINADO o RECHAZADO.
 */
const MAX_TICKS = 5000;   // tope de seguridad para no quedar en un bucle eterno

class ErrorSimulacion extends Error {}

/** Todo lo que produce una simulación. */
class Resultado {
  constructor(config, procesos, historia, escala) {
    this.config = config;
    this.procesos = procesos;    // copias con admision/inicio/fin ya calculados
    this.historia = historia;    // lista de Instantanea (una por tick)
    this.escala = escala;        // ticks por unidad de tiempo del usuario
  }
  fmt(ticks) { return formatear(ticks, this.escala); }
  get totalTicks() { return this.historia.length; }
  get terminados() { return this.procesos.filter(p => p.estado === TERMINADO); }
  retornoMedio() {
    const t = this.terminados;
    return t.length ? t.reduce((s, p) => s + p.retorno, 0) / t.length : null;
  }
  esperaMedia() {
    const t = this.terminados;
    return t.length ? t.reduce((s, p) => s + p.espera, 0) / t.length : null;
  }
  respuestaMedia() {
    const t = this.terminados;
    return t.length ? t.reduce((s, p) => s + p.respuesta, 0) / t.length : null;
  }
  fmtPromedio(ticks) { return ticks === null ? "-" : formatearPromedio(ticks, this.escala); }

  /** % DE USO DE LA CPU = ticks con algún proceso en CPU / ticks totales x 100. */
  usoCpu() {
    if (this.totalTicks === 0) return 0;
    return 100 * this.historia.filter(f => f.cpu !== null).length / this.totalTicks;
  }
}

function simular(config, procesos) {
  const errores = [...validarConfig(config), ...validarProcesos(procesos, config)];
  if (errores.length) throw new ErrorSimulacion(errores.join("\n"));

  // --- escala de tiempo (para aceptar decimales) ---
  const valores = [...procesos.map(p => p.llegada), ...procesos.map(p => p.duracion)];
  if (config.algoritmo === "RR") valores.push(config.quantum);
  const escala = calcularEscala(valores);
  const fmt = ticks => formatear(ticks, escala);

  const procs = procesos.map(p => p.copia());
  procs.forEach((p, i) => p.preparar(escala, i));
  const quantumT = Math.max(1, Math.round(config.quantum * escala));
  const maxLlegada = Math.max(...procs.map(p => p.llegadaT));
  if (procs.reduce((s, p) => s + p.duracionT, 0) + maxLlegada > MAX_TICKS) {
    throw new ErrorSimulacion("La simulación sería demasiado larga: usa menos decimales o tiempos más cortos.");
  }

  const gestor = crearGestor(config);
  const planificador = crearPlanificador(config, quantumT, fmt);
  const historia = [];
  let porLiberar = [];   // procesos que terminaron y devuelven su memoria en el próximo tick
  let actual = null;     // quién usó la CPU en el tick anterior
  let ticksConCpu = 0;   // cuántos ticks la CPU estuvo ocupada (para el % de uso)
  let t = 0;

  while (procs.some(p => p.estado !== TERMINADO && p.estado !== RECHAZADO)) {
    if (t >= MAX_TICKS) throw new ErrorSimulacion("La simulación no termina (revisa los datos).");
    const eventos = [];

    // 1. liberar la memoria de los que terminaron
    for (const p of porLiberar) {
      const [inicio, tam] = gestor.liberar(p);
      if (config.tipoMemoria === "paginada") { eventos.push(gestor.notaLiberacion); continue; }
      const hueco = gestor.bloqueEn(inicio);
      let nota = "";
      if (config.tipoMemoria === "dinamica" && hueco.tam > tam) {
        nota = ` El hueco se junta con sus vecinos y queda de ${hueco.tam}K.`;
      }
      eventos.push(`Termina ${p.nombre}: libera ${tam}K (dir. ${inicio}K).${nota}`);
    }
    porLiberar = [];

    // 2. llegadas
    for (const p of procs) {
      if (p.llegadaT === t) eventos.push(gestor.llega(p));
    }

    // 3. admisión a memoria
    for (const [p, texto] of gestor.admitir()) {
      p.estado = LISTO;
      p.admision = t;
      planificador.alAdmitir(p);
      eventos.push(texto);
    }

    // 4. la CPU elige
    const enMemoria = procs.filter(p => p.estado === LISTO || p.estado === EJECUTANDO);
    let elegido = null;
    let motivo = "No hay procesos en memoria: la CPU está ociosa.";
    if (enMemoria.length) [elegido, motivo] = planificador.elegir(actual, enMemoria);
    if (actual !== null && elegido !== actual) {
      actual.estado = LISTO;
      eventos.push(`${actual.nombre} sale de la CPU (sigue en memoria, listo).`);
    }
    if (elegido !== null) {
      elegido.estado = EJECUTANDO;
      if (elegido.inicio === null) elegido.inicio = t;
      ticksConCpu += 1;
    }
    eventos.push("CPU: " + motivo);

    // 5. foto del instante
    historia.push(tomarFoto(t, gestor, procs, elegido, eventos, 100 * ticksConCpu / (t + 1)));

    // 6. ejecutar 1 tick
    actual = elegido;
    if (elegido !== null) {
      elegido.restante -= 1;
      planificador.despuesDeEjecutar(elegido);
      if (elegido.restante === 0) {
        elegido.estado = TERMINADO;
        elegido.fin = t + 1;
        porLiberar.push(elegido);
        actual = null;
        eventos.push(`Al final de este instante ${elegido.nombre} termina (fin = ${fmt(t + 1)}).`);
      }
    }
    t += 1;
  }
  return new Resultado(config, procs, historia, escala);
}

/** Estado inicial de la memoria, SIN procesos: solo el sistema operativo y las particiones
 *  vacías. Es lo que se ve en «Simulación» después de cargar un ejemplo y antes de pulsar
 *  «Simular». No ejecuta nada: solo toma una foto del instante 0. */
function vistaInicial(config) {
  const errores = validarConfig(config);
  if (errores.length) throw new ErrorSimulacion(errores.join("\n"));
  const gestor = crearGestor(config);
  const foto = tomarFoto(0, gestor, [], null, ["Memoria vacía: solo está el sistema operativo. Pulsa «Simular»."], 0);
  return new Resultado(config, [], [foto], 1);
}

function tomarFoto(t, gestor, procs, elegido, eventos, usoAcum) {
  const foto = new Instantanea(t);
  const ind = calcularIndicadores(gestor);
  const hayFE = ind.fe > 0;
  for (const b of gestor.bloques) {
    foto.bloques.push({
      inicio: b.inicio, tam: b.tam, fin: b.fin,
      proceso: b.proceso ? b.proceso.nombre : null,
      usado: b.usado,
      pagina: b.pagina ?? null,          // solo paginación: número de página que guarda el marco
      fe: hayFE && b.libre,
    });
  }
  foto.ind = ind;
  foto.eventos = eventos;
  foto.cpuUsoAcum = usoAcum;
  if (hayFE) {
    const mayor = Math.max(0, ...gestor.libres().map(b => b.tam));
    for (const p of procesosConFE(gestor)) {
      eventos.push(`F. EXTERNA: ${p.nombre} necesita ${p.memoria}K y hay ${ind.libre}K libres, ` +
                   `pero el bloque libre más grande es de ${mayor}K.`);
    }
  }
  if (elegido !== null) {
    foto.cpu = elegido.nombre;
    foto.cpuRestante = elegido.restante;
  }
  for (const p of procs) foto.estados[p.nombre] = p.estado;
  foto.listos = procs.filter(p => p.estado === LISTO).map(p => p.nombre);
  foto.esperando = procs.filter(p => p.estado === ESPERANDO).map(p => p.nombre);
  foto.terminados = procs.filter(p => (p.estado === TERMINADO || p.estado === RECHAZADO) &&
                                      (p.fin === null || p.fin <= t)).map(p => p.nombre);
  return foto;
}
