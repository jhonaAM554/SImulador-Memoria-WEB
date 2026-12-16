/*
 * colores.js — todo el diseño parte del violeta #A78BFA.
 * Para cambiar el aspecto de la página basta con editar este archivo:
 * los colores se copian a variables CSS (--acento, --fondo...) al abrir la página.
 */
const TEMA = {
  fondo: "#F5F3FF",        // fondo de la página (violeta muy claro)
  tarjeta: "#FFFFFF",      // fondo de las tarjetas
  borde: "#DDD6FE",        // bordes suaves
  texto: "#1E1B4B",        // texto principal (azul noche)
  suave: "#6B6890",        // texto secundario
  acento: "#A78BFA",       // ¡el color principal!
  acentoOsc: "#7C3AED",    // versión más fuerte (títulos, cursor)
  acentoClaro: "#EDE9FE",  // versión muy clara (filas seleccionadas, hover)
  so: "#D9D2E9",           // sistema operativo en el mapa (lavanda, como la hoja del profesor)
  fi: "#F4CCCC",           // fragmentación interna (rosa pálido de la hoja del profesor)
  fiTexto: "#4A1D1D",
  fe: "#FEE2E2",           // fragmentación externa (rojo suave)
  feBorde: "#EF4444",
  libre: "#FFFFFF",        // memoria libre
  futuro: "#F5F3FF",       // parte del tiempo que todavía no pasa
  cuadricula: "#E7E2FB",
  ocioso: "#E5E7EB",       // CPU sin hacer nada
  bien: "#059669",
  mal: "#DC2626",
};

// Colores de los procesos: vivos como en la hoja de Excel del taller (P1 naranja, P2 verde, P3 celeste...)
const PALETA_PROCESOS = [
  "#F6B26B", "#00E600", "#00FFFF", "#93C47D", "#FF3B3B", "#FFD966",
  "#B4A7D6", "#6FA8DC", "#F9CB9C", "#C27BA0", "#76A5AF", "#E6B8AF",
];

/** Asigna un color distinto a cada proceso (en orden). */
function coloresProcesos(nombres) {
  const m = {};
  nombres.forEach((n, i) => { m[n] = PALETA_PROCESOS[i % PALETA_PROCESOS.length]; });
  return m;
}

/** Copia el tema a variables CSS: var(--acento), var(--fondo)... */
function aplicarTema() {
  for (const [clave, valor] of Object.entries(TEMA)) {
    const nombre = "--" + clave.replace(/[A-Z]/g, m => "-" + m.toLowerCase());   // acentoOsc -> --acento-osc
    document.documentElement.style.setProperty(nombre, valor);
  }
}
