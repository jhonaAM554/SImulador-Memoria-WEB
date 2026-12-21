/*
 * paginacion.js — herramientas de la sesión 6 (Paginación).
 *   PARTE 1: funciones de cálculo (sin pantalla, se pueden probar solas).
 *   PARTE 2: la página «Paginación» del menú (calculadoras de las actividades y talleres).
 * La paginación DENTRO de la simulación está en memoria.js (clase Paginacion).
 */

// =====================================================================
// PARTE 1 — CÁLCULOS
// =====================================================================

/** Cuántos bits hacen falta para numerar n valores (0 a n-1). Ej.: 6 páginas -> 3 bits; 12288 bytes -> 14 bits. */
function bitsPara(n) { return n <= 1 ? 0 : Math.ceil(Math.log2(n)); }

/** Páginas que necesita un proceso de memK (K) con páginas de pagK (K). */
function datosPaginas(memK, pagK) {
  const paginas = Math.ceil(memK / pagK);
  const asignada = paginas * pagK;
  return {
    paginas,
    ultimaUsa: memK - (paginas - 1) * pagK,    // K ocupados de la última página
    fi: asignada - memK,                        // lo que sobra en la última página
    asignada,
    bytes: memK * 1024,                         // direcciones lógicas: 0 .. bytes-1
  };
}

/**
 * Traduce una dirección lógica (en bytes).
 *   tabla: lista donde tabla[i] = {marco, valida} es la entrada de la página i.
 *   pagBytes: tamaño de página en bytes.
 * Devuelve {pagina, desp, marco, fisica, estado, texto}; estado = "ok" | "fallo" | "error".
 */
function traducirDireccion(dir, pagBytes, tabla) {
  const pagina = Math.floor(dir / pagBytes), desp = dir % pagBytes;
  if (pagina >= tabla.length) {
    return { pagina, desp, marco: null, fisica: null, estado: "error",
             texto: `Error: la página ${pagina} no existe (el proceso tiene ${tabla.length}). Fallo de protección.` };
  }
  const e = tabla[pagina];
  if (!e.valida) {
    return { pagina, desp, marco: e.marco, fisica: null, estado: "fallo",
             texto: `FALLO DE PÁGINA: la página ${pagina} está en disco (bit de validez 0).` };
  }
  const fisica = e.marco * pagBytes + desp;
  return { pagina, desp, marco: e.marco, fisica, estado: "ok", texto: `${e.marco} × ${pagBytes} + ${desp} = ${fisica}` };
}

/**
 * Tiempo efectivo de acceso (ns). Datos: memK = {mem, tlb, hit (0..1), niveles, p (tasa de fallos), fallo (ns)}.
 *  - con acierto de TLB: tlb + mem
 *  - sin acierto:        tlb + (niveles + 1) × mem
 *  - con fallos de página: (1 - p) × normal + p × fallo
 */
function tiempoEfectivo({ mem, tlb, hit, niveles, p = 0, fallo = 0 }) {
  const normal = hit * (tlb + mem) + (1 - hit) * (tlb + (niveles + 1) * mem);
  return { normal, conFallos: (1 - p) * normal + p * fallo };
}

/** Menor tasa de aciertos de TLB para que el tiempo normal sea menor que meta (ns). Puede salir > 1 (imposible). */
function aciertoMinimo({ mem, tlb, niveles }, meta) {
  const bueno = tlb + mem, malo = tlb + (niveles + 1) * mem;
  return (malo - meta) / (malo - bueno);
}

/** Mayor tasa de fallos de página para que el tiempo con fallos sea menor que meta (ns). */
function fallosMaximos(datos, meta) {
  const { normal } = tiempoEfectivo({ ...datos, p: 0 });
  return (meta - normal) / (datos.fallo - normal);
}

// =====================================================================
// PARTE 2 — PÁGINA «PAGINACIÓN»
// =====================================================================

/** Lee un número de una caja de texto (acepta coma decimal); lanza Error con un mensaje claro. */
function leerNum(id, nombre) {
  const v = Number(String(document.getElementById(id).value).trim().replace(",", "."));
  if (!Number.isFinite(v)) throw new Error(`«${nombre}» no es un número.`);
  return v;
}
function listaNum(texto, nombre) {
  const partes = texto.split(/[,;\s]+/).filter(x => x);
  if (partes.length === 0) throw new Error(`Escribe al menos un valor en «${nombre}».`);
  return partes.map(x => { const v = Number(x.replace(",", ".")); if (!Number.isFinite(v) || v < 0) throw new Error(`«${x}» no es válido en «${nombre}».`); return v; });
}
function ponerCeldas(tbody, celdas, clases = []) {
  const tr = document.createElement("tr");
  celdas.forEach((c, i) => { const td = document.createElement("td"); td.textContent = c; if (clases[i]) td.className = clases[i]; tr.appendChild(td); });
  tbody.appendChild(tr);
}

