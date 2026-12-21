/*
 * memoria.js — gestión de memoria: ajustes, particiones fijas, particiones
 * dinámicas y el cálculo de la fragmentación.
 */

// =====================================================================
// 1) Los tres ajustes: DÓNDE poner un proceso
//    Reciben la lista de bloques LIBRES donde el proceso SÍ cabe.
//    Si hay empate se usa la dirección más baja.
// =====================================================================
const NOMBRES_AJUSTE = { primer: "Primer ajuste", mejor: "Mejor ajuste", peor: "Peor ajuste" };
const REGLAS_AJUSTE = {
  primer: "se toma el primero (de menor dirección)",
  mejor: "se toma el más pequeño",
  peor: "se toma el más grande",
};

function elegirAjuste(ajuste, candidatos) {
  if (ajuste === "primer") return minPor(candidatos, b => [b.inicio]);
  if (ajuste === "mejor") return minPor(candidatos, b => [b.tam, b.inicio]);
  return minPor(candidatos, b => [-b.tam, b.inicio]);          // peor: el más grande
}

const _describir = b => `${b.tam}K (dir. ${b.inicio}K)`;

/** Frase para la explicación. `plural` es "huecos" o "particiones". */
function explicarAjuste(ajuste, candidatos, elegido, plural) {
  const lista = [...candidatos].sort((a, b) => a.inicio - b.inicio).map(_describir).join(", ");
  return `${NOMBRES_AJUSTE[ajuste]}: ${plural} donde cabe -> ${lista}; ` +
         `${REGLAS_AJUSTE[ajuste]}: ${_describir(elegido)}.`;
}

// =====================================================================
// 2) GestorMemoria: lo que comparten fijas y dinámicas
//    `bloques` está ordenada por dirección y NO incluye al SO (de 0 a `so`).
//    `esperando` = procesos que ya llegaron pero aún no tienen memoria.
// =====================================================================
class GestorMemoria {
  constructor(config) {
    this.total = config.memoriaTotal;
    this.so = config.memoriaSO;
    this.ajuste = config.ajuste;
    this.bloques = [];
    this.esperando = [];
  }
  libres() { return this.bloques.filter(b => b.libre); }
  totalLibre() { return this.libres().reduce((s, b) => s + b.tam, 0); }
  bloqueDe(proc) { return this.bloques.find(b => b.proceso === proc) || null; }
  bloqueEn(direccion) { return this.bloques.find(b => b.inicio <= direccion && direccion < b.fin) || null; }
  /** Devuelve [dirección, tamaño] del bloque que dejó el proceso. */
  liberar(proc) {
    const b = this.bloqueDe(proc);
    b.proceso = null;
    return [b.inicio, b.tam];
  }
}

// =====================================================================
// 3) PARTICIONES FIJAS
//    Los tamaños se definen al inicio y nunca cambian. Cada partición guarda
//    UN proceso; lo que sobra dentro es la FRAGMENTACIÓN INTERNA.
//    Dos formas de organizar la espera:
//      1. una cola por partición (la del taller)  2. una sola cola
// =====================================================================
class ParticionesFijas extends GestorMemoria {
  constructor(config) {
    super(config);
    this.colaPorParticion = config.colaPorParticion;
    this.colaDe = {};            // nombre del proceso -> dirección de su partición
    let direccion = this.so;
    for (const tam of config.particiones) {      // se apilan después del SO
      this.bloques.push(new Bloque(direccion, tam));
      direccion += tam;
    }
  }

  llega(proc) {
    const candidatas = this.bloques.filter(b => b.tam >= proc.memoria);
    if (candidatas.length === 0) {
      proc.estado = RECHAZADO;
      const mayor = Math.max(...this.bloques.map(b => b.tam));
      return `${proc.nombre} pide ${proc.memoria}K y la partición más grande es de ${mayor}K: ` +
             `RECHAZADO (nunca podrá entrar).`;
    }
    proc.estado = ESPERANDO;
    this.esperando.push(proc);
    if (this.colaPorParticion) {
      const elegida = elegirAjuste(this.ajuste, candidatas);
      this.colaDe[proc.nombre] = elegida.inicio;
      return `Llega ${proc.nombre} (${proc.memoria}K). ` +
             explicarAjuste(this.ajuste, candidatas, elegida, "particiones") +
             ` ${proc.nombre} hace cola en esa partición.`;
    }
    return `Llega ${proc.nombre} (${proc.memoria}K) y espera en la cola.`;
  }

