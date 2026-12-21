/*
 * interfaz.js — la pantalla: conecta el HTML con el motor.
 *
 * Flujo:  Datos --[Simular]--> simular() --> Resultado --> Simulación + Resultados
 *
 * Toda la simulación se calcula de una vez (Resultado.historia, una foto por
 * tick). Después la pantalla solo "navega" entre fotos: por eso se puede ir
 * hacia atrás y saltar a cualquier instante.
 */
const $ = id => document.getElementById(id);

const AYUDA_ALGORITMO = {
  FCFS: "Atiende en orden de llegada. Sin expulsión.",
  SJF: "Elige el de ráfaga más corta. Sin expulsión.",
  SRTF: "Como SJF, pero expulsa si llega uno al que le falte menos.",
  RR: "Turnos de un quantum; el que no termina vuelve al final de la cola.",
  PRIORIDAD: "Gana el número de prioridad MÁS BAJO.",
};

// ---------------------------------------------------------------------
// Estado de la aplicación
// ---------------------------------------------------------------------
let procesos = [];        // lo que hay en la tabla de Datos
let seleccionado = -1;    // fila elegida en la tabla
let res = null;           // último Resultado
let colores = {};         // nombre de proceso -> color
let t = 0;                // instante que se está mirando
let temporizador = null;  // reproducción automática
let mapa = null;
let comparacion = null;   // resultado de comparar los 3 ajustes (ver comparar.js)

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------
function avisar(titulo, texto) {
  $("aviso-titulo").textContent = titulo;
  $("aviso-texto").textContent = texto;
  $("aviso").showModal();
}

/** Convierte texto a número (acepta coma decimal). Lanza Error con un mensaje claro. */
function aNumero(texto, campo, entero = false, vacioOk = false) {
  texto = String(texto).trim().replace(",", ".");
  if (texto === "" && vacioOk) return null;
  const valor = Number(texto);
  if (texto === "" || Number.isNaN(valor)) throw new Error(`«${campo}»: escribe un número (por ejemplo 4 o 0.3).`);
  if (entero && !Number.isInteger(valor)) throw new Error(`«${campo}»: debe ser un número entero.`);
  return valor;
}

/** Llena un <select> con un diccionario {clave: texto}. */
function llenarSelect(select, diccionario) {
  for (const [clave, texto] of Object.entries(diccionario)) select.add(new Option(texto, clave));
}

function fila(tabla, celdas, clase = "") {
  const tr = document.createElement("tr");
  if (clase) tr.className = clase;
  for (const c of celdas) { const td = document.createElement("td"); td.textContent = c; tr.appendChild(td); }
  tabla.appendChild(tr);
  return tr;
}

// ---------------------------------------------------------------------
// Navegación entre páginas
// ---------------------------------------------------------------------
function irA(pagina) {
  for (const s of document.querySelectorAll(".pagina")) s.hidden = (s.id !== "pag-" + pagina);
  for (const b of document.querySelectorAll("#menu button")) b.classList.toggle("activo", b.dataset.pagina === pagina);
  if (pagina === "simulacion" && mapa) mapa.redibujar();
  if (pagina === "resultados") dibujarComparacion();     // los gráficos necesitan la página visible para medirse
}

// ---------------------------------------------------------------------
// PÁGINA DATOS
// ---------------------------------------------------------------------
function refrescarTabla() {
  const cuerpo = document.querySelector("#t-procesos tbody");
  cuerpo.innerHTML = "";
  procesos.forEach((p, i) => {
    const tr = fila(cuerpo, [p.nombre, numero(p.llegada), numero(p.duracion), p.memoria, p.prioridad,
                             p.base === null ? "-" : p.base], i === seleccionado ? "sel" : "");
    tr.addEventListener("click", () => seleccionar(i));
  });
}

function seleccionar(i) {
  seleccionado = i;
  const p = procesos[i];
  $("f-nombre").value = p.nombre;
  $("f-llegada").value = numero(p.llegada);
  $("f-duracion").value = numero(p.duracion);
  $("f-memoria").value = p.memoria;
  $("f-prioridad").value = p.prioridad;
  $("f-base").value = p.base === null ? "" : p.base;
  refrescarTabla();
}

function siguienteNombre() {
  const usados = new Set(procesos.map(p => p.nombre));
  let n = procesos.length + 1;
  while (usados.has("P" + n)) n++;
  return "P" + n;
}

