# Simulador de gestión de memoria — versión web (HTML + JavaScript)

Es el mismo simulador del proyecto en Python, pero hecho solo con **HTML, CSS y JavaScript**:
no necesita instalar nada ni servidor. Se abre con doble clic en `index.html` y se puede publicar en internet con git.

Simula **planificación de CPU** (FCFS, SJF, SRTF, Round Robin, Prioridades) y **gestión de memoria**
(particiones fijas y dinámicas, primer / mejor / peor ajuste, fragmentación interna y externa, compactación).

Muestra, en cada instante:
- **% de memoria**: Ocupado, Libre, Fragmentación interna y externa (en K y en %).
- **% de uso de la CPU**: acumulado hasta ese instante (y el total en la pestaña Resultados).

## Cómo usarlo
1. Abre `index.html` en el navegador (Chrome, Edge, Firefox).
2. En **Datos** elige un ejemplo de clase (o escribe tus procesos) y pulsa **Simular**.
3. En **Simulación** usa Inicio / Atrás / Reproducir / Paso / Final, o haz clic en el mapa para saltar a un instante.
4. En **Resultados** están los tiempos medios, el % de CPU y la tabla de cada instante.

## Cómo subirlo a GitHub y publicarlo en la red
Pon esta carpeta (`docs`) dentro de tu repositorio, junto al proyecto de Python, y desde la carpeta del repo:

```
git add docs
git commit -m "Versión web del simulador (HTML + JavaScript)"
git push
```

Después, en GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch →
Branch: main, carpeta /docs → Save**. A los pocos minutos queda publicado en una dirección como:

```
https://TU-USUARIO.github.io/NOMBRE-DEL-REPOSITORIO/
```

(La carpeta se llama `docs` porque GitHub Pages solo acepta la raíz del repositorio o una carpeta con ese nombre.)

## Qué hace cada archivo
| Archivo | Para qué sirve | Equivale en Python a |
|---|---|---|
| `index.html` | Las 4 páginas (Datos, Simulación, Resultados, Teoría) | `interfaz/pagina_*.py` |
| `css/estilos.css` | El aspecto (los colores vienen de `colores.js`) | `interfaz/estilos.py` |
| `js/colores.js` | Colores del tema (violeta `#A78BFA`) | `visualizacion/colores.py` |
| `js/tiempo.js` | Decimales ↔ ticks enteros, formato de números y % | `simulacion/tiempo.py` |
| `js/modelos.js` | Proceso, Bloque, Configuración, validaciones, indicadores | `modelos/*.py` |
| `js/algoritmos.js` | Los 5 planificadores de CPU | `algoritmos/*.py` |
| `js/memoria.js` | Ajustes, particiones fijas/dinámicas, fragmentación | `memoria/*.py` |
| `js/motor.js` | El reloj: los 6 pasos de cada instante y el % de CPU | `simulacion/motor.py` |
| `js/ejemplos.js` | Los 6 ejemplos de clase | `interfaz/ejemplos.py` |
| `js/teoria.js` | El texto de la pestaña Teoría | `interfaz/pagina_teoria.py` |
| `js/mapa.js` | Dibuja el mapa de memoria y el diagrama de Gantt | `visualizacion/mapa.py` |
| `js/interfaz.js` | Conecta los botones y paneles con el motor | `interfaz/ventana_memoria.py` |
| `tests/probar.js` | Pruebas del motor con los resultados de los talleres | `tests/` |

## Cómo se calcula el % de uso de la CPU
`Uso de CPU = instantes en que algún proceso usó la CPU ÷ instantes totales × 100`.
Un instante sin proceso listo (por ejemplo, antes de que llegue el primero) cuenta como CPU ociosa.
El código está en `js/motor.js` (`ticksConCpu` y el método `usoCpu()` de `Resultado`).

## Pruebas (opcional, necesita Node.js)
```
node tests/probar.js
```
Comprueba que el simulador da los mismos números que los talleres (retorno 1.217, espera 0.833,
ocupado 22K = 55% a los 2.1 s, dónde cae cada proceso con primer/mejor/peor ajuste, etc.).