  /** Devuelve una lista de [proceso, texto] con los que entran ahora. */
  admitir() {
    const admitidos = [];
    if (this.colaPorParticion) {
      for (const b of this.bloques) {                    // de arriba hacia abajo
        if (!b.libre) continue;
        for (const p of this.esperando) {                // esperando está en orden de llegada
          if (this.colaDe[p.nombre] === b.inicio) {
            admitidos.push([p, this._ocupar(b, p, "Era el primero de la cola de esa partición.")]);
            break;
          }
        }
      }
    } else {
      for (const p of [...this.esperando]) {             // en orden de llegada
        const candidatas = this.libres().filter(b => b.tam >= p.memoria);
        if (candidatas.length > 0) {
          const elegida = elegirAjuste(this.ajuste, candidatas);
          const motivo = explicarAjuste(this.ajuste, candidatas, elegida, "particiones");
          admitidos.push([p, this._ocupar(elegida, p, motivo)]);
        }
      }
    }
    return admitidos;
  }

  _ocupar(bloque, proc, motivo) {
    bloque.proceso = proc;
    this.esperando.splice(this.esperando.indexOf(proc), 1);
    proc.ubicacion = `partición de ${bloque.tam}K (dir. ${bloque.inicio}K)`;
    return `Entra ${proc.nombre} (${proc.memoria}K) a la partición de ${bloque.tam}K ` +
           `(dir. ${bloque.inicio}-${bloque.fin}K). ${motivo} ` +
           `Fragmentación interna: ${bloque.tam}K - ${proc.memoria}K = ${bloque.tam - proc.memoria}K.`;
  }
}

// =====================================================================
// 4) PARTICIONES DINÁMICAS (variables)
//    Al inicio toda la memoria es UN hueco. A cada proceso se le corta
//    exactamente lo que pide (no hay F. interna). Al terminar deja un hueco
//    y los huecos vecinos se JUNTAN. Con el tiempo quedan huecos pequeños y
//    separados: FRAGMENTACIÓN EXTERNA. COMPACTAR (opcional) los junta.
//    Un proceso puede traer una DIRECCIÓN FIJA ("base"): ya estaba cargado ahí.
// =====================================================================
class ParticionesDinamicas extends GestorMemoria {
  constructor(config) {
    super(config);
    this.compactar = config.compactar;
    this.bloques = [new Bloque(this.so, this.total - this.so)];   // un único hueco
  }

  llega(proc) {
    const disponible = this.total - this.so;
    if (proc.memoria > disponible) {
      proc.estado = RECHAZADO;
      return `${proc.nombre} pide ${proc.memoria}K y solo hay ${disponible}K para procesos: ` +
             `RECHAZADO (nunca podrá entrar).`;
    }
    proc.estado = ESPERANDO;
    this.esperando.push(proc);
    return `Llega ${proc.nombre} (${proc.memoria}K) y pide memoria.`;
  }

  /** Intenta meter a memoria a cada proceso que espera (en orden de llegada). */
  admitir() {
    const admitidos = [];
    for (const p of [...this.esperando]) {
      let prefijo = "";
      let encontrado = this._buscarHueco(p);
      // ¿Hay memoria libre suficiente pero partida en huecos? -> compactar
      if (encontrado === null && this.compactar && p.base === null && this.totalLibre() >= p.memoria) {
        prefijo = this._compactarMemoria(p) + " ";
        encontrado = this._buscarHueco(p);
      }
      if (encontrado !== null) {
        const [hueco, direccion, motivo] = encontrado;
        this._colocar(p, hueco, direccion);
        admitidos.push([p, `${prefijo}Entra ${p.nombre} (${p.memoria}K) en la dirección ` +
                           `${direccion}-${direccion + p.memoria}K. ${motivo}`]);
      }
    }
    return admitidos;
  }