function limpiarFormulario() {
  for (const id of ["f-llegada", "f-duracion", "f-memoria", "f-prioridad", "f-base"]) $(id).value = "";
  $("f-nombre").value = siguienteNombre();
  seleccionado = -1;
}

/** Lee el formulario y devuelve un Proceso (o lanza Error). */
function procesoDelFormulario() {
  const nombre = $("f-nombre").value.trim();
  if (!nombre) throw new Error("Escribe el nombre del proceso.");
  return new Proceso(
    nombre,
    aNumero($("f-llegada").value, "Llegada"),
    aNumero($("f-duracion").value, "Duración"),
    aNumero($("f-memoria").value, "Memoria", true),
    aNumero($("f-prioridad").value || "0", "Prioridad", true),
    aNumero($("f-base").value, "Dir. fija", true, true),
  );
}

function agregar() {
  try {
    const p = procesoDelFormulario();
    if (procesos.some(q => q.nombre === p.nombre)) throw new Error(`Ya existe un proceso llamado ${p.nombre}.`);
    procesos.push(p);
  } catch (e) { return avisar("Revisa los datos", e.message); }
  limpiarFormulario(); refrescarTabla();
}

function actualizar() {
  if (seleccionado < 0) return avisar("Actualizar", "Primero selecciona un proceso de la tabla.");
  try {
    const p = procesoDelFormulario();
    if (procesos.some((q, i) => i !== seleccionado && q.nombre === p.nombre)) throw new Error(`Ya existe un proceso llamado ${p.nombre}.`);
    procesos[seleccionado] = p;
  } catch (e) { return avisar("Revisa los datos", e.message); }
  refrescarTabla();
}

function eliminar() {
  if (seleccionado < 0) return;
  procesos.splice(seleccionado, 1);
  limpiarFormulario(); refrescarTabla();
}

function vaciar() { procesos = []; limpiarFormulario(); refrescarTabla(); }

/** Lee un archivo CSV / TXT / Excel y reemplaza la tabla de procesos (ver importar.js). */
async function importarArchivo(archivo) {
  try {
    const nombre = archivo.name.toLowerCase();
    let filas;
    if (nombre.endsWith(".xlsx") || nombre.endsWith(".xlsm")) filas = await leerTablaXLSX(await archivo.arrayBuffer());
    else if (nombre.endsWith(".xls")) throw new Error("El formato antiguo .xls no se puede leer. En Excel usa «Guardar como» y elige .xlsx o CSV.");
    else filas = leerTablaCSV(await archivo.text());
    procesos = procesosDeTabla(filas);
  } catch (e) { return avisar("No se pudo importar", e.message); }
  $("descripcion").textContent = `Importados ${procesos.length} procesos de «${archivo.name}». ` +
                                 "Revisa la configuración y pulsa Simular.";
  limpiarFormulario(); refrescarTabla();
  limpiarSimulacion();     // los datos cambiaron: Simulación y Resultados quedan sin estrenar
}

/** Muestra u oculta las opciones que solo aplican a ciertas elecciones. */
function actualizarVisibilidad() {
  const alg = $("c-algoritmo").value;
  $("ayuda-alg").textContent = AYUDA_ALGORITMO[alg];
  $("c-quantum-caja").hidden = alg !== "RR";
  $("c-expulsiva-caja").hidden = alg !== "PRIORIDAD";
  const ajuste = $("c-ajuste").value;
  const regla = REGLAS_AJUSTE[ajuste];
  $("ayuda-ajuste").textContent = regla.charAt(0).toUpperCase() + regla.slice(1) + " de los bloques libres donde el proceso cabe.";
  const tipo = document.querySelector("input[name=tipo]:checked").value;
  $("bloque-fijas").hidden = tipo !== "fija";
  $("bloque-dinamicas").hidden = tipo !== "dinamica";
  $("bloque-paginas").hidden = tipo !== "paginada";
  $("bloque-ajuste").hidden = tipo === "paginada";      // con paginación no hay ajuste: cualquier marco libre sirve
  $("ayuda-paginas").textContent = "La memoria se parte en marcos de este tamaño y cada proceso en páginas del mismo tamaño. " +
    "Las páginas pueden ir a marcos NO contiguos, así que no hay fragmentación externa; solo sobra espacio en la última página (F.I.).";
  actualizarSuma();
}

