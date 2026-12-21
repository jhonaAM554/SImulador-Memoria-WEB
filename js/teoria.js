/*
 * teoria.js — resumen de las diapositivas de clase, para repasar mientras se usa el simulador.
 * Cada elemento es [estilo, texto]. Para agregar o cambiar algo solo se edita la lista TEORIA.
 * Estilos: h1 (título), h2 (subtítulo), p (párrafo), b (viñeta).
 */
const TEORIA = [
  ["h1", "Políticas de planificación de procesos"],
  ["p", "La CPU atiende a un proceso a la vez. La política de planificación decide cuál. " +
        "En este simulador la CPU solo puede elegir entre procesos que ya tienen memoria."],
  ["b", "FCFS (First Come, First Served): se atiende en orden de llegada. No expulsa."],
  ["b", "SJF / SPN (Shortest Job First): se elige el proceso con la ráfaga más corta. No expulsa."],
  ["b", "SRTF (SJF expulsivo): se elige al que le falta menos tiempo; si llega uno con menos, expulsa al actual."],
  ["b", "Round Robin: cada proceso usa la CPU un quantum; si no termina vuelve al final de la cola."],
  ["b", "Prioridades: gana el número de prioridad más bajo. Puede ser con o sin desalojo."],
  ["h2", "Criterios"],
  ["b", "Tiempo de retorno (TR) = tiempo de finalización - tiempo de llegada."],
  ["b", "Tiempo de espera (TE) = tiempo de retorno - duración (lo que pasó sin usar la CPU)."],
  ["b", "Tiempo de respuesta (TR) = primera vez que usa la CPU - tiempo de llegada."],
  ["b", "Tiempo de estancia en memoria: el proceso conserva su memoria hasta terminar."],
  ["b", "Uso de la CPU (%) = instantes en que algún proceso usó la CPU / instantes totales x 100. " +
        "Si la CPU espera a que llegue o entre un proceso, ese instante cuenta como ocioso."],

  ["h1", "Gestión de memoria"],
  ["p", "El sistema operativo ocupa una zona de la memoria y el resto se reparte entre los procesos " +
        "en zonas contiguas llamadas particiones."],
  ["h2", "Particiones fijas"],
  ["p", "Los tamaños se definen al inicio y no cambian. Es simple, pero si un proceso es más pequeño que " +
        "su partición, el sobrante se desperdicia: fragmentación interna. " +
        "Se puede usar una cola por cada partición o una sola cola."],
  ["h2", "Particiones dinámicas (variables)"],
  ["p", "Al inicio toda la memoria es un hueco. A cada proceso se le asigna exactamente lo que pide. " +
        "Al terminar deja un hueco; los huecos vecinos se juntan. Con el tiempo quedan huecos pequeños " +
        "y separados: fragmentación externa."],
  ["h2", "Políticas de gestión del espacio libre"],
  ["b", "Primer ajuste (First Fit): el primer bloque libre con tamaño suficiente. Es el más simple y rápido."],
  ["b", "Mejor ajuste (Best Fit): el bloque libre más pequeño donde cabe; deja el sobrante más chico."],
  ["b", "Peor ajuste (Worst Fit): el bloque libre más grande; busca que el sobrante siga siendo útil."],
  ["p", "Si dos bloques empatan, el simulador toma el de menor dirección."],
  ["h2", "Fragmentación"],
  ["b", "Interna: zona dentro de un bloque ocupado que no se aprovecha. Ej.: proceso de 8K en una " +
        "partición de 10K -> 2K de fragmentación interna."],
  ["b", "Externa: hay memoria libre suficiente pero partida en bloques, y un proceso que espera no cabe " +
        "en ninguno. Ej.: 50K libres en dos huecos y un proceso de 40K que no entra."],
  ["b", "Compactación: mover los procesos para juntar todos los huecos en uno. Cuesta tiempo y exige " +
        "reubicar direcciones."],

  ["h1", "Indicadores del simulador (en K y en %)"],
  ["b", "Ocupado = memoria del SO + memoria que piden los procesos en memoria."],
  ["b", "Libre = suma de los bloques sin proceso."],
  ["b", "Fragmentación interna = suma de (tamaño de la partición - memoria del proceso)."],
  ["b", "Fragmentación externa = memoria libre que un proceso en espera no puede usar porque ningún bloque " +
        "libre es lo bastante grande (aunque la suma sí alcance)."],
  ["b", "Porcentaje de memoria = valor / memoria total x 100.  Ocupado + Libre + F. interna = 100%."],
  ["b", "Porcentaje de uso de la CPU: se muestra acumulado hasta el instante que estás mirando " +
        "y, en Resultados, el total de la simulación."],

  ["h1", "Cómo avanza el reloj de la simulación"],
  ["p", "En cada instante t, siempre en este orden:"],
  ["b", "1. Se libera la memoria de los procesos que terminaron en el instante anterior."],
  ["b", "2. Llegan los procesos con llegada = t (si uno nunca cabría, se rechaza)."],
  ["b", "3. Entran a memoria los que esperan y encuentran lugar (ajuste elegido)."],
  ["b", "4. La política de CPU elige qué proceso en memoria se ejecuta."],
  ["b", "5. Se toma la foto del instante (lo que ves en el mapa)."],
  ["b", "6. El proceso elegido ejecuta una unidad de tiempo."],
];
