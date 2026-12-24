import { Chess } from '/chess.js'
import { intention, describe } from '/analysis.js'
const book = await fetch('/book.json').then((r) => r.json())
const $ = (id) => document.getElementById(id)
const dialog = document.querySelector('dialog')
const names = { local: 'Stockfish', codex: 'Codex', claude: 'Claude Code', agy: 'agy' }
const fields = ['Blancas', 'Negras', 'Narrador'].map((title, i) => {
  const box = document.createElement('fieldset')
  box.innerHTML = `<legend>${title}</legend><select aria-label="Motor ${title}">${Object.entries(names)
    .map(
      ([key, name]) => `<option value="${key}">${i === 2 && key === 'local' ? 'Automático' : name}</option>`,
    )
    .join('')}</select>
 <input aria-label="Modelo ${title}" placeholder="Modelo" maxlength="96" pattern="[A-Za-z0-9_.:/ &#45;]*">
 <select aria-label="Estilo ${title}"><option>Didáctico</option><option>Agresivo</option><option>Posicional</option><option>Irónico</option></select>`
  $('roles').append(box)
  const [runner, model, style] = box.querySelectorAll('select,input')
  runner.onchange = () => (model.disabled = style.disabled = runner.value === 'local')
  runner.onchange()
  return () => ({ runner: runner.value, model: model.disabled ? '' : model.value.trim(), style: style.value })
})
for (const n of [1, 3, 6, 10, 20, 30, 60]) $('delay').add(new Option(n + ' s', n, false, n === 6))
let variant,
  counts,
  game,
  roles,
  worker,
  paused,
  session,
  voice = false
function finished() {
  return counts.includes(3) || game.isGameOver()
}
function draw(board, position, last) {
  const cells = position
    .board()
    .flat()
    .map((piece, i) => {
      const cell = document.createElement('div'),
        x = i % 8,
        y = Math.floor(i / 8),
        sq = 'abcdefgh'[x] + (8 - y)
      cell.className = ((x + y) % 2 ? 'dark ' : '') + ([last?.from, last?.to].includes(sq) ? 'last' : '')
      cell.innerHTML =
        (piece
          ? `<svg viewBox="0 0 40 40"><use href="/pieces.svg#${piece.color + piece.type}"/></svg>`
          : '') +
        (!x ? `<i>${8 - y}</i>` : '') +
        (y === 7 ? `<u>${sq[0]}</u>` : '')
      return cell
    })
  board.replaceChildren(...cells)
  board.ariaLabel = position.ascii()
}
function render(last) {
  if (variant === 'three') {
    if (last && game.inCheck()) counts[last.color === 'w' ? 0 : 1]++
    $('checks').textContent = 'Jaques · Blancas ' + counts[0] + ' / Negras ' + counts[1]
  }
  if (finished())
    game.header(
      'Result',
      counts.includes(3) || game.isCheckmate() ? (game.turn() === 'w' ? '0-1' : '1-0') : '1/2-1/2',
    )
  draw($('board'), game, last)
  const moves = game.history()
  $('moves').textContent =
    moves
      .reduce((s, m, i) => s + (i % 2 ? m : '\n' + String(i / 2 + 1).padEnd(5) + m.padEnd(12)), '')
      .trimStart() || '—'
  $('moves').scrollTop = $('moves').scrollHeight
  $('number').textContent = 'JUGADA ' + Math.ceil((moves.length || 1) / 2)
  $('pgn').href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(game.pgn())
}
function analyse() {
  return new Promise((resolve, reject) => {
    const lines = []
    worker.onerror = () => reject(Error('Error de Stockfish'))
    worker.onmessage = ({ data }) => {
      const match = data.match(/multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/)
      if (match)
        lines[match[1] - 1] = {
          mate: match[2] === 'mate',
          value: Number(match[3]),
          move: match[4].split(' ')[0],
          pv: match[4].trim().split(/\s+/).slice(0, 16),
        }
      if (data.startsWith('bestmove')) resolve(lines)
    }
    worker.postMessage('position fen ' + game.fen())
    worker.postMessage('go depth 11')
  })
}
function evaluate(line) {
  const sign = game.turn() === 'w' ? 1 : -1
  const value = game.isCheckmate()
    ? -100 * sign
    : game.isDraw()
      ? 0
      : sign * (line.mate ? 100 * Math.sign(line.value) : line.value / 100)
  $('fill').style.height = Math.max(7, Math.min(93, 100 / (1 + Math.exp(-value / 3)))) + '%'
  $('score').textContent = game.isCheckmate()
    ? '#'
    : line?.mate
      ? (value < 0 ? '-' : '') + 'M' + Math.abs(line.value)
      : (value > 0 ? '+' : '') + value.toFixed(1)
}
async function ask(role, data, signal) {
  const res = await fetch('/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...role, ...data, variant, counts }),
    signal,
  })
  if (!res.ok) throw Error(names[role.runner] + ' · ' + (await res.text()))
  return res.json()
}
function arrow(from, to, color) {
  const point = (s) => [s.charCodeAt(0) - 96.5, 8.5 - Number(s[1])]
  const [x, y] = point(from),
    [u, v] = point(to)
  const angle = (Math.atan2(v - y, u - x) * 180) / Math.PI
  const length = Math.hypot(v - y, u - x) - 0.12
  $('diagram').insertAdjacentHTML(
    'beforeend',
    `<svg viewBox="0 0 8 8" aria-hidden="true">
 <path transform="translate(${x} ${y}) rotate(${angle})" fill="${color}" stroke="#202438" stroke-width=".035"
 d="M0 -.09 H${length - 0.38} v-.18 L${length} 0 l-.38 .27 v-.18 H0Z"/></svg>`,
  )
}
let lastOpening
function references(m) {
  const key = (fen) => fen.split(' ').slice(0, 4).join(' ')
  const opening = book.openings[key(m.after)]
  const example = book.examples[key(m.before) + ' ' + m.san]
  if (opening) lastOpening = opening
  return [
    opening || (lastOpening && 'Última apertura reconocida · ' + lastOpening),
    example && 'Esta jugada en la misma posición · ' + example,
  ]
    .filter(Boolean)
    .join('\n')
}

