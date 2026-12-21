/*
 * mapa.js — MAPA DE MEMORIA + DIAGRAMA DE GANTT dibujados sobre un <canvas>
 * =========================================================================
 *   * Eje X = tiempo (una columna por tick).      * Eje Y = direcciones de memoria.
 *   * Arriba el sistema operativo; los procesos aparecen como bloques de color.
 *   * Rosa = fragmentación interna   ·   Rojo suave = fragmentación externa.
 *   * Debajo, el Gantt de la CPU alineado con las mismas columnas.
 *   * Solo se dibuja hasta el instante actual: al avanzar el tiempo el gráfico "crece".
 *   * Pasa el mouse por un bloque para ver su detalle; haz clic para saltar a ese instante.
 *
 * calcularTramos() no usa el canvas (se puede probar sin navegador).
 */
const FUENTE = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const M_IZQ = 108, M_DER = 20, M_SUP = 44;       // márgenes
const ALTO_GANTT = 56, ALTO_EJE = 26, ALTO_LEYENDA = 30, SEPARACION = 40;

/**
 * Un bloque que se mantiene igual durante varios ticks seguidos se dibuja como
 * UN solo rectángulo ancho (como en el taller en Excel).
 * Devuelve {procesos, libres, cpu}:
 *    procesos: [{inicio, tam, nombre, usado, pagina, t0, t1}, ...]   (pagina solo con paginación)
 *    libres:   [{inicio, tam, fe, t0, t1}, ...]
 *    cpu:      [{nombre (o null), t0, t1}, ...]
 */
function calcularTramos(res) {
  const procesos = [], libres = [], cpu = [];
  const abiertosP = new Map(), abiertosL = new Map();
  let cpuNombre, cpuIni = 0, hayCpu = false;      // hayCpu: ya hay un tramo de CPU abierto

  for (const foto of res.historia) {
    const t = foto.t;
    const clavesP = new Map(), clavesL = new Map();
    for (const b of foto.bloques) {
      if (b.proceso) clavesP.set(`${b.inicio}|${b.tam}|${b.proceso}|${b.usado}|${b.pagina}`, b);
      else clavesL.set(`${b.inicio}|${b.tam}|${b.fe}`, b);
    }
    for (const [abiertos, claves, salida] of [[abiertosP, clavesP, procesos], [abiertosL, clavesL, libres]]) {
      for (const [clave, tramo] of [...abiertos]) {         // ya no están: cerrar tramo
        if (!claves.has(clave)) { tramo.t1 = t; salida.push(tramo); abiertos.delete(clave); }
      }
      for (const [clave, b] of claves) {                    // nuevos: abrir tramo
        if (!abiertos.has(clave)) {
          abiertos.set(clave, b.proceso
            ? { inicio: b.inicio, tam: b.tam, nombre: b.proceso, usado: b.usado, pagina: b.pagina, t0: t }
            : { inicio: b.inicio, tam: b.tam, fe: b.fe, t0: t });
        }
      }
    }
    if (!hayCpu || foto.cpu !== cpuNombre) {                // cambió quien usa la CPU
      if (hayCpu) cpu.push({ nombre: cpuNombre, t0: cpuIni, t1: t });
      cpuNombre = foto.cpu; cpuIni = t; hayCpu = true;
    }
  }
  const fin = res.historia.length;
  for (const [abiertos, salida] of [[abiertosP, procesos], [abiertosL, libres]]) {
    for (const tramo of abiertos.values()) { tramo.t1 = fin; salida.push(tramo); }
  }
  if (hayCpu) cpu.push({ nombre: cpuNombre, t0: cpuIni, t1: fin });
  return { procesos, libres, cpu };
}

class MapaMemoria {
  constructor(canvas, tooltip, alClic) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.tip = tooltip;            // <div> que hace de globo de ayuda
    this.alClic = alClic;          // función(instante, nombreDeProceso o null)
    this.res = null;
    this.colores = {};
    this.t = 0;                    // instante que se está mirando
    this.seleccion = null;         // proceso resaltado
    this.regiones = [];            // zonas "tocables": {xa, ya, xb, yb, nombre, texto}
    this.geo = null;