/** Avisa en vivo si las particiones suman lo que corresponde. */
function actualizarSuma() {
  const caja = $("suma-particiones");
  try {
    const total = aNumero($("c-total").value, "total", true);
    const so = aNumero($("c-so").value, "SO", true);
    const partes = $("c-particiones").value.split(",").filter(x => x.trim()).map(x => aNumero(x, "partición", true));
    const suma = partes.reduce((a, b) => a + b, 0), debe = total - so;
    if (suma === debe) { caja.textContent = `Suman ${suma}K: correcto.`; caja.style.color = TEMA.bien; }
    else { caja.textContent = `Suman ${suma}K y deben sumar ${debe}K (${total}K - ${so}K).`; caja.style.color = TEMA.mal; }
  } catch (e) { caja.textContent = ""; }
}

/** Llena la pantalla con una configuración y unos procesos. */
function ponerDatos(config, lista, descripcion = "") {
  procesos = [...lista];
  $("c-algoritmo").value = config.algoritmo;
  $("c-quantum").value = numero(config.quantum);
  $("c-expulsiva").checked = config.expulsiva;
  $("c-total").value = config.memoriaTotal;
  $("c-so").value = config.memoriaSO;
  document.querySelector(`input[name=tipo][value=${config.tipoMemoria}]`).checked = true;
  $("c-ajuste").value = config.ajuste;
  $("c-particiones").value = config.particiones.join(", ");
  document.querySelector(`input[name=cola][value="${config.colaPorParticion ? 1 : 0}"]`).checked = true;
  $("c-compactar").checked = config.compactar;
  $("c-pagina").value = config.tamPagina;
  $("descripcion").textContent = descripcion;
  limpiarFormulario(); refrescarTabla(); actualizarVisibilidad();
}

/** Convierte lo que hay en pantalla en {config, lista de procesos}. */
function leerDatos() {
  const cfg = new Configuracion();
  cfg.algoritmo = $("c-algoritmo").value;
  if (cfg.algoritmo === "RR") cfg.quantum = aNumero($("c-quantum").value, "Quantum");
  cfg.expulsiva = $("c-expulsiva").checked;
  cfg.memoriaTotal = aNumero($("c-total").value, "Memoria total", true);
  cfg.memoriaSO = aNumero($("c-so").value, "Sistema operativo", true);
  cfg.tipoMemoria = document.querySelector("input[name=tipo]:checked").value;
  cfg.ajuste = $("c-ajuste").value;
  if (cfg.tipoMemoria === "fija") {
    cfg.particiones = $("c-particiones").value.split(",").filter(x => x.trim()).map(x => aNumero(x, "Partición", true));
  }
  cfg.colaPorParticion = document.querySelector("input[name=cola]:checked").value === "1";
  cfg.compactar = $("c-compactar").checked;
  if (cfg.tipoMemoria === "paginada") cfg.tamPagina = aNumero($("c-pagina").value, "Tamaño de página", true);
  return { config: cfg, lista: procesos.map(p => p.copia()) };
}

/** Carga un ejemplo de clase en Datos y deja Simulación y Resultados "sin estrenar":
 *  Simulación muestra solo la memoria vacía (sistema operativo + particiones) con sus
 *  cuadros en el estado inicial, y Resultados queda vacío. Nunca queda a la vista la
 *  simulación anterior; la nueva se calcula recién al pulsar «Simular». */
function cargarEjemploElegido() {
  const e = cargarEjemplo(Number($("ejemplo").value));
  ponerDatos(e.config, e.procesos, e.descripcion);
  limpiarSimulacion();
}

/** Deja Simulación y Resultados como "sin estrenar" (ver cargarEjemploElegido). */
function limpiarSimulacion() {
  parar();
  res = null; t = 0;
  $("s-barra").max = 1; $("s-barra").value = 0;

  // --- Resultados: todo vacío ---
  comparacion = null; $("comparacion").hidden = true;
  origenFE = null; pagFE = 0; $("tarjeta-fe").hidden = true;
  for (const id of ["r-retorno", "r-espera", "r-total", "r-cpu", "r-rechazados"]) $(id).textContent = "-";
  document.querySelector("#r-procesos tbody").innerHTML = "";
  document.querySelector("#r-instantes tbody").innerHTML = "";

  // --- Simulación: memoria vacía con la configuración de la pantalla ---
  let vista = null;
  try { vista = vistaInicial(leerDatos().config); } catch (e) { /* configuración incompleta: queda el cartel */ }
  if (!vista) {
    $("s-tiempo").textContent = "t = 0"; $("s-resumen").textContent = "";
    for (const id of ["p-cpu", "p-cpu-d", "p-mem", "p-mem-d"]) $(id).textContent = "";
    for (const clave of ["ocupado", "libre", "fi", "fe"]) $(`i-${clave}-k`).textContent = $(`i-${clave}-p`).textContent = "-";
    $("c-pct").textContent = $("c-estado").textContent = "-"; $("c-barra").style.width = "0%";
    for (const id of ["e-cpu", "e-listos", "e-espera", "e-fin"]) $(id).textContent = "-";
    $("explicacion").innerHTML = ""; $("tarjeta-tabla-pag").hidden = true;
    const barra = $("barra-mem");
    barra.getContext("2d").clearRect(0, 0, barra.width, barra.height);
    mapa.mostrar(null, null);
    return;
  }
  rotularPolitica(vista.config);
  mapa.mostrar(vista, {});
  actualizarPantalla(vista);
  $("c-estado").textContent = $("e-cpu").textContent = "-";   // todavía no hay CPU que mostrar
}