  /** Devuelve [hueco, dirección, explicación] o null si no hay dónde ponerlo. */
  _buscarHueco(proc) {
    if (proc.base !== null) {                      // dirección fija
      for (const h of this.libres()) {
        if (h.inicio <= proc.base && proc.base + proc.memoria <= h.fin) {
          return [h, proc.base, "Estaba cargado en esa dirección fija."];
        }
      }
      return null;
    }
    const candidatos = this.libres().filter(h => h.tam >= proc.memoria);
    if (candidatos.length === 0) return null;
    const elegido = elegirAjuste(this.ajuste, candidatos);
    return [elegido, elegido.inicio, explicarAjuste(this.ajuste, candidatos, elegido, "huecos")];
  }

  /** Corta del hueco el pedazo que pide el proceso (queda un hueco menor). */
  _colocar(proc, hueco, direccion) {
    const piezas = [];
    if (direccion > hueco.inicio) piezas.push(new Bloque(hueco.inicio, direccion - hueco.inicio));  // antes
    piezas.push(new Bloque(direccion, proc.memoria, proc));                                          // el proceso
    const resto = hueco.fin - (direccion + proc.memoria);
    if (resto > 0) piezas.push(new Bloque(direccion + proc.memoria, resto));                         // después
    this.bloques.splice(this.bloques.indexOf(hueco), 1, ...piezas);
    this.esperando.splice(this.esperando.indexOf(proc), 1);
    proc.ubicacion = `dirección ${direccion}K`;
  }

  liberar(proc) {
    const r = super.liberar(proc);
    this._juntarHuecos();
    return r;
  }

  /** Une los huecos libres que quedaron pegados. */
  _juntarHuecos() {
    const nuevos = [];
    for (const b of this.bloques) {
      const ultimo = nuevos[nuevos.length - 1];
      if (ultimo && ultimo.libre && b.libre) ultimo.tam += b.tam;
      else nuevos.push(b);
    }
    this.bloques = nuevos;
  }

  /** Mueve todos los procesos hacia arriba. Devuelve la frase explicativa. */
  _compactarMemoria(proc) {
    const libre = this.totalLibre();
    const movimientos = [];
    let direccion = this.so;
    const nuevos = [];
    for (const b of this.bloques) {
      if (b.libre) continue;
      if (b.inicio !== direccion) movimientos.push(`${b.proceso.nombre} pasa de ${b.inicio}K a ${direccion}K`);
      b.inicio = direccion;
      direccion += b.tam;
      nuevos.push(b);
      b.proceso.ubicacion = `dirección ${b.inicio}K`;
    }
    if (direccion < this.total) nuevos.push(new Bloque(direccion, this.total - direccion));
    this.bloques = nuevos;
    return `${proc.nombre} necesita ${proc.memoria}K y hay ${libre}K libres pero separados: ` +
           `se COMPACTA la memoria (${movimientos.join("; ")}).`;
  }
}

// =====================================================================
// 4b) PAGINACIÓN
//    La memoria se divide en MARCOS del mismo tamaño y cada proceso en PÁGINAS de ese
//    tamaño. Las páginas van a cualquier marco libre: la asignación es NO CONTIGUA, así
//    que no existe fragmentación externa. Solo sobra espacio en la ÚLTIMA página del
//    proceso (fragmentación interna). El SO ocupa los primeros marcos.
//    Un proceso entra cuando hay tantos marcos libres como páginas necesita.
// =====================================================================
class Paginacion extends GestorMemoria {
  constructor(config) {
    super(config);
    this.esPaginado = true;
    this.pag = config.tamPagina;                    // tamaño de página y de marco (K)
    for (let d = this.so; d < this.total; d += this.pag) this.bloques.push(new Marco(d, this.pag));
    this.tabla = {};                                // nombre -> marcos de cada página [marco de pág 0, de pág 1, ...]
    this.notaLiberacion = "";
  }
  /** Número de marco (0, 1, 2...) de un bloque; los marcos del SO son los primeros. */
  numeroMarco(bloque) { return bloque.inicio / this.pag; }
  /** Cuántas páginas necesita un proceso = memoria / tamaño de página, redondeado hacia arriba. */
  paginasDe(proc) { return Math.ceil(proc.memoria / this.pag); }

