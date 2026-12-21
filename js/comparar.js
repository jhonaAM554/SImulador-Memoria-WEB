/*
 * comparar.js — COMPARACIÓN GRÁFICA DE LOS AJUSTES (primer / mejor / peor)
 * ========================================================================
 * Con los MISMOS procesos y el MISMO planificador de CPU, se simula tres veces
 * cambiando solo el ajuste de memoria, y se dibujan barras para compararlos.
 *
 *   compararAjustes(config, procesos) -> { escala, filas: [ {clave, nombre, m: métricas} x3 ] }
 *   dibujarGrafica(canvas, titulo, barras, formato) -> pinta un gráfico de 3 barras
 */

const CLAVES_AJUSTE = ["primer", "mejor", "peor"];
const NOMBRE_CORTO = { primer: "Primer", mejor: "Mejor", peor: "Peor" };
const COLOR_AJUSTE = { primer: "#A78BFA", mejor: "#6FA8DC", peor: "#F6B26B" };   // violeta, azul, naranja

/** Simula con los tres ajustes y resume cada uno en unas pocas cifras. */
function compararAjustes(config, procesos) {
  const filas = [];
  let escala = 1;
  for (const clave of CLAVES_AJUSTE) {
    const cfg = Object.assign(new Configuracion(), config, { ajuste: clave });
    const r = simular(cfg, procesos);
    escala = r.escala;
    const fi = r.historia.map(f => f.ind.fi);
    const fe = r.historia.map(f => f.ind.fe);
    filas.push({
      clave, nombre: NOMBRE_CORTO[clave],
      ubicaciones: r.procesos.map(p => [p.nombre, p.estado === RECHAZADO ? "rechazado" : p.ubicacion]),
      m: {
        espera: r.esperaMedia() ?? 0,                                   // en ticks
        retorno: r.retornoMedio() ?? 0,                                 // en ticks
        fiMax: Math.max(0, ...fi),                                      // en K
        fiMedia: fi.reduce((s, x) => s + x, 0) / fi.length,             // en K (promedio de todos los instantes)
        feTicks: fe.filter(x => x > 0).length,                          // instantes con F.E.
        feMax: Math.max(0, ...fe),                                      // en K
      },
    });
  }
  return { escala, filas };
}

/** Frases que resumen quién gana en cada aspecto (el menor valor es el mejor). */
function conclusionesComparacion(comp) {
  const defs = definicionGraficas(comp.escala);
  const elegidas = [["espera", "Espera media"], ["fiMax", "Fragmentación interna máxima"], ["feTicks", "Tiempo con fragmentación externa"]];
  return elegidas.map(([campo, nombre]) => {
    const d = defs.find(x => x.campo === campo);
    const valores = comp.filas.map(f => f.m[campo]);
    const menor = Math.min(...valores);
    const ganadores = comp.filas.filter(f => f.m[campo] === menor).map(f => f.nombre);
    if (ganadores.length === comp.filas.length) return `${nombre}: los tres ajustes dan lo mismo (${d.formato(menor)}).`;
    return `${nombre}: menor con ${ganadores.join(" y ")} (${d.formato(menor)}).`;
  });
}

/** Los textos que se muestran en cada gráfica: título, campo de las métricas y cómo escribir el valor. */
function definicionGraficas(escala) {
  const tiempo = v => formatearPromedio(v, escala);
  const kilos = v => `${+v.toFixed(2)}K`;
  return [
    { id: "g-espera",  titulo: "Espera media",             campo: "espera",  formato: tiempo },
    { id: "g-retorno", titulo: "Retorno medio",            campo: "retorno", formato: tiempo },
    { id: "g-fimax",   titulo: "F. interna máxima",        campo: "fiMax",   formato: kilos },
    { id: "g-fimedia", titulo: "F. interna media",         campo: "fiMedia", formato: kilos },
    { id: "g-fetiempo", titulo: "Tiempo con F. externa",   campo: "feTicks", formato: tiempo },
    { id: "g-femax",   titulo: "F. externa máxima",        campo: "feMax",   formato: kilos },
  ];
}

/** Dibuja un gráfico de barras con las 3 opciones. "actual" = el ajuste elegido en Datos. */
function dibujarGrafica(canvas, titulo, barras, actual) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(canvas.clientWidth, 200), h = Math.max(canvas.clientHeight, 160);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const c = canvas.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);

  const texto = (txt, x, y, tam, color, negrita = false, ancla = "center") => {
    c.font = `${negrita ? "bold " : ""}${tam}px ${FUENTE}`;
    c.fillStyle = color; c.textAlign = ancla; c.textBaseline = "middle";
    c.fillText(txt, x, y);
  };

  texto(titulo, 12, 18, 13, TEMA.texto, true, "left");

  const arriba = 46, abajo = h - 38;                 // zona donde se dibujan las barras
  const maximo = Math.max(...barras.map(b => b.valor));
  const minimo = Math.min(...barras.map(b => b.valor));
  const hayGanador = maximo > minimo;                // si todos empatan, nadie "gana"
  const ancho = (w - 24) / barras.length;

  c.strokeStyle = TEMA.borde; c.lineWidth = 1;       // línea base
  c.beginPath(); c.moveTo(12, abajo + 0.5); c.lineTo(w - 12, abajo + 0.5); c.stroke();

  barras.forEach((b, i) => {
    const x = 12 + i * ancho + ancho * 0.22, bw = ancho * 0.56;
    const alto = maximo > 0 ? (abajo - arriba) * b.valor / maximo : 0;
    const y = abajo - alto;
    c.fillStyle = COLOR_AJUSTE[b.clave];
    c.fillRect(x, y, bw, Math.max(alto, 1));
    const ganador = hayGanador && b.valor === minimo;
    if (ganador) {                                   // borde fuerte = el menor (el mejor)
      c.strokeStyle = TEMA.acentoOsc; c.lineWidth = 2.5;
      c.strokeRect(x, y, bw, Math.max(alto, 1));
    }
    texto(b.etiqueta, x + bw / 2, y - 10, 12, TEMA.texto, true);
    texto(NOMBRE_CORTO[b.clave], x + bw / 2, abajo + 14, 12, TEMA.texto, ganador);
    if (b.clave === actual) texto("(actual)", x + bw / 2, abajo + 29, 11, TEMA.suave);
  });
}