/** Texto de la cabecera y de la tabla «Política» según la configuración. */
function rotularPolitica(cfg) {
  if (cfg.tipoMemoria === "paginada") {
    $("s-resumen").textContent = `${ALGORITMOS[cfg.algoritmo].split(" (")[0]}  ·  Paginación (marcos de ${cfg.tamPagina}K)  ·  memoria ${cfg.memoriaTotal}K`;
    $("p-cpu").textContent = ALGORITMOS[cfg.algoritmo].split(" (")[0];
    $("p-cpu-d").textContent = AYUDA_ALGORITMO[cfg.algoritmo];
    $("p-mem").textContent = "Paginación";
    $("p-mem-d").textContent = `Marcos y páginas de ${cfg.tamPagina}K: un proceso entra cuando hay tantos marcos libres como páginas necesita. No hay fragmentación externa.`;
    return;
  }
  $("s-resumen").textContent = `${ALGORITMOS[cfg.algoritmo].split(" (")[0]}  ·  ${TIPOS_MEMORIA[cfg.tipoMemoria]}  ·  ` +
                               `${AJUSTES[cfg.ajuste].split(" (")[0]}  ·  memoria ${cfg.memoriaTotal}K`;
  $("p-cpu").textContent = ALGORITMOS[cfg.algoritmo].split(" (")[0];
  $("p-cpu-d").textContent = AYUDA_ALGORITMO[cfg.algoritmo];
  $("p-mem").textContent = AJUSTES[cfg.ajuste].split(" (")[0];
  $("p-mem-d").textContent = TIPOS_MEMORIA[cfg.tipoMemoria] + ": " + REGLAS_AJUSTE[cfg.ajuste];
}

/** Lee los datos, ejecuta el motor y muestra el resultado. */
function simularAhora() {
  let datos;
  try { datos = leerDatos(); mostrarSimulacion(datos.config, datos.lista); }
  catch (e) { return avisar("No se puede simular", e.message); }
  prepararFE(datos.config, datos.lista);       // si hubo fragmentación externa, ofrece ver la paginación
}

/** Ejecuta el motor con esa configuración y muestra Simulación y Resultados (la usa «Simular» y «Ver con paginación»). */
function mostrarSimulacion(config, lista) {
  res = simular(config, lista);
  colores = coloresProcesos(res.procesos.map(p => p.nombre));
  t = 0;
  mostrarResultados();
  prepararComparacion(res.config, lista);
  rotularPolitica(res.config);
  $("s-barra").max = Math.max(1, res.totalTicks - 1);
  irA("simulacion");
  mapa.mostrar(res, colores);
  actualizarPantalla();
  reproducir();          // arranca la reproducción automática
}

// ---------------------------------------------------------------------
// PÁGINA SIMULACIÓN
// ---------------------------------------------------------------------
function irAlInstante(nuevo, seleccion = null) {
  if (!res) return;
  t = Math.max(0, Math.min(res.totalTicks - 1, nuevo));
  mapa.irA(t, seleccion);
  actualizarPantalla();
}

function parar() {
  clearInterval(temporizador); temporizador = null;
  $("s-play").innerHTML = "▶ &nbsp;Reproducir";
}
function reproducir() {
  parar();
  if (!res) return;
  if (t >= res.totalTicks - 1) irAlInstante(0);
  $("s-play").textContent = "Pausar";
  temporizador = setInterval(() => {
    if (t >= res.totalTicks - 1) return parar();
    irAlInstante(t + 1);
  }, 1100 - 100 * Number($("s-vel").value));
}
function alternar() { temporizador ? parar() : reproducir(); }
function mover(delta) { parar(); irAlInstante(t + delta); }