    new ResizeObserver(() => this.redibujar()).observe(canvas);
    canvas.addEventListener("mousemove", e => this._alMover(e));
    canvas.addEventListener("mouseleave", () => { this.tip.hidden = true; });
    canvas.addEventListener("click", e => this._alHacerClic(e));
  }

  // --- API pública ---
  mostrar(res, colores) {
    this.res = res; this.colores = colores;
    this.tramos = res ? calcularTramos(res) : null;
    this.t = 0; this.seleccion = null;
    this.redibujar();
  }
  irA(t, seleccion = null) {
    this.t = t; this.seleccion = seleccion;
    this.redibujar();
  }

  // --- eventos ---
  _posicion(e) {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  _regionEn(x, y) {
    for (let i = this.regiones.length - 1; i >= 0; i--) {
      const r = this.regiones[i];
      if (x >= r.xa && x <= r.xb && y >= r.ya && y <= r.yb) return r;
    }
    return null;
  }
  _alMover(e) {
    const [x, y] = this._posicion(e);
    const r = this.res && this._regionEn(x, y);
    if (!r) { this.tip.hidden = true; return; }
    this.tip.textContent = r.texto;
    this.tip.hidden = false;
    const caja = this.canvas.parentElement.getBoundingClientRect();
    const c = this.canvas.getBoundingClientRect();
    let left = c.left - caja.left + x + 14;
    if (left + this.tip.offsetWidth > caja.width - 8) left = caja.width - 8 - this.tip.offsetWidth;   // que no se salga
    this.tip.style.left = Math.max(4, left) + "px";
    this.tip.style.top = (c.top - caja.top + y + 14) + "px";
  }
  _tickEn(x, y) {
    const g = this.geo;
    if (!g || !(g.x0 <= x && x < g.x1 && g.yMap0 <= y && y <= g.yGantt1)) return null;
    return Math.min(this.res.totalTicks - 1, Math.floor((x - g.x0) / g.cw));
  }
  _alHacerClic(e) {
    if (!this.res) return;
    const [x, y] = this._posicion(e);
    const t = this._tickEn(x, y);
    if (t === null) return;
    const r = this._regionEn(x, y);
    if (this.alClic) this.alClic(t, r ? r.nombre : null);
  }

  // --- pequeñas ayudas de dibujo ---
  _rect(xa, ya, xb, yb, relleno, borde, ancho = 1, guion = null) {
    const c = this.ctx;
    if (relleno) { c.fillStyle = relleno; c.fillRect(xa, ya, xb - xa, yb - ya); }
    if (borde) {
      c.strokeStyle = borde; c.lineWidth = ancho; c.setLineDash(guion || []);
      c.strokeRect(xa + 0.5, ya + 0.5, xb - xa - 1, yb - ya - 1);
      c.setLineDash([]);
    }
  }
  _linea(xa, ya, xb, yb, color, ancho = 1, guion = null) {
    const c = this.ctx;
    c.strokeStyle = color; c.lineWidth = ancho; c.setLineDash(guion || []);
    c.beginPath(); c.moveTo(xa + 0.5, ya + 0.5); c.lineTo(xb + 0.5, yb + 0.5); c.stroke();
    c.setLineDash([]);
  }
  /** ancla: "c" centrado, "e" pegado a la derecha de x, "w" pegado a la izquierda. */
  _texto(txt, x, y, tamano, color, negrita = false, ancla = "c") {
    const c = this.ctx;
    c.font = `${negrita ? "bold " : ""}${tamano}px ${FUENTE}`;
    c.fillStyle = color;
    c.textAlign = ancla === "c" ? "center" : (ancla === "e" ? "right" : "left");
    c.textBaseline = "middle";
    const lineas = String(txt).split("\n");
    const alto = tamano + 3;
    lineas.forEach((l, i) => c.fillText(l, x, y + (i - (lineas.length - 1) / 2) * alto));
  }

  // ------------------------------------------------------------------
  redibujar() {
    const cv = this.canvas, c = this.ctx;
    const w = Math.max(cv.clientWidth, 300), h = Math.max(cv.clientHeight, 300);
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    this.regiones = [];
    this._rect(0, 0, w, h, TEMA.tarjeta, null);
    if (!this.res || this.res.totalTicks === 0) {
      this._texto("Pulsa «Simular» para ver el mapa de memoria", w / 2, h / 2, 14, TEMA.suave);
      this.geo = null;
      return;
    }

    const res = this.res, T = res.totalTicks, cfg = res.config;
    const total = cfg.memoriaTotal, so = cfg.memoriaSO;
    const x0 = M_IZQ, x1 = w - M_DER;
    const cw = (x1 - x0) / T;                              // ancho de cada tick
    const yGantt1 = h - ALTO_LEYENDA - ALTO_EJE;
    const yGantt0 = yGantt1 - ALTO_GANTT;
    const yMap0 = M_SUP, yMap1 = yGantt0 - SEPARACION;
    const py = (yMap1 - yMap0) / total;                    // píxeles por cada K de memoria
    this.geo = { x0, x1, cw, yMap0, yMap1, yGantt0, yGantt1, py };
    const X = t => x0 + t * cw;
    const Y = k => yMap0 + k * py;
    const revelado = this.t + 1;                           // ticks que ya "pasaron"

    // --- fondo del mapa y del Gantt; lo que aún no pasó va más claro ---
    for (const [ya, yb] of [[yMap0, yMap1], [yGantt0, yGantt1]]) {
      this._rect(x0, ya, x1, yb, TEMA.tarjeta, TEMA.borde);
      if (revelado < T) this._rect(X(revelado), ya, x1, yb, TEMA.futuro, null);
    }
    const pasoGrid = cw >= 7 ? 1 : (cw >= 3.5 ? 2 : 5);
    for (let i = 0; i <= T; i += pasoGrid) {
      this._linea(X(i), yMap0, X(i), yMap1, TEMA.cuadricula);
    }

    // --- rejilla horizontal fina (como las celdas de la hoja de Excel) ---
    let kPaso = 1;
    for (const cand of [1, 2, 5, 10, 20, 50, 100, 200, 500]) { kPaso = cand; if (cand * py >= 9) break; }
    for (let k = 0; k <= total; k += kPaso) this._linea(x0, Y(k), x1, Y(k), TEMA.cuadricula);

    // --- particiones fijas: línea negra en cada límite y su tamaño GRANDE al costado ---
    const primera = res.historia[0].bloques;
    if (cfg.tipoMemoria === "fija") {
      for (const b of primera) {
        this._linea(x0, Y(b.inicio), x1, Y(b.inicio), TEMA.texto, 1.5);
        if (b.tam * py >= 16) this._texto(`${b.tam}K`, x0 - 56, Y(b.inicio + b.tam / 2), 18, TEMA.texto, true, "e");
      }
    }
    if (cfg.tipoMemoria === "paginada") {                 // paginación: línea en cada marco y su número al costado
      const pag = cfg.tamPagina;
      for (let d = 0; d < total; d += pag) {
        this._linea(x0, Y(d), x1, Y(d), TEMA.texto, 1);
        if (pag * py >= 13) this._texto(`marco ${d / pag}`, x0 - 44, Y(d + pag / 2), 12, TEMA.texto, true, "e");
      }
    }
    this._etiquetasDirecciones(Y, so, total, x0, cfg);

    const { procesos, libres, cpu } = this.tramos;

    // --- memoria libre (y fragmentación externa) ---
    for (const l of libres) {
      const t1 = Math.min(l.t1, revelado);
      if (l.t0 >= t1) continue;
      const xa = X(l.t0), xb = X(t1), ya = Y(l.inicio), yb = Y(l.inicio + l.tam);
      if (l.fe) {
        this._rect(xa, ya, xb, yb, TEMA.fe, TEMA.feBorde, 1, [4, 3]);
        if (xb - xa >= 46 && yb - ya >= 16) this._texto(`F.E. ${l.tam}K`, (xa + xb) / 2, (ya + yb) / 2, 12, TEMA.feBorde, true);
      } else if (xb - xa >= 46 && yb - ya >= 16) {
        this._texto(`libre ${l.tam}K`, (xa + xb) / 2, (ya + yb) / 2, 11, "#A8A4C4");
      }
    }

    // --- procesos en memoria ---
    for (const p of procesos) {
      const t1 = Math.min(p.t1, revelado);
      if (p.t0 >= t1) continue;
      const xa = X(p.t0), xb = X(t1);
      const ya = Y(p.inicio), ym = Y(p.inicio + p.usado), yb = Y(p.inicio + p.tam);
      const sel = p.nombre === this.seleccion;
      this._rect(xa, ya, xb, ym, this.colores[p.nombre] || "#CCCCCC", TEMA.texto, sel ? 3 : 1);
      const ancho = xb - xa, alto = ym - ya;
      const esMarco = p.pagina !== null && p.pagina !== undefined;     // con paginación cada bloque es un marco
      if (ancho >= 22 && alto >= 14) {
        const rotulo = esMarco ? `${p.nombre} · pág ${p.pagina}` : (alto < 34 ? p.nombre : `${p.nombre}\n${p.usado}K`);
        this._texto(ancho < 70 && esMarco ? `${p.nombre}·p${p.pagina}` : rotulo, (xa + xb) / 2, (ya + ym) / 2, esMarco ? 12 : 14, TEMA.texto, true);
      }
      if (p.usado < p.tam) {                               // fragmentación interna
        this._rect(xa, ym, xb, yb, TEMA.fi, "#E6B8B7");
        if (xb - xa >= 46 && yb - ym >= 14) this._texto(`${p.tam - p.usado}K F.I.`, (xa + xb) / 2, (ym + yb) / 2, 12, TEMA.fiTexto);
      }
      const tip = (esMarco
          ? `${p.nombre}  ·  página ${p.pagina} en el marco ${p.inicio / p.tam}\n` +
            `Dirección ${p.inicio}K - ${p.inicio + p.tam}K\n` +
            (p.usado < p.tam ? `Última página: usa ${p.usado}K de ${p.tam}K  ·  F.I. = ${p.tam - p.usado}K\n` : "")
          : `${p.nombre}  ·  pide ${p.usado}K\n` +
            `Dirección ${p.inicio}K - ${p.inicio + p.tam}K\n` +
            (p.usado < p.tam ? `Partición de ${p.tam}K  ·  F.I. = ${p.tam - p.usado}K\n` : "")) +
                  `En memoria de t = ${res.fmt(p.t0)} a ${res.fmt(p.t1)}`;
      this.regiones.push({ xa, ya, xb, yb, nombre: p.nombre, texto: tip });
      if (p.usado < p.tam) this.regiones.push({ xa, ya: ym, xb, yb, nombre: p.nombre, texto: tip });
    }

    // --- sistema operativo (arriba) ---
    if (so > 0) {
      this._rect(x0, yMap0, x1, Y(so), TEMA.so, TEMA.texto);
      const altoSO = Y(so) - yMap0;
      this._texto(altoSO >= 36 ? `Sistemas Operativos\n${so} K` : `Sistemas Operativos  ${so} K`,
                  (x0 + x1) / 2, (yMap0 + Y(so)) / 2, 14, TEMA.texto, true);
    }

    // --- Diagrama de Gantt de la CPU (bloques altos con borde blanco, marcas de inicio/fin) ---
    this._texto("Diagrama de Gantt  ·  Tiempo de CPU", x0, yGantt0 - 22, 13, TEMA.acentoOsc, true, "w");
    this._texto("CPU", x0 - 10, (yGantt0 + yGantt1) / 2, 15, TEMA.texto, true, "e");
    for (let i = 0; i <= T; i += pasoGrid) this._linea(X(i), yGantt0 - 8, X(i), yGantt1, "#D5D5D5", 1, [2, 3]);   // guías punteadas
    const marcas = new Set([0]);                                    // tiempos donde empieza o termina un tramo
    for (const g of cpu) {
      const t1 = Math.min(g.t1, revelado);
      if (g.t0 >= t1) continue;
      const xa = X(g.t0), xb = X(t1);
      marcas.add(g.t0); marcas.add(t1);
      if (g.nombre === null) {
        this._rect(xa, yGantt0, xb, yGantt1, TEMA.ocioso, "#FFFFFF", 2);
        if (xb - xa >= 50) this._texto("ociosa", (xa + xb) / 2, (yGantt0 + yGantt1) / 2, 12, TEMA.suave);
        continue;
      }
      const sel = g.nombre === this.seleccion;
      this._rect(xa, yGantt0, xb, yGantt1, this.colores[g.nombre] || "#CCCCCC", sel ? TEMA.texto : "#FFFFFF", sel ? 3 : 2);
      if (xb - xa >= 22) this._texto(g.nombre, (xa + xb) / 2, (yGantt0 + yGantt1) / 2, 15, TEMA.texto, true);
      this.regiones.push({ xa, ya: yGantt0, xb, yb: yGantt1, nombre: g.nombre,
                           texto: `${g.nombre} usa la CPU de t = ${res.fmt(g.t0)} a ${res.fmt(g.t1)}` });
    }
    this._linea(x0, yGantt1 + 1, x1, yGantt1 + 1, "#333333", 2);    // línea base
    for (const m of marcas) this._linea(X(m), yGantt0 - 5, X(m), yGantt1 + 6, "#333333", 1);   // inicio / fin de cada tramo

    // --- eje del tiempo ---
    let paso = 1;
    for (const cand of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]) {
      paso = cand;
      if (cw * cand >= 34) break;
    }
    this._texto("Tiempo", x0 - 10, yGantt1 + 16, 12, TEMA.suave, true, "e");
    for (let i = 0; i <= T; i += paso) this._texto(res.fmt(i), X(i), yGantt1 + 16, 12, "#333333");
    const ultima = Math.floor(T / paso) * paso;
    if (T !== ultima && X(T) - X(ultima) >= 30) this._texto(res.fmt(T), X(T), yGantt1 + 16, 12, "#333333");   // marca del final

    // --- cursor: el instante que se está mirando ---
    const xa = X(this.t), xb = X(this.t + 1);
    this._rect(xa, yMap0 - 6, xb, yGantt1 + 2, null, TEMA.acentoOsc, 2);
    const cx = Math.min(Math.max(x0 + 34, (xa + xb) / 2), x1 - 34);
    this._rect(cx - 34, 8, cx + 34, 28, TEMA.acentoOsc, null);
    this._texto(`t = ${res.fmt(this.t)}`, cx, 18, 13, "#FFFFFF", true);
    c.fillStyle = TEMA.acentoOsc;
    c.beginPath(); c.moveTo(cx - 5, 28); c.lineTo(cx + 5, 28); c.lineTo(cx, 34); c.fill();
    this._texto("Memoria", 8, yMap0 - 12, 12, TEMA.suave, true, "w");

    this._leyenda(h - 14, x0);
  }

  /** Direcciones (en K) a la izquierda: los límites de los bloques del instante actual. */
  _etiquetasDirecciones(Y, so, total, x0, cfg) {
    const dirs = new Set([0, so, total]);
    const foto = this.res.historia[Math.min(this.t, this.res.totalTicks - 1)];
    for (const b of foto.bloques) { dirs.add(b.inicio); dirs.add(b.fin); }
    if (cfg.tipoMemoria === "fija") for (const b of this.res.historia[0].bloques) dirs.add(b.inicio);
    let ultimoY = -100;
    for (const d of [...dirs].sort((a, b) => a - b)) {
      const y = Y(d);
      if (y - ultimoY < 11) continue;
      this._texto(`${d}K`, x0 - 6, y, 11, TEMA.suave, false, "e");
      this._linea(x0 - 3, y, x0, y, TEMA.suave);
      ultimoY = y;
    }
  }

  _leyenda(y, x) {
    const elementos = [["Sistema operativo", TEMA.so, TEMA.acentoOsc], ["Fragmentación interna", TEMA.fi, "#F9A8D4"],
                       ["Fragmentación externa", TEMA.fe, TEMA.feBorde], ["Libre", TEMA.libre, TEMA.borde]];
    for (const [texto, relleno, borde] of elementos) {
      this._rect(x, y - 6, x + 14, y + 6, relleno, borde);
      this._texto(texto, x + 20, y, 12, TEMA.suave, false, "w");
      x += 20 + 7.2 * texto.length + 24;
    }
  }
}