function variation(steps) {
  const position = new Chess(game.fen()),
    checks = [...counts],
    frames = []
  for (const step of steps) {
    if (position.isGameOver() || checks.includes(3)) break
    let move
    try {
      move = position.move(step.san)
    } catch {
      break
    }
    if (variant === 'three' && position.inCheck()) checks[move.color === 'w' ? 0 : 1]++
    const idea = intention(position, move)
    frames.push({ move, idea, text: step.texto || describe(move) + ' ' + idea.text })
  }
  return frames
}

function study(m, idea, comment, frames = [], source = 'Stockfish') {
  const board = $('diagram')
  const buttons = frames.map(({ move }, i) => {
    const button = document.createElement('button')
    button.textContent = move.before.split(' ')[5] + (move.color === 'w' ? '. ' : '… ') + move.san
    button.onclick = () => select(i)
    return button
  })
  $('line').replaceChildren(...buttons)
  $('variation').hidden = !frames.length
  $('source').textContent = 'Variante de ' + source
  let manual = false
  function select(step) {
    manual = true
    show(step)
  }
  function show(step) {
    const frame = frames[step]
    const move = frame?.move || m
    const before = step === 'before'
    for (const button of $('steps').children) {
      button.disabled = !m || (button.id === 'reply' && !frames.length)
      button.setAttribute('aria-pressed', button.id === (frame ? 'reply' : step))
    }
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === step))
    const position = move ? new Chess(before ? move.before : move.after) : game
    draw(board, position, move)
    $('san').textContent = frame ? step + 1 + '/' + frames.length + ' · ' + move.san : m?.san || ''
    if (move) arrow(move.from, move.to, '#ffca4c')
    const arrows = before ? [] : (frame?.idea || idea)?.arrows || []
    $('targetKey').hidden = !arrows.length
    for (const [from, to] of arrows) arrow(from, to, '#ff725e')
    $('idea').textContent = !m
      ? 'Esperando la primera jugada…'
      : before
        ? 'Posición anterior · ' + describe(m)
        : frame
          ? frame.text
          : (comment ? 'Jugador · ' + comment + ' ' : '') + idea.text
  }
  for (const button of $('steps').children)
    button.onclick = () => select(button.id === 'reply' ? 0 : button.id)
  show('plan')
  return (step) => {
    if (manual) return false
    show(step)
    return true
  }
}