/** Refresca todos los paneles con la foto del instante actual. */
function actualizarPantalla(r = res) {
  const foto = r.historia[t], ind = foto.ind;
  $("s-tiempo").textContent = `t = ${r.fmt(t)}`;
  $("s-barra").value = t;

  // --- memoria (K y %) ---
  const valores = { ocupado: ind.ocupado, libre: ind.libre, fi: ind.fi, fe: ind.fe };
  for (const [clave, valor] of Object.entries(valores)) {
    $(`i-${clave}-k`).textContent = valor + "K";
    $(`i-${clave}-p`).textContent = pct(ind.pct(valor));
  }
  $("i-fe-k").style.color = $("i-fe-p").style.color = ind.fe ? TEMA.mal : TEMA.texto;
  dibujarBarraMemoria(ind);

  // --- CPU (uso % y colas) ---
  $("c-pct").textContent = pct(foto.cpuUsoAcum);
  $("c-estado").textContent = foto.cpu ? "ocupada" : "ociosa";
  $("c-barra").style.width = foto.cpuUsoAcum + "%";
  $("e-cpu").textContent = foto.cpu ? `${foto.cpu}  (le faltan ${r.fmt(foto.cpuRestante)})` : "ociosa";
  $("e-listos").textContent = foto.listos.join(", ") || "-";
  $("e-espera").textContent = foto.esperando.join(", ") || "-";
  $("e-fin").textContent = foto.terminados.join(", ") || "-";

  // --- tabla de páginas (solo con paginación) ---
  const paginada = r.config.tipoMemoria === "paginada";
  $("tarjeta-tabla-pag").hidden = !paginada;
  if (paginada) {
    const tb = document.querySelector("#t-paginas tbody");
    tb.innerHTML = "";
    const marcos = foto.bloques.filter(b => b.proceso).sort((a, b) => a.proceso.localeCompare(b.proceso, "es", { numeric: true }) || a.pagina - b.pagina);
    for (const b of marcos) fila(tb, [b.proceso, b.pagina, b.inicio / b.tam, `${b.inicio}K`]);
    if (marcos.length === 0) fila(tb, ["-", "-", "-", "-"]);
  }

  // --- explicación ---
  const lista = $("explicacion");
  lista.innerHTML = "";
  for (const linea of foto.eventos) {
    const li = document.createElement("li");
    li.textContent = linea;
    if (linea.startsWith("CPU:")) li.className = "cpu";
    else if (linea.startsWith("F. EXTERNA")) li.className = "fe";
    else if (linea.startsWith("Al final")) li.className = "fin";
    lista.appendChild(li);
  }
}

/** Barrita apilada: ocupado | fragmentación interna | libre. */
function dibujarBarraMemoria(ind) {
  const cv = $("barra-mem"), dpr = window.devicePixelRatio || 1;
  const ancho = cv.clientWidth || 300, alto = 18;
  cv.width = ancho * dpr; cv.height = alto * dpr;
  const c = cv.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  let x = 0;
  for (const [valor, color] of [[ind.ocupado, TEMA.acento], [ind.fi, TEMA.fi], [ind.libre, TEMA.libre]]) {
    const w = ancho * valor / ind.total;
    if (w > 0) { c.fillStyle = color; c.fillRect(x, 0, w, alto); }
    x += w;
  }
  c.strokeStyle = TEMA.borde; c.strokeRect(0.5, 0.5, ancho - 1, alto - 1);
}

// ---------------------------------------------------------------------
// PÁGINA RESULTADOS
// ---------------------------------------------------------------------
function mostrarResultados() {
  const fmt = r => res.fmt(r);
  $("r-retorno").textContent = res.fmtPromedio(res.retornoMedio());
  $("r-espera").textContent = res.fmtPromedio(res.esperaMedia());
  $("r-total").textContent = fmt(Math.max(0, ...res.terminados.map(p => p.fin)));
  $("r-cpu").textContent = pct(res.usoCpu());
  $("r-rechazados").textContent = res.procesos.filter(p => p.estado === RECHAZADO).length;

  const tp = document.querySelector("#r-procesos tbody");
  tp.innerHTML = "";
  for (const p of res.procesos) {
    if (p.estado === RECHAZADO) {
      fila(tp, [p.nombre, fmt(p.llegadaT), fmt(p.duracionT), p.memoria + "K", "RECHAZADO (no cabe)", "-", "-", "-", "-", "-", "-"], "mala");
    } else {
      fila(tp, [p.nombre, fmt(p.llegadaT), fmt(p.duracionT), p.memoria + "K", p.ubicacion,
                fmt(p.admision), fmt(p.inicio), fmt(p.fin), fmt(p.retorno), fmt(p.espera), fmt(p.respuesta)]);
    }
  }
  fila(tp, ["PROMEDIO", "", "", "", "", "", "", "", res.fmtPromedio(res.retornoMedio()), res.fmtPromedio(res.esperaMedia()), res.fmtPromedio(res.respuestaMedia())], "total");

  const ti = document.querySelector("#r-instantes tbody");
  ti.innerHTML = "";
  for (const f of res.historia) {
    const i = f.ind;
    const tr = fila(ti, [fmt(f.t), f.cpu || "-", pct(f.cpuUsoAcum),
                         i.ocupado + "K", pct(i.pct(i.ocupado)), i.libre + "K", pct(i.pct(i.libre)),
                         i.fi + "K", pct(i.pct(i.fi)), i.fe + "K", pct(i.pct(i.fe))]);
    tr.addEventListener("click", () => { irA("simulacion"); parar(); irAlInstante(f.t); });
  }
}

