import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { Chess } from 'chess.js'

const book = JSON.parse(await readFile('book.json', 'utf8'))
const files = {
  '/book.json': 'book.json',
  '/analysis.js': 'analysis.js',
  '/': 'index.html',
  '/app.js': 'app.js',
  '/style.css': 'style.css',
  '/pieces.svg': 'node_modules/cm-chessboard/assets/pieces/standard.svg',
  '/chess.js': 'node_modules/chess.js/dist/esm/chess.js',
}
for (const ext of ['js', 'wasm'])
  files['/fish.' + ext] = 'node_modules/stockfish/bin/stockfish-19-lite-single.' + ext
const types = {
  json: 'application/json',
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  wasm: 'application/wasm',
}
const runners = {
  codex: ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral'],
  claude: ['--tools', '', '--no-session-persistence', '-p'],
  agy: ['--sandbox', '-p'],
}
async function ask({ runner, model, fen, style, last, score, variant, counts, history, pv }, signal) {
  if (
    !Object.hasOwn(runners, runner) ||
    !/^[\w.:/ -]{0,96}$/.test(model) ||
    model.startsWith('-') ||
    !['Didáctico', 'Agresivo', 'Posicional', 'Irónico'].includes(style)
  )
    throw Error()
  const game = new Chess(fen)
  let context = 'Ajedrez. Sin herramientas. Español, estilo ' + style + '. FEN ' + game.fen()
  if (variant === 'three' && /^[0-3],[0-3]$/.test(String(counts)))
    context += '. Gana también quien dé tres jaques. Jaques blancas,negras: ' + String(counts)
  let prompt
  if (last) {
    const move = game.move(last)
    if (!/^[+M.\d-]{1,10}$/.test(score)) throw Error()
    const replay = new Chess()
    if (!Array.isArray(history) || !Array.isArray(pv)) throw Error()
    const moves = history.map((san) => replay.move(san).san)
    if (replay.fen() !== game.fen()) throw Error()
    const key = (fen) => fen.split(' ').slice(0, 4).join(' ')
    const opening = book.openings[key(move.after)]
    const example = book.examples[key(move.before) + ' ' + move.san]
    const line = pv.map((san) => replay.move(san).san)
    prompt =
      context +
      ` (antes). Historial SAN incluido el último movimiento: ${moves.join(' ')}.
   Tras ${move.san}: ${game.fen()}. Evaluación para blancas ${score}. Variante orientativa de Stockfish: ${line.join(' ')}.
   Apertura: ${opening || 'sin identificar'}. Antecedente exacto: ${example || 'sin datos'}. No inventes datos históricos.
   Narra para espectadores qué cambió, amenazas, defensores, desarrollo y planes plausibles de ambos bandos. Si hubo enroque explica por qué ahora, riesgos y función de la torre. Distingue hipótesis de hechos.
   Si hay una idea interesante, desarrolla libremente una variante legal desde la posición posterior hasta mostrar su desenlace. Cada paso se proyectará y se leerá en voz alta. Usa SAN inglesa, un movimiento por paso, hasta 16 medios movimientos. Si no, usa una lista vacía.
   Devuelve solo JSON {"texto":"explicación de la jugada real","linea":[{"san":"jugada","texto":"por qué y qué cambia en este paso"}]}`
  } else
    prompt =
      context +
      ' Elige una jugada de ' +
      game.moves().join(' ') +
      '. Devuelve solo JSON {"san":"jugada","texto":"una frase pública explicando el objetivo"}'
  const args = [...runners[runner]]
  if (model) args.unshift('--model', model)
  const { stdout } = await promisify(execFile)(runner, [...args, prompt], {
    cwd: '/tmp',
    timeout: 120000,
    signal,
  })
  const data = JSON.parse(stdout.slice(stdout.indexOf('{'), stdout.lastIndexOf('}') + 1))
  if (typeof data.texto !== 'string' || !data.texto.trim()) throw Error()
  if (last) {
    const linea = []
    for (const step of (data.linea || []).slice(0, 16)) {
      if (
        typeof step?.san !== 'string' ||
        typeof step.texto !== 'string' ||
        !step.texto.trim() ||
        game.isGameOver()
      )
        break
      try {
        linea.push({ san: game.move(step.san, { strict: true }).san, texto: step.texto.slice(0, 600) })
      } catch {
        break
      }
    }
    return { texto: data.texto.slice(0, 1500), linea }
  }
  return { san: game.move(data.san).san, texto: String(data.texto).slice(0, 400) }
}
createServer(async (req, res) => {
  try {
    if (req.headers.host !== '127.0.0.1:3030') throw Error()
    if (req.method === 'GET' && Object.hasOwn(files, req.url)) {
      const file = files[req.url]
      res.setHeader('Content-Type', types[file.split('.').pop()])
      return res.end(await readFile(file))
    }
    if (
      req.url != '/ask' ||
      req.method !== 'POST' ||
      req.headers.origin !== 'http://127.0.0.1:3030' ||
      req.headers['content-type'] !== 'application/json'
    )
      throw Error()
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 16384) throw Error()
    }
    const controller = new AbortController()
    res.on('close', () => controller.abort())
    res.end(JSON.stringify(await ask(JSON.parse(body), controller.signal)))
  } catch (e) {
    res
      .writeHead(400)
      .end(e.code === 'ENOENT' ? 'CLI no instalado' : 'Comprueba sesión, modelo y respuesta del CLI')
  }
}).listen(3030, '127.0.0.1', () => console.log('http://127.0.0.1:3030'))