/** 1. Páginas de cada proceso. */
function calcularNPaginas() {
  const pag = leerNum("n-pag", "Tamaño de página");
  if (!(pag > 0)) throw new Error("El tamaño de página debe ser mayor que 0.");
  const tamanos = listaNum(document.getElementById("n-procs").value, "Procesos");
  const tb = document.querySelector("#t-npaginas tbody");
  tb.innerHTML = "";
  let fiTotal = 0, asignadaTotal = 0, pagTotal = 0;
  tamanos.forEach((m, i) => {
    const d = datosPaginas(m, pag);
    fiTotal += d.fi; asignadaTotal += d.asignada; pagTotal += d.paginas;
    ponerCeldas(tb, [`P${i + 1}`, m + "K", d.paginas, `${d.ultimaUsa}K de ${pag}K`, d.fi + "K", d.asignada + "K", `0 - ${d.bytes - 1}`]);
  });
  const tr = document.createElement("tr"); tr.className = "total";
  ["TOTAL", "", pagTotal, "", fiTotal + "K", asignadaTotal + "K", ""].forEach(c => { const td = document.createElement("td"); td.textContent = c; tr.appendChild(td); });
  tb.appendChild(tr);
}

/** 2. Tabla de páginas editable del traductor. */
function crearTablaPaginas(entradas) {
  const tb = document.querySelector("#t-tabla-pag tbody");
  tb.innerHTML = "";
  entradas.forEach((e, i) => {
    const tr = document.createElement("tr");
    const tdP = document.createElement("td"); tdP.textContent = i; tr.appendChild(tdP);
    const tdM = document.createElement("td"); const inp = document.createElement("input");
    inp.type = "text"; inp.value = e.marco; tdM.appendChild(inp); tr.appendChild(tdM);
    const tdV = document.createElement("td"); const chk = document.createElement("input");
    chk.type = "checkbox"; chk.checked = e.valida; tdV.appendChild(chk); tr.appendChild(tdV);
    tb.appendChild(tr);
  });
}
function leerTablaPaginas() {
  return [...document.querySelectorAll("#t-tabla-pag tbody tr")].map((tr, i) => {
    const marco = Number(tr.querySelector("input[type=text]").value);
    if (!Number.isInteger(marco) || marco < 0) throw new Error(`El marco de la página ${i} debe ser un entero desde 0.`);
    return { marco, valida: tr.querySelector("input[type=checkbox]").checked };
  });
}

function traducirAhora() {
  const memK = leerNum("d-mem", "Memoria física"), pagK = leerNum("d-pag", "Tamaño de página");
  if (!(pagK > 0) || !(memK > 0)) throw new Error("La memoria y la página deben ser mayores que 0.");
  const pagBytes = pagK * 1024, marcos = Math.floor(memK / pagK);
  const tabla = leerTablaPaginas();
  const dirs = listaNum(document.getElementById("d-dirs").value, "Direcciones lógicas");
  const logico = tabla.length * pagBytes;
  document.getElementById("d-resumen").textContent =
    `Marcos: ${memK}K ÷ ${pagK}K = ${marcos}.  Espacio lógico: ${tabla.length} páginas × ${pagBytes} B = ${logico} B ` +
    `(direcciones 0 - ${logico - 1}).  Bits de la dirección lógica: ${bitsPara(logico)} = ${bitsPara(tabla.length)} (página) + ${bitsPara(pagBytes)} (desplazamiento).`;
  const tb = document.querySelector("#t-traduccion tbody");
  tb.innerHTML = "";
  for (const dir of dirs) {
    const r = traducirDireccion(dir, pagBytes, tabla);
    const fueraMem = r.estado === "ok" && r.marco >= marcos;
    if (r.estado === "ok") {
      ponerCeldas(tb, [dir, r.pagina, r.desp, r.marco, r.texto + (fueraMem ? "  (¡el marco no existe en esta memoria!)" : ""), r.fisica], ["", "", "", "", fueraMem ? "err" : "", "ok"]);
    } else {
      ponerCeldas(tb, [dir, r.pagina, r.desp, r.estado === "fallo" ? r.marco : "-", r.texto, "-"], ["", "", "", "", "err", ""]);
    }
  }
}

/** Presets (datos de las diapositivas). */
function ponerDireccionesPreset(mem, pag, marcos, dirs) {
  document.getElementById("d-mem").value = mem; document.getElementById("d-pag").value = pag;
  document.getElementById("d-npag").value = marcos.length;
  crearTablaPaginas(marcos); document.getElementById("d-dirs").value = dirs;
  traducirAhora();
}
const V = m => ({ marco: m, valida: true });