// ---------------------------------------------------------------------
// FRAGMENTACIÓN EXTERNA DETECTADA: tarjeta «¿y con paginación?» (en Simulación)
//   1) Si tu simulación tuvo F.E. aparece la tarjeta con el tamaño de página (editable).
//   2) Al pulsar «Ver con paginación» la simulación pasa a paginación y recién ahí
//      aparece la tabla comparativa contra tu simulación original.
//   3) «Volver a mi simulación» regresa a la original.
// ---------------------------------------------------------------------
let origenFE = null;     // {config, lista, feTicks, feMax}: la simulación original (la de Datos)
let pagFE = 0;           // tamaño de página que se está mostrando (0 = se ve la simulación original)

/** Guarda la simulación original y muestra la tarjeta si hubo F.E. (y no es ya paginación). */
function prepararFE(config, lista) {
  const fe = res.historia.map(f => f.ind.fe);
  const hubo = fe.some(x => x > 0);
  origenFE = hubo && config.tipoMemoria !== "paginada"
    ? { config, lista: lista.map(p => p.copia()), feTicks: fe.filter(x => x > 0).length, feMax: Math.max(...fe) } : null;
  pagFE = 0;
  if (origenFE) $("fe-pagina").value = paginaSugerida(config.memoriaTotal, config.memoriaSO);
  mostrarFE();
}

/** Muestra u oculta cada parte de la tarjeta según lo que se esté viendo. */
function mostrarFE() {
  $("tarjeta-fe").hidden = !origenFE;
  if (!origenFE) return;
  const { config, feTicks, feMax } = origenFE;
  const validos = tamanosPaginaValidos(config.memoriaTotal, config.memoriaSO).join(", ");
  $("fe-ayuda").textContent = `Escribe el tamaño que quieras: debe dividir exacto la memoria total (${config.memoriaTotal}K) y el sistema operativo (${config.memoriaSO}K). Valores posibles: ${validos}.`;
  $("fe-volver").hidden = !pagFE;
  $("fe-comparacion").hidden = !pagFE;
  $("fe-titulo").textContent = pagFE ? `Paginación con marcos de ${pagFE}K` : "Se detectó fragmentación externa: ¿y con paginación?";
  $("fe-intro").textContent = pagFE
    ? "Estás viendo tu misma simulación con paginación (mapa de marcos y tabla de páginas). Abajo se compara con la original; puedes cambiar el tamaño de página y volver a pulsar el botón."
    : `En esta simulación hubo fragmentación externa (hasta ${feMax}K libres que no servían por estar separados). ` +
      "Elige un tamaño de página y pulsa «Ver con paginación» para ver cómo se comportaría la misma simulación.";
  if (pagFE) dibujarFE();
}