async function present(text, signal, reading = false) {
  const start = Date.now()
  if (voice && text) {
    const speech = new SpeechSynthesisUtterance(text)
    speech.lang = 'es-MX'
    speechSynthesis.speak(speech)
  }
  const duration = reading ? Math.max(2200, text.split(/\s+/).length * 300) : 0
  while (
    !signal.aborted &&
    (paused ||
      Date.now() - start < Math.max(duration, 1000 * $('delay').value) ||
      (voice && (speechSynthesis.speaking || speechSynthesis.pending)))
  )
    await wait(100)
}
function toggle(state) {
  paused = state
  $('pause').textContent = paused ? '▶  Continuar' : 'Ⅱ  Pausar'
  $('live').textContent = paused
    ? '●  EN PAUSA'
    : roles.every((r) => r.runner === 'local')
      ? '●  DEMO EN VIVO'
      : '●  EN VIVO'
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
async function run(signal) {
  let lines = await analyse()
  while (!signal.aborted) {
    if (paused) {
      await wait(150)
      continue
    }
    const index = game.turn() === 'w' ? 0 : 1,
      player = roles[index],
      fen = game.fen()
    $('status').textContent = names[player.runner] + ' está pensando…'
    let choice
    try {
      if (player.runner === 'local') {
        const candidates = lines.filter((l) => !l.mate && lines[0].value - l.value < 45)
        choice = { san: (candidates[Math.floor(Math.random() * candidates.length)] || lines[0]).move }
      } else choice = await ask(player, { fen }, signal)
      while (paused && !signal.aborted) await wait(150)
      if (signal.aborted) return
      const m = game.move(choice.san)
      render(m)
      $('status').textContent = 'Analizando ' + m.san + '…'
      lines = finished() ? [] : await analyse()
      if (signal.aborted) return
      if (counts.includes(3)) {
        $('score').textContent = '3J'
        $('fill').style.height = index ? '7%' : '93%'
      } else evaluate(lines[0])
      const idea = intention(game, m)
      const reference = variant === 'standard' ? references(m) : ''
      $('reference').textContent = reference
      const engine = variation((lines[0]?.pv || []).map((san) => ({ san })))
      const end = finished()
      let text = describe(m) + ' ' + idea.text,
        warning = '',
        frames = engine,
        directed = false
      if (counts.includes(3)) text += ' ¡Tercer jaque!'
      else if (game.isDraw()) text += ' Tablas.'
      if (roles[2].runner !== 'local' && !end) {
        study(m, idea, choice.texto, engine)
        $('status').textContent = 'El narrador prepara el análisis…'
        try {
          const result = await ask(
            roles[2],
            {
              fen,
              last: m.san,
              score: $('score').textContent,
              history: game.history(),
              pv: engine.map((f) => f.move.san),
            },
            signal,
          )
          if (signal.aborted) return
          text = result.texto
          if (result.linea.length) {
            frames = variation(result.linea)
            directed = true
          }
        } catch {
          warning = 'Narrador no disponible · comentario automático'
        }
      }
      if (signal.aborted) return
      const show = study(m, idea, choice.texto, frames, directed ? names[roles[2].runner] : 'Stockfish')
      if (!directed && engine.length && (roles[2].runner === 'local' || warning))
        text += ' Stockfish sugiere ' + engine[0].move.san + '.'
      const item = document.createElement('article'),
        title = document.createElement('strong')
      title.textContent =
        Math.ceil(game.history().length / 2) + (index ? '… ' : '. ') + m.san + '　·　' + names[player.runner]
      item.append(title, text)
      if (reference) {
        const note = document.createElement('p')
        note.textContent = reference
        item.append(note)
      }
      if (choice.texto) {
        const quote = document.createElement('p')
        quote.textContent = 'Jugador · ' + choice.texto
        item.append(quote)
      }
      $('feed').prepend(item)
      $('feed').scrollTop = 0
      $('status').textContent = end
        ? game.isDraw() && !counts.includes(3)
          ? 'Tablas'
          : 'Ganan las ' + (index ? 'negras' : 'blancas')
        : warning || 'Turno de ' + (index ? 'blancas' : 'negras')
      if (end) {
        $('live').textContent = 'FINAL'
        $('pause').disabled = true
      }
      await present(
        text + (reference.includes('Mundial') ? ' ' + reference.split('\n').at(-1) : ''),
        signal,
        roles[2].runner !== 'local',
      )
      if (end || signal.aborted) return
      if (directed) {
        for (const [i, frame] of frames.entries()) {
          if (signal.aborted || !show(i)) break
          $('status').textContent = 'Variante del narrador · ' + (i + 1) + ' de ' + frames.length
          await present(frame.move.san + '. ' + frame.text, signal, true)
        }
        if (signal.aborted) return
        show('plan')
        $('status').textContent = 'Volvemos a la partida'
        await present('', signal)
      }
    } catch (e) {
      if (signal.aborted) return
      toggle(true)
      $('status').textContent = e.message
    }
  }
}
function start() {
  session?.abort()
  worker?.terminate()
  window.speechSynthesis?.cancel()
  session = new AbortController()
  roles = fields.map((read) => read())
  game = new Chess()
  lastOpening = ''
  variant = $('variant').value
  counts = [0, 0]
  $('checks').hidden = variant !== 'three'
  if (variant === 'three') game.header('Variant', 'Three-check')
  worker = new Worker('/fish.js')
  worker.postMessage('setoption name MultiPV value 3')
  for (const [i, id] of ['white', 'black', 'speaker'].entries()) {
    const { runner, model } = roles[i]
    const label =
      i === 2 && runner === 'local' ? 'Comentario automático' : names[runner] + (model ? ' · ' + model : '')
    $(id).textContent = label
    if (i < 2) game.header(i ? 'Black' : 'White', label)
  }
  $('feed').replaceChildren()
  $('reference').textContent = ''
  $('pause').disabled = false
  toggle(false)
  render()
  study()
  evaluate({ value: 0 })
  run(session.signal).catch((e) => ($('status').textContent = e.message))
}
$('voice').disabled = !window.speechSynthesis
$('voice').textContent = 'Voz apagada'
$('voice').onclick = () => {
  voice = !voice
  speechSynthesis.cancel()
  $('voice').textContent = voice ? 'Voz activa' : 'Voz apagada'
}
$('pause').onclick = () => toggle(!paused)
$('setup').onclick = () => {
  toggle(true)
  dialog.showModal()
}
$('cancel').onclick = () => dialog.close()
document.querySelector('form').onsubmit = (e) => {
  e.preventDefault()
  dialog.close()
  start()
}
start()