function calcularTLB() {
  const datos = {
    mem: leerNum("m-mem", "Acceso a memoria"), tlb: leerNum("m-tlb", "Acceso a la TLB"),
    hit: leerNum("m-hit", "Aciertos de TLB") / 100, niveles: Number(document.getElementById("m-niv").value),
    p: leerNum("m-fallo", "Tasa de fallos de página"), fallo: leerNum("m-disco", "Tiempo de fallo") * 1e6,
  };
  const meta = leerNum("m-meta", "Objetivo");
  if (datos.hit < 0 || datos.hit > 1) throw new Error("Los aciertos de TLB deben estar entre 0 y 100 %.");
  if (datos.p < 0 || datos.p > 1) throw new Error("La tasa de fallos de página debe estar entre 0 y 1.");
  const { normal, conFallos } = tiempoEfectivo(datos);
  const sal = [];
  sal.push(`Sin fallos de página: ${datos.hit} × (${datos.tlb} + ${datos.mem}) + ${+(1 - datos.hit).toFixed(6)} × (${datos.tlb} + ${datos.niveles + 1} × ${datos.mem}) = ${+normal.toFixed(4)} ns.`);
  sal.push(`Con tasa de fallos ${datos.p}: (1 - p) × ${+normal.toFixed(4)} + p × ${datos.fallo} = ${+conFallos.toFixed(4)} ns.`);
  const h = aciertoMinimo(datos, meta);
  sal.push(h > 1 ? `Para estar por debajo de ${meta} ns solo con la TLB no alcanza: haría falta más de 100 % de aciertos.`
                 : `Aciertos de TLB mínimos para que el tiempo normal sea menor que ${meta} ns: ${+(h * 100).toFixed(4)} %.`);
  if (datos.fallo > normal) {
    const pm = fallosMaximos(datos, meta);
    sal.push(pm <= 0 ? `Con estos datos el tiempo normal (${+normal.toFixed(2)} ns) ya supera ${meta} ns: ningún fallo de página es aceptable.`
                     : `Tasa máxima de fallos de página para estar por debajo de ${meta} ns: ${pm.toExponential(3)} (1 fallo cada ${Math.round(1 / pm).toLocaleString("es")} accesos).`);
  }
  const ul = document.getElementById("m-salida"); ul.innerHTML = "";
  for (const t of sal) { const li = document.createElement("li"); li.textContent = t; ul.appendChild(li); }
}

function iniciarPaginacion() {
  const seguro = f => () => { try { f(); } catch (e) { avisar("Revisa los datos", e.message); } };
  const poner = (id, v) => { document.getElementById(id).value = v; };
  const clic = (id, f) => document.getElementById(id).addEventListener("click", seguro(f));

  clic("n-calcular", calcularNPaginas);
  clic("n-act1", () => { poner("n-pag", 4); poner("n-procs", "18"); calcularNPaginas(); });
  clic("n-act2", () => { poner("n-pag", 1); poner("n-procs", "10"); calcularNPaginas(); });
  clic("n-act3", () => { poner("n-pag", 4); poner("n-procs", "7, 10, 17, 25"); calcularNPaginas(); });

  clic("d-tabla", () => {
    const n = leerNum("d-npag", "Páginas del proceso");
    if (!Number.isInteger(n) || n < 1 || n > 64) throw new Error("Usa entre 1 y 64 páginas.");
    crearTablaPaginas(Array.from({ length: n }, (_, i) => V(i)));
  });
  clic("d-traducir", traducirAhora);
  clic("d-ej", () => ponerDireccionesPreset(16, 1, [V(0), V(1), V(7)], "2148"));          // pág 2 en marco 7, desp 100: 7×1024+100 = 7268
  clic("d-act4", () => ponerDireccionesPreset(32, 2, [V(10), V(3), V(12), V(5), V(7), V(1)], "500, 2500, 4500, 7500, 10500"));
  clic("d-taller", () => ponerDireccionesPreset(32, 2,
    [V(3), V(4), { marco: 3, valida: false }, { marco: 4, valida: false }, { marco: 1, valida: false },
     { marco: 3, valida: false }, { marco: 4, valida: false }, V(8), { marco: 1, valida: false }, { marco: 3, valida: false }],
    "1000, 3500, 8000, 19500"));

  clic("m-calcular", calcularTLB);
  clic("m-t3", () => { poner("m-mem", 80); poner("m-tlb", 10); poner("m-hit", 90); poner("m-niv", 1); poner("m-fallo", "0.00001"); poner("m-disco", 10); poner("m-meta", 100); calcularTLB(); });
  clic("m-t4", () => { poner("m-mem", 80); poner("m-tlb", 10); poner("m-hit", 95); poner("m-niv", 2); poner("m-fallo", "0.000001"); poner("m-disco", 20); poner("m-meta", 100); calcularTLB(); });

  document.getElementById("d-act4").click();
  calcularNPaginas();
  calcularTLB();
}
