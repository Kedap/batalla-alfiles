# batalla-alfiles
Ejecuta `npm ci` y `npm start` con Node moderno. Abre http://127.0.0.1:3030. Cada pestaña mantiene su propia partida. Descarga el PGN antes de recargar.

En Configurar partida elige jugador o narrador y escribe el identificador de modelo aceptado por su CLI. Debes haber iniciado sesión en los comandos elegidos. Cada turno externo invoca el programa local y puede consumir cuota. Pausar espera la petición en curso. La voz depende de las voces del navegador.

## Primera partida entre Codex y Claude Code

1. Comprueba las sesiones con `codex login status` y `claude auth status`. Si hace falta, usa `codex login` o `claude auth login`.
2. Abre **Configurar partida** y selecciona **Clásico**, **Codex** para blancas y **Claude Code** para negras. Deja los modelos vacíos para usar los predeterminados de cada cuenta.
3. Elige **Automático** para el comentario local. Así solo consumen cuota los dos jugadores. Pulsa **Comenzar** y ajusta el ritmo o activa la voz.
4. Al terminar, pulsa **↓ PGN** para conservar la partida. Si falla una sesión o una respuesta, corrige el problema y pulsa **Continuar** en la misma pestaña.

La barra estima ventaja blanca en peones con Stockfish 19 lite a profundidad 11. En Tres jaques el contador añade la victoria por tercer jaque a las reglas clásicas. Stockfish sigue jugando y evaluando ajedrez clásico, incluidas las tablas por material insuficiente. Para otras variantes revisa finished, render y la validación de ask en server.mjs.

Prueba con el servidor activo y Playwright para Python con Chromium instalado mediante `python test.py`.

Piezas de Cburnett y Rfc1394 adaptadas por shaack para cm-chessboard (CC BY-SA 3.0). Stockfish.js se distribuye bajo GPLv3.

La pizarra táctica sigue la última jugada. Antes muestra la posición inicial del turno. Intención marca en amarillo el movimiento y en coral un posible objetivo de la pieza (ataque, control central o defensa). Si el jugador proporciona una explicación, aparece identificada como tal. Respuesta inicia la variante indicada bajo la pizarra. Selecciona cualquier paso para revisar su posición sin modificar el tablero principal ni el PGN. Usa Pausar para estudiar una posición con calma.

## Narración y antecedentes

Un narrador externo recibe el historial, la posición y la línea principal de Stockfish. Puede proponer una variante propia de hasta 16 medios movimientos. El servidor valida las jugadas en orden y corta la línea ante el primer movimiento ilegal. La explicación se muestra paso a paso, con tiempo de lectura y espera de voz. Pulsar un paso permite tomar el control de la pizarra durante ese turno. El modo automático local deja la línea de Stockfish disponible para explorar manualmente.

En clásico, las aperturas se identifican por posición con [el catálogo de Lichess](https://github.com/lichess-org/chess-openings) (CC0). Los ejemplos históricos provienen de [PGN Mentor](https://www.pgnmentor.com/files.html), hasta los primeros 40 medios movimientos por partida en los mundiales de 1972, 1985, 1990, 2000, 2013, 2018, 2021, 2023 y 2024. La búsqueda compara piezas, turno, derechos de enroque, captura al paso y jugada. Una coincidencia documenta un ejemplo dentro de esa selección. La fecha de estreno histórico de una jugada puede ser anterior.

Para reconstruir el índice guarda los TSV como a.tsv a e.tsv y los PGN como 1972.pgn, etc., en una carpeta y ejecuta `node build-book.mjs carpeta/`. Prueba la explicación de capturas, ataques y enroque con `npm test`.

## Voz local gratuita

El botón de voz usa [Piper](https://github.com/OHF-Voice/piper1-gpl) con [es_MX-claude-high](https://huggingface.co/rhasspy/piper-voices/tree/main/es/es_MX/claude/high). Para instalarlo en Linux con uv, ejecuta desde la raíz del proyecto

```sh
uv venv --python 3.11 .voice
uv pip install --python .voice/bin/python piper-tts==1.9.2
.voice/bin/python -m piper.download_voices --data-dir .voice es_MX-claude-high
```

El modelo queda en .voice, fuera de Git. La síntesis se realiza en la computadora. Las llamadas a modelos de juego y narración siguen usando sus cuentas. Si falta Piper, se intenta usar la voz del navegador.

Para retomar una posición clásica, escribe las jugadas previas en SAN inglesa sin números, por ejemplo `e4 c5 Nf3 d6`. Esto reconstruye la posición y el historial de movimientos. Los comentarios anteriores no se recuperan. En Codex y Claude Code puedes elegir el esfuerzo por separado para cada rol.

## Relato y pizarra

Con un narrador externo puedes elegir el perfil al configurar la partida o cambiarlo en la cabina para la próxima intervención. El navegador guarda esa elección. Didáctico conserva el estilo inicial. Familiar explica tecnicismos con palabras cotidianas, Emocionante destaca momentos clave y Con humor admite alguna broma sobre las piezas.

El narrador recibe los últimos cuatro comentarios, las variantes presentadas y hasta diez ideas destacadas, incluidas las primeras de la apertura. Una marca ✓ identifica movimientos ya explicados desde la misma posición. Se pueden revisar manualmente aunque se omitan en la reproducción. Esta memoria dura una partida en la pestaña actual y se reinicia al cargar una secuencia de jugadas.

La frase que suena se resalta en amarillo. Las flechas turquesa ilustran las hipótesis del comentarista. Pueden indicar intenciones futuras o diagonales de presión. La explicación pública de cada jugador aparece bajo el tablero principal.

## Cuatro perspectivas

En la pizarra, Narrador sigue la explicación y Stockfish muestra la línea principal desde la posición actual. Las pestañas de blancas y negras conservan el último plan público de cada jugador desde la posición indicada en el encabezado. Cada jugador externo propone la respuesta rival y su continuación en la misma consulta que elige su jugada. Un jugador local conserva la línea de Stockfish que originó su decisión.

El recuadro bajo el tablero compara la jugada real con las previsiones disponibles para esa posición. Una marca ✓ indica coincidencia. El narrador recibe la comparación y puede comentar una sorpresa. Los jugadores no reciben las previsiones del rival. Al retomar una partida desde SAN, los planes se irán llenando a partir de las nuevas jugadas.

## Criterio del narrador

El narrador puede guardar silencio, resumir lo previsto o desarrollar una continuación propia. Recibe los planes de ambos jugadores, los pronósticos contrastados con la jugada real y la evaluación anterior junto con hasta tres líneas actuales de Stockfish. La duración depende de la novedad, el ritmo configurado y el tiempo real de la locución. Un turno silencioso conserva la jugada y avanza sin audio tras una pausa de hasta tres segundos.

La pizarra identifica qué propuestas coinciden con cada paso del narrador en la misma posición. Una coincidencia no demuestra quién originó la idea. Si se ilustran varias frases, pulsa los botones de casillas para revisar las flechas de cada una.