/** Tabla comparativa (se llama solo cuando ya se está viendo la paginación). */
function dibujarFE() {
  const { config, lista } = origenFE;
  const comp = compararConPaginacion(config, lista, pagFE);
  const defs = definicionGraficas(comp.escala);
  const filas = [
    ["Espera media", "espera"], ["Retorno medio", "retorno"], ["Duración total", "total", v => formatearPromedio(v, comp.escala)],
    ["Tiempo con F. externa", "feTicks"], ["F. externa máxima", "feMax"], ["F. interna máxima", "fiMax"],
    ["F. interna media", "fiMedia"], ["Procesos rechazados", "rechazados", v => String(v)],
  ];
  const encabezado = (tabla, titulos) => {
    const tr = document.createElement("tr");
    for (const t of titulos) { const th = document.createElement("th"); th.textContent = t; tr.appendChild(th); }
    document.querySelector(`#${tabla} thead`).replaceChildren(tr);
  };
  encabezado("t-fe", ["", ...comp.columnas.map(c => c.titulo)]);
  const tb = document.querySelector("#t-fe tbody");
  tb.innerHTML = "";
  for (const [nombre, campo, formato] of filas) {
    const f = formato || defs.find(d => d.campo === campo).formato;
    const valores = comp.columnas.map(c => c.m[campo]);
    const menor = Math.min(...valores), hayMejor = Math.max(...valores) > menor;
    const tr = fila(tb, [nombre, ...valores.map(f)]);
    valores.forEach((v, i) => { if (hayMejor && v === menor) tr.children[i + 1].className = "mejor"; });
  }
  const ul = $("fe-texto");
  ul.innerHTML = "";
  for (const frase of conclusionesPaginacion(comp)) { const li = document.createElement("li"); li.textContent = frase; ul.appendChild(li); }

  encabezado("t-fe-admision", ["Proceso", ...comp.columnas.map(c => c.titulo)]);
  const ta = document.querySelector("#t-fe-admision tbody");
  ta.innerHTML = "";
  for (const nombre of Object.keys(comp.columnas[0].admision)) {
    const v = comp.columnas.map(c => c.admision[nombre]);
    const tr = fila(ta, [nombre, ...v.map(x => x === null ? "rechazado" : "t = " + comp.fmt(x))]);
    const validos = v.filter(x => x !== null), menor = Math.min(...validos);
    v.forEach((x, i) => { if (x !== null && x === menor && Math.max(...validos) > menor) tr.children[i + 1].className = "mejor"; });
  }
}

/** «Ver con paginación»: lee el tamaño escrito, pasa la simulación a paginación y muestra la comparación. */
function verConPaginacion() {
  if (!origenFE) return;
  const { config, lista } = origenFE;
  const texto = $("fe-pagina").value.trim().replace(",", ".");
  const pag = Number(texto);
  const validos = tamanosPaginaValidos(config.memoriaTotal, config.memoriaSO);
  if (texto === "" || !Number.isInteger(pag) || pag <= 0 || !validos.includes(pag)) {
    return avisar("Tamaño de página no válido",
      `El tamaño de página debe ser un entero que divida exacto la memoria total (${config.memoriaTotal}K) y el sistema operativo (${config.memoriaSO}K).\nValores posibles: ${validos.join(", ")}.`);
  }
  const cfg = Object.assign(new Configuracion(), config, { tipoMemoria: "paginada", tamPagina: pag });
  try { mostrarSimulacion(cfg, lista.map(p => p.copia())); }
  catch (e) { return avisar("No se puede simular", e.message); }
  pagFE = pag;
  mostrarFE();
}

/** «Volver a mi simulación»: vuelve a mostrar la simulación original (la de Datos). */
function volverOriginal() {
  if (!origenFE) return;
  const { config, lista } = origenFE;
  try { mostrarSimulacion(config, lista.map(p => p.copia())); }
  catch (e) { return avisar("No se puede simular", e.message); }
  pagFE = 0;
  mostrarFE();
}

/** Simula con los 3 ajustes y rellena los textos y la tabla de la comparación. */
function prepararComparacion(config, lista) {
  if (config.tipoMemoria === "paginada") { comparacion = null; $("comparacion").hidden = true; return; }   // sin ajuste que comparar
  try { comparacion = compararAjustes(config, lista); comparacion.actual = config.ajuste; }
  catch (e) { comparacion = null; }
  $("comparacion").hidden = !comparacion;
  if (!comparacion) return;
  const ul = $("comparacion-texto");
  ul.innerHTML = "";
  for (const frase of conclusionesComparacion(comparacion)) {
    const li = document.createElement("li"); li.textContent = frase; ul.appendChild(li);
  }
  const tb = document.querySelector("#r-ubicaciones tbody");
  tb.innerHTML = "";
  comparacion.filas[0].ubicaciones.forEach(([nombre], i) => {
    fila(tb, [nombre, ...comparacion.filas.map(f => f.ubicaciones[i][1])]);
  });
}

