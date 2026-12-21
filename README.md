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
4. En **Resultados** están los tiempos medios, el % de CPU, la **comparación gráfica de los 3 ajustes** y la tabla de cada instante.

**Importar procesos desde un archivo:** en **Datos**, botón *Importar CSV / Excel*. Acepta `.csv`, `.txt` y `.xlsx`
(no `.xls` antiguo: en Excel usa «Guardar como» → .xlsx o CSV). Columnas: `Proceso, Llegada, Duración, Memoria (K)` y,
si quieres, `Prioridad` y `Dir. fija`. Pueden ir en cualquier orden si el archivo tiene encabezado; sin encabezado se
asume ese orden. Reemplaza la tabla actual. En `datos_ejemplo/` hay un CSV y un Excel de prueba (el taller de clase).

## Cómo subirlo a GitHub y publicarlo en la red
Si el contenido de esta carpeta es la raíz de su propio repositorio (`index.html` queda en la raíz), desde la carpeta:

```
git init
git add .
git commit -m "Simulador web de gestión de memoria (HTML + JavaScript)"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/NOMBRE-DEL-REPOSITORIO.git
git push -u origin main
```

Después, en GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch →
Branch: main, carpeta / (root) → Save**. A los pocos minutos queda publicado en:

```
https://TU-USUARIO.github.io/NOMBRE-DEL-REPOSITORIO/
```

(Si en cambio pones esta carpeta con el nombre `docs` dentro de otro repositorio, elige la carpeta `/docs` en lugar de `/ (root)`.)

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
| `js/comparar.js` | Simula con primer/mejor/peor ajuste y dibuja las barras de comparación | — |
| `js/importar.js` | Lee procesos desde CSV / TXT / Excel (.xlsx), sin librerías | — |
| `js/ejemplos.js` | Los 7 ejemplos de clase (el 7 es de paginación) | `interfaz/ejemplos.py` |
| `js/teoria.js` | El texto de la pestaña Teoría | `interfaz/pagina_teoria.py` |
| `js/mapa.js` | Dibuja el mapa de memoria y el diagrama de Gantt | `visualizacion/mapa.py` |
| `js/interfaz.js` | Conecta los botones y paneles con el motor | `interfaz/ventana_memoria.py` |
| `tests/probar.js` | Pruebas del motor con los resultados de los talleres | `tests/` |

## Paginación (sesión 6)

- **En la simulación:** en *Datos* elige «Paginación» y el tamaño de página (la memoria total y la del SO deben ser múltiplos). Cada proceso se parte en páginas y
  entra cuando hay tantos marcos libres como páginas necesita, en marcos que pueden NO ser contiguos (`class Paginacion` en `js/memoria.js`).
  No hay fragmentación externa; la F.I. es lo que sobra en la última página. El mapa muestra los marcos y la pestaña *Simulación* la tabla de páginas de cada instante.
  El ejemplo 7 usa los datos de la Actividad 3.

- **Fragmentación externa → ¿y con paginación?** Si la simulación tuvo F.E., en *Simulación* (debajo del mapa) aparece una tarjeta con el tamaño de página (editable).
  Al pulsar «Ver con paginación» la simulación pasa a paginación (marcos y tabla de páginas) y recién ahí aparece la tabla comparativa contra la simulación original
  (y, en dinámicas, contra «con compactación»). «Volver a mi simulación» regresa a la original. Código: final de `js/comparar.js` y `prepararFE` / `verConPaginacion` en `js/interfaz.js`.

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