  llega(proc) {
    const n = this.paginasDe(proc);
    if (n > this.bloques.length) {
      proc.estado = RECHAZADO;
      return `${proc.nombre} necesita ${n} páginas de ${this.pag}K y solo hay ${this.bloques.length} marcos ` +
             `para procesos: RECHAZADO (nunca podrá entrar).`;
    }
    proc.estado = ESPERANDO;
    this.esperando.push(proc);
    return `Llega ${proc.nombre} (${proc.memoria}K): necesita ${n} páginas de ${this.pag}K.`;
  }

  /** Mete a los que esperan si hay marcos libres suficientes (en orden de llegada). */
  admitir() {
    const admitidos = [];
    for (const p of [...this.esperando]) {
      const n = this.paginasDe(p);
      const libres = this.libres();                 // ya están en orden de dirección
      if (libres.length < n) continue;              // faltan marcos: sigue esperando
      let resto = p.memoria;
      const marcos = libres.slice(0, n).map((m, i) => {
        m.proceso = p; m.pagina = i; m.ocupadoK = Math.min(this.pag, resto); resto -= this.pag;
        return this.numeroMarco(m);
      });
      this.tabla[p.nombre] = marcos;
      this.esperando.splice(this.esperando.indexOf(p), 1);
      p.ubicacion = `${n} marcos: ${marcos.join(", ")}`;
      const fi = n * this.pag - p.memoria;
      const contiguos = marcos.every((m, i) => i === 0 || m === marcos[i - 1] + 1);
      admitidos.push([p, `Entra ${p.nombre} (${p.memoria}K): ${n} páginas de ${this.pag}K en los marcos ` +
        `${marcos.map((m, i) => `pág ${i}→${m}`).join(", ")}.` +
        (contiguos ? "" : " Los marcos no son contiguos: se aprovecha toda la memoria libre aunque esté dispersa (no hay fragmentación externa).") +
        (fi > 0 ? ` Fragmentación interna: ${fi}K en la última página.` : "")]);
    }
    return admitidos;
  }

  /** Libera todos los marcos del proceso. Devuelve [dirección del primer marco, K liberados]. */
  liberar(proc) {
    const mios = this.bloques.filter(m => m.proceso === proc);
    const numeros = mios.map(m => this.numeroMarco(m));
    for (const m of mios) { m.proceso = null; m.pagina = null; m.ocupadoK = 0; }
    delete this.tabla[proc.nombre];
    this.notaLiberacion = `Termina ${proc.nombre}: libera sus ${mios.length} marcos (${numeros.join(", ")}).`;
    return [mios[0].inicio, mios.length * this.pag];
  }
}

/** Devuelve el gestor de memoria que corresponde a la configuración. */
function crearGestor(config) {
  if (config.tipoMemoria === "fija") return new ParticionesFijas(config);
  if (config.tipoMemoria === "paginada") return new Paginacion(config);
  return new ParticionesDinamicas(config);
}

// =====================================================================
// 5) Indicadores de memoria (los del taller)
//   OCUPADO = SO + memoria que piden los procesos en memoria
//   LIBRE   = suma de los bloques sin proceso
//   F.I.    = lo que sobra DENTRO de las particiones ocupadas
//   F.E.    = memoria libre que NO se puede usar porque un proceso que espera
//             necesita más de lo que cabe en cualquier bloque libre, aunque la
//             suma de lo libre SÍ alcance.
//   Siempre:  OCUPADO + LIBRE + F.I. = TOTAL   (la F.E. es parte de LIBRE)
// =====================================================================
/** Procesos que esperan, caben en el total libre pero en ningún bloque libre. */
function procesosConFE(gestor) {
  if (gestor.esPaginado) return [];      // con paginación NO hay fragmentación externa
  const libre = gestor.totalLibre();
  const mayor = Math.max(0, ...gestor.libres().map(b => b.tam));
  return gestor.esperando.filter(p => mayor < p.memoria && p.memoria <= libre);
}

function calcularIndicadores(gestor) {
  const ocupados = gestor.bloques.filter(b => !b.libre);
  const usado = ocupados.reduce((s, b) => s + b.usado, 0);
  const fi = ocupados.reduce((s, b) => s + b.fragInterna, 0);
  const libre = gestor.totalLibre();
  const fe = procesosConFE(gestor).length > 0 ? libre : 0;
  return new Indicadores(gestor.total, gestor.so, usado, libre, fi, fe);
}