/** Pinta los 6 gráficos de barras (se llama al abrir Resultados y al cambiar el tamaño de la ventana). */
function dibujarComparacion() {
  if (!comparacion || $("pag-resultados").hidden) return;
  for (const g of definicionGraficas(comparacion.escala)) {
    const barras = comparacion.filas.map(f => ({ clave: f.clave, valor: f.m[g.campo], etiqueta: g.formato(f.m[g.campo]) }));
    dibujarGrafica($(g.id), g.titulo, barras, comparacion.actual);
  }
}

// ---------------------------------------------------------------------
// PÁGINA TEORÍA
// ---------------------------------------------------------------------
function construirTeoria() {
  const caja = $("teoria");
  let lista = null;
  for (const [estilo, texto] of TEORIA) {
    if (estilo === "b") {
      if (!lista) { lista = document.createElement("ul"); caja.appendChild(lista); }
      const li = document.createElement("li"); li.textContent = texto; lista.appendChild(li);
    } else {
      lista = null;
      const el = document.createElement(estilo === "p" ? "p" : estilo);
      el.textContent = texto; caja.appendChild(el);
    }
  }
}

// ---------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------
function iniciar() {
  aplicarTema();
  llenarSelect($("c-algoritmo"), ALGORITMOS);
  llenarSelect($("c-ajuste"), AJUSTES);
  EJEMPLOS.forEach((e, i) => $("ejemplo").add(new Option(e.nombre, i)));
  construirTeoria();
  mapa = new MapaMemoria($("lienzo"), $("globo"), (instante, nombre) => { parar(); irAlInstante(instante, nombre); });

  // menú
  for (const b of document.querySelectorAll("#menu button")) b.addEventListener("click", () => irA(b.dataset.pagina));
  // datos
  $("b-cargar").addEventListener("click", cargarEjemploElegido);
  $("b-simular").addEventListener("click", simularAhora);
  $("b-agregar").addEventListener("click", agregar);
  $("b-actualizar").addEventListener("click", actualizar);
  $("b-eliminar").addEventListener("click", eliminar);
  $("b-vaciar").addEventListener("click", vaciar);
  $("b-importar").addEventListener("click", () => $("archivo").click());
  $("archivo").addEventListener("change", e => {
    if (e.target.files[0]) importarArchivo(e.target.files[0]);
    e.target.value = "";                     // permite volver a elegir el mismo archivo
  });
  for (const id of ["f-nombre", "f-llegada", "f-duracion", "f-memoria", "f-prioridad", "f-base"]) {
    $(id).addEventListener("keydown", e => { if (e.key === "Enter") agregar(); });
  }
  for (const id of ["c-algoritmo", "c-ajuste"]) $(id).addEventListener("change", actualizarVisibilidad);
  for (const r of document.querySelectorAll("input[name=tipo]")) r.addEventListener("change", actualizarVisibilidad);
  for (const id of ["c-total", "c-so", "c-particiones"]) $(id).addEventListener("input", actualizarSuma);
  // Si cambias la configuración (memoria, SO, particiones, algoritmo...), Simulación y Resultados
  // se refrescan: muestran la memoria vacía con los valores nuevos hasta que pulses «Simular».
  const camposConfig = ["c-algoritmo", "c-quantum", "c-expulsiva", "c-total", "c-so", "c-ajuste", "c-particiones", "c-compactar", "c-pagina"]
    .map($).concat([...document.querySelectorAll("input[name=tipo], input[name=cola]")]);
  for (const campo of camposConfig) {
    campo.addEventListener(campo.type === "text" || campo.tagName === "INPUT" && !campo.type ? "input" : "change", limpiarSimulacion);
  }
  $("fe-ver").addEventListener("click", verConPaginacion);
  $("fe-volver").addEventListener("click", volverOriginal);
  $("fe-pagina").addEventListener("keydown", e => { if (e.key === "Enter") verConPaginacion(); });
  window.addEventListener("resize", dibujarComparacion);
  $("aviso-cerrar").addEventListener("click", () => $("aviso").close());
  // simulación
  $("s-inicio").addEventListener("click", () => { parar(); irAlInstante(0); });
  $("s-atras").addEventListener("click", () => mover(-1));
  $("s-play").addEventListener("click", alternar);
  $("s-paso").addEventListener("click", () => mover(1));
  $("s-final").addEventListener("click", () => { parar(); if (res) irAlInstante(res.totalTicks - 1); });
  $("s-barra").addEventListener("input", e => { parar(); irAlInstante(Number(e.target.value)); });
  $("s-vel").addEventListener("input", () => { if (temporizador) reproducir(); });   // aplica la nueva velocidad

  cargarEjemploElegido();
  irA("datos");
}
iniciar();
