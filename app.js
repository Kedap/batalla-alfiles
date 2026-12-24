import { commentary, arrowsFor, counterArrows, perspectives, engineScore } from '/narration.js'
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
 <input aria-label="Modelo ${title}" placeholder="Modelo" maxlength="96" pattern="[A-Za-z0-9_.:\\/ \\-]*">
 <select aria-label="Estilo ${title}"><option>Didáctico</option><option>Agresivo</option><option>Posicional</option><option>Irónico</option></select>
 <select aria-label="Esfuerzo ${title}"><option value="">Esfuerzo automático</option><option>low</option><option>medium</option><option>high</option><option>xhigh</option></select>`
  $('roles').append(box)
  const [runner, model, style, effort] = box.querySelectorAll('select,input')
  if (i === 2) {
    style.innerHTML = $('personality').innerHTML
    style.setAttribute('aria-label', 'Perfil del narrador')
  }
  runner.onchange = () => {
    model.disabled = style.disabled = runner.value === 'local'
    effort.disabled = !['codex', 'claude'].includes(runner.value)
  }
  runner.onchange()
  return () => ({
    runner: runner.value,
    model: model.disabled ? '' : model.value.trim(),
    style: style.value,
    effort: effort.disabled ? '' : effort.value,
  })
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
function arrow(from, to, color, kind = '') {
  const point = (s) => [s.charCodeAt(0) - 96.5, 8.5 - Number(s[1])]
  const [x, y] = point(from),
    [u, v] = point(to)
  const angle = (Math.atan2(v - y, u - x) * 180) / Math.PI
  const length = Math.hypot(v - y, u - x) - 0.12
  $('diagram').insertAdjacentHTML(
    'beforeend',
    `<svg class="${kind}" viewBox="0 0 8 8" aria-hidden="true">
 <path transform="translate(${x} ${y}) rotate(${angle})" fill="${color}" stroke="#202438" stroke-width=".035"
 d="M0 -.09 H${length - 0.38} v-.18 L${length} 0 l-.38 .27 v-.18 H0Z"/></svg>`,
  )
}
let memory, lastOpening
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
    frames.push({ move, idea, marks: step.flechas, text: step.texto || describe(move) + ' ' + idea.text })
  }
  return frames
}

function illustrate(marks, sentence) {
  const diagram = $('diagram')
  diagram.querySelectorAll('.hypothesis').forEach((el) => el.remove())
  const arrows = arrowsFor(marks, sentence)
  for (const button of $('phrases').children)
    button.setAttribute('aria-pressed', Number(button.value) === sentence)
  $('planKey').hidden = !arrows.length
  diagram.classList.toggle('illustrated', !!arrows.length)
  $('targetKey').hidden = !!arrows.length || !diagram.querySelector('.target')
  for (const { desde, hasta } of arrows) arrow(desde, hasta, '#70f5e3', 'hypothesis')
}

const tabs = Array.from($('views').children)
let views, selected, advance
function modelName(i) {
  const { runner, model } = roles[i]
  if (runner === 'local') return i === 2 ? 'Comentario automático' : 'Stockfish'
  return (
    model
      .replace(
        /^claude-(opus|sonnet|haiku)-(\d+)-(\d+)$/i,
        (_, family, major, minor) => family[0].toUpperCase() + family.slice(1) + ' ' + major + '.' + minor,
      )
      .replace(/^gpt-/, 'GPT-') || names[runner]
  )
}

function selectView(i) {
  if (currentParts.some((part) => $('idea').contains(part))) stopVoice()
  selected = i
  tabs.forEach((button, j) => button.setAttribute('aria-pressed', i === j))
  const view = views[i]
  const { move, frames = [], marks, text } = view || {}
  const role = i === 3 ? 'Stockfish' : modelName(i === 0 ? 2 : i - 1)
  const origin = move ? move.before.split(' ')[5] + (move.color === 'w' ? '. ' : '… ') + move.san : ''
  $('viewTitle').textContent = role + (origin ? ' · Tras ' + origin : '')
  const idea = move && { ...view.idea, text: text || view.idea.text }
  advance = study(move, idea, marks, frames, role)
  if (!view) $('idea').textContent = 'Todavía no hay un plan de este jugador.'
  if (view && (i === 1 || i === 2) && !frames.length) $('idea').textContent += ' Sin continuación prevista.'
}
tabs.forEach((button, i) => (button.onclick = () => selectView(i)))

function compare(move) {
  const panel = $('comparison')
  const title = document.createElement('strong')
  title.textContent = 'Se jugó ' + move.san
  panel.replaceChildren(title)
  const forecasts = []
  views.forEach((view, i) => {
    const expected = view?.frames.find((f) => f.move.before === move.before)?.move
    if (!expected) return
    const source = tabs[i].textContent
    const match = expected.san === move.san
    forecasts.push({ source, expected: expected.san, match })
    const row = document.createElement('div'),
      detail = document.createElement('span')
    detail.textContent = match ? '✓ ' + expected.san : 'Esperaba ' + expected.san
    if (match) detail.className = 'match'
    row.append(source, detail)
    panel.append(row)
  })
  panel.hidden = !forecasts.length
  return forecasts
}

function study(m, idea, marks, frames = [], source = 'Stockfish') {
  const board = $('diagram')
  const buttons = frames.map(({ move }, i) => {
    const button = document.createElement('button')
    button.textContent = move.before.split(' ')[5] + (move.color === 'w' ? '. ' : '… ') + move.san
    if (memory.seen(move)) {
      button.className = 'reviewed'
      button.title = 'Ya explicado en ' + memory.seen(move).turn
    }
    button.onclick = () => select(i)
    return button
  })
  $('line').replaceChildren(...buttons)
  $('variation').hidden = !frames.length
  $('source').textContent =
    'Variante de ' + source + (buttons.some((b) => b.classList.contains('reviewed')) ? ' · ✓ ya visto' : '')
  let manual = false
  function select(step) {
    if (currentParts.some((part) => $('idea').contains(part))) stopVoice()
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
    for (const [from, to] of arrows) arrow(from, to, '#ff725e', 'target')
    const annotations = before ? [] : frame ? frame.marks : marks
    const groups = [
      ...new Set(
        arrowsFor(annotations)
          .map((a) => a.frase)
          .filter(Number.isInteger),
      ),
    ]
    $('phrases').replaceChildren()
    if (groups.length > 1)
      for (const group of groups) {
        const button = document.createElement('button')
        button.value = group
        button.textContent = arrowsFor(annotations, group)
          .map((a) => a.desde + '→' + a.hasta)
          .join(' · ')
        button.onclick = () => illustrate(annotations, group)
        $('phrases').append(button)
      }
    illustrate(annotations, groups.length > 1 ? groups[0] : undefined)
    $('attribution').textContent = frame?.attribution || ''
    $('idea').textContent = !m
      ? 'Esperando la primera jugada…'
      : before
        ? 'Posición anterior · ' + describe(m)
        : frame
          ? frame.text
          : idea.text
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

const audio = new Audio()
const sentences = new Intl.Segmenter('es', { granularity: 'sentence' })
let currentParts = []
let speaking

function clearHighlight() {
  document.querySelector('.spoken')?.classList.remove('spoken')
}
function highlight(part) {
  clearHighlight()
  if (!part.isConnected) return
  part.classList.add('spoken')
  if (selected === 0 && part.boardMove === $('san').textContent) illustrate(part.marks, part.sentence)
  const feed = $('feed')
  if (feed.contains(part)) {
    const rect = part.getBoundingClientRect()
    const bounds = feed.getBoundingClientRect()
    if (rect.bottom > bounds.bottom || rect.top < bounds.top) feed.scrollTop += rect.top - bounds.top - 8
  }
}
function stopVoice() {
  speaking?.abort()
  speaking = null
  clearHighlight()
  window.speechSynthesis?.cancel()
  audio.pause()
  URL.revokeObjectURL(audio.src)
  audio.removeAttribute('src')
}

async function synthesize(part, signal) {
  for (const backoff of [0, 700, 1700, 3000]) {
    if (backoff) await wait(backoff)
    if (signal.aborted) return
    try {
      const res = await fetch('/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: part.textContent }),
        signal,
      })
      if (res.ok) return await res.blob()
      if (res.status < 500) return
    } catch {
      if (signal.aborted) return
    }
    $('voice').textContent = 'Reconectando voz…'
  }
}

async function speak(parts) {
  stopVoice()
  const job = new AbortController()
  speaking = job
  const { signal } = job
  let next = synthesize(parts[0], signal)
  for (const [i, part] of parts.entries()) {
    const blob = await next
    if (signal.aborted) return
    if (parts[i + 1]) next = synthesize(parts[i + 1], signal)
    const ok = await new Promise((resolve) => {
      const start = () => {
        if (signal.aborted) return
        voice = true
        $('voice').textContent = 'Voz activa'
        highlight(part)
      }
      const failed = () => resolve(false)
      signal.addEventListener('abort', failed, { once: true })
      if (blob) {
        URL.revokeObjectURL(audio.src)
        audio.src = URL.createObjectURL(blob)
        audio.onplaying = start
        audio.onended = () => resolve(true)
        audio.onerror = failed
        audio.play().catch(failed)
      } else if (window.speechSynthesis) {
        const speech = new SpeechSynthesisUtterance(part.textContent)
        speech.lang = 'es-MX'
        speech.onstart = start
        speech.onend = () => resolve(true)
        speech.onerror = failed
        speechSynthesis.speak(speech)
      } else failed()
    })
    if (signal.aborted) return
    clearHighlight()
    if (!ok) {
      voice = 'retry'
      $('voice').textContent = 'Sin audio · Reintentar'
      job.abort()
      break
    }
  }
  speaking = null
}

async function present(target, signal, reading = false, marks, focus) {
  const start = Date.now()
  const text = target?.textContent || ''
  currentParts = Array.from(sentences.segment(text), ({ segment }, i) => {
    const span = document.createElement('span')
    span.textContent = segment
    span.boardMove = $('san').textContent
    span.marks = marks
    span.sentence = i + 1
    return span
  })
  target?.replaceChildren(...currentParts)
  if (voice && text) speak(currentParts)
  const delay = reading ? Math.max(1200, text.split(/\s+/).length * 310) : 0
  const minimum = focus === 'rutina' ? 3000 : focus === 'prevista' ? 5000 : 0
  while (
    !signal.aborted &&
    (paused ||
      speaking ||
      Date.now() - start < (target === $('idea') ? delay : Math.max(delay, minimum, 1000 * $('delay').value)))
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
    currentParts = []
    $('status').textContent = names[player.runner] + ' está pensando…'
    let choice
    try {
      if (player.runner === 'local') {
        const candidates = lines.filter((l) => !l.mate && lines[0].value - l.value < 45)
        const chosen = candidates[Math.floor(Math.random() * candidates.length)] || lines[0]
        choice = { san: chosen.move, linea: chosen.pv.slice(1).map((san) => ({ san })) }
      } else choice = await ask(player, { fen }, signal)
      while (paused && !signal.aborted) await wait(150)
      if (signal.aborted) return
      const before = engineScore(lines[0], game.turn())
      const m = game.move(choice.san)
      const comparacion = compare(m)
      render(m)
      $('playerPlan').hidden = !choice.texto
      $('playerPlan').textContent = choice.texto ? modelName(index) + ' · ' + choice.texto : ''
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
      const engines = lines.map((line, i) => ({
        name: i === 0 ? 'Stockfish' : 'Stockfish · opción ' + (i + 1),
        score: engineScore(line, game.turn()),
        frames: variation(line.pv.map((san) => ({ san }))),
      }))
      const engine = engines[0]?.frames || []
      const end = finished()
      views[index + 1] = {
        name: modelName(index) + (index ? ' (negras)' : ' (blancas)'),
        move: m,
        idea,
        text: choice.texto,
        frames: end ? [] : variation(choice.linea || []),
      }
      views[3] = {
        move: m,
        idea,
        frames: engine,
        text: engine.length
          ? 'Stockfish propone ' + engine[0].move.san + ' desde la posición actual.'
          : idea.text,
      }
      views[0] = { move: m, idea, frames: [], text: 'Preparando el comentario…' }
      selectView(selected)
      let text = describe(m) + ' ' + idea.text,
        focus = '',
        theme = '',
        marks,
        warning = '',
        frames = [],
        directed = false
      if (counts.includes(3)) text += ' ¡Tercer jaque!'
      else if (game.isDraw()) text += ' Tablas.'
      if (roles[2].runner !== 'local' && !end) {
        const insights = perspectives(views.slice(1, 3), engines, game.fen())
        $('status').textContent = 'El narrador contrasta los planes…'
        try {
          const result = await ask(
            { ...roles[2], style: $('personality').value },
            {
              fen,
              last: m.san,
              score: $('score').textContent,
              history: game.history(),
              memory: {
                comparacion,
                planes: insights.plans,
                motor: {
                  antes: before,
                  despues: engines.map((e) => ({
                    evaluacion: e.score,
                    linea: e.frames.map((f) => f.move.san),
                  })),
                },
                ...memory.context(m),
              },
              pv: engine.map((f) => f.move.san),
            },
            signal,
          )
          if (signal.aborted) return
          focus = result.enfoque || ''
          text = result.texto
          theme = result.tema
          marks = result.flechas
          if (result.linea.length) {
            frames = variation(result.linea)
            for (const frame of frames) {
              const matches = insights.matches(frame.move)
              frame.attribution = matches.length
                ? 'Coincide con ' + matches.join(' · ')
                : 'Propuesta de ' + modelName(2)
            }
            marks = counterArrows(marks, frames[0])
            directed = frames.length > 0
          }
        } catch {
          warning = 'Narrador no disponible · comentario automático'
        }
      }
      if (signal.aborted) return
      if (!directed && engine.length && (roles[2].runner === 'local' || warning))
        text += ' Stockfish sugiere ' + engine[0].move.san + '.'
      views[0] = { move: m, idea, marks, frames, text: text || 'Sin comentario en este turno.' }
      if (selected === 0) selectView(0)
      const item = document.createElement('article'),
        title = document.createElement('strong')
      title.textContent =
        Math.ceil(game.history().length / 2) + (index ? '… ' : '. ') + m.san + '　·　' + modelName(index)
      if (focus) title.textContent += ' · ' + focus
      const predicted = memory.seen(m)
      if (predicted) title.textContent += ' · Ya visto en ' + predicted.turn
      const narration = document.createElement('div')
      narration.textContent = text
      item.append(title, narration)
      if (text) memory.record(m, text, theme)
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
      if (focus === 'silencio') {
        await wait(Math.min(3000, 1000 * $('delay').value))
        continue
      }
      await present(narration, signal, roles[2].runner !== 'local', marks, focus)
      if (end || signal.aborted) return
      if (directed && selected === 0) {
        for (const [i, frame] of frames.entries()) {
          if (memory.seen(frame.move)) continue
          if (signal.aborted || selected !== 0 || !advance(i)) break
          $('status').textContent = 'Variante del narrador · ' + (i + 1) + ' de ' + frames.length
          await present($('idea'), signal, true, frame.marks)
          if (signal.aborted) return
          if (selected === 0) memory.remember(frame)
        }
        if (selected === 0) advance('plan')
        currentParts = []
        $('status').textContent = 'Volvemos a la partida'
        await wait(600)
      }
    } catch (e) {
      if (signal.aborted) return
      toggle(true)
      $('status').textContent = e.message
    }
  }
}
function start(position = new Chess()) {
  session?.abort()
  worker?.terminate()
  stopVoice()
  currentParts = []
  memory = commentary()
  session = new AbortController()
  roles = fields.map((read) => read())
  game = position
  lastOpening = ''
  variant = $('variant').value
  counts = [0, 0]
  $('checks').hidden = variant !== 'three'
  if (variant === 'three') game.header('Variant', 'Three-check')
  $('profile').hidden = roles[2].runner === 'local'
  if (!$('profile').hidden) {
    personality.value = roles[2].style
    personality.onchange()
  }
  worker = new Worker('/fish.js')
  worker.postMessage('setoption name MultiPV value 3')
  for (const [i, id] of ['white', 'black', 'speaker'].entries()) {
    const { runner, model, effort } = roles[i]
    const label = i === 2 ? modelName(2) : [names[runner], model, effort].filter(Boolean).join(' · ')
    $(id).textContent = label
    if (i < 2) game.header(i ? 'Black' : 'White', label)
  }
  $('playerPlan').hidden = true
  $('feed').replaceChildren()
  $('reference').textContent = ''
  $('pause').disabled = false
  toggle(false)
  const last = game.history({ verbose: true }).at(-1)
  render(last)
  if (last) $('reference').textContent = references(last)
  $('comparison').hidden = true
  for (const i of [0, 1]) {
    const name = roles[i].runner === 'local' ? '' : names[roles[i].runner].replace(' Code', '')
    tabs[i + 1].textContent = [i ? 'Negras' : 'Blancas', name].filter(Boolean).join(' · ')
  }
  const initial = { move: last, idea: last && intention(game, last), frames: [] }
  views = [initial, null, null, initial]
  selectView(roles[2].runner === 'local' ? 3 : 0)
  evaluate({ value: 0 })
  run(session.signal).catch((e) => ($('status').textContent = e.message))
}
const personality = $('personality')
const savedStyle = localStorage.getItem('narratorStyle')
if (Array.from(personality.options).some((o) => o.value === savedStyle)) personality.value = savedStyle
personality.onchange = () => localStorage.setItem('narratorStyle', personality.value)
$('voice').textContent = 'Voz apagada'
$('voice').onclick = () => {
  voice = voice !== true
  if (voice) speak(currentParts.length ? currentParts : [document.createTextNode('Voz activada.')])
  else stopVoice()
  $('voice').textContent = voice ? 'Voz activa' : 'Voz apagada'
}
$('pause').onclick = () => toggle(!paused)
$('setup').onclick = () => {
  toggle(true)
  dialog.querySelector('[aria-label="Perfil del narrador"]').value = personality.value
  dialog.showModal()
}
$('resume').oninput = () => $('resume').setCustomValidity('')
$('variant').onchange = () => {
  $('resumeLabel').hidden = $('resume').disabled = $('variant').value !== 'standard'
}
$('cancel').onclick = () => dialog.close()
document.querySelector('form').onsubmit = (e) => {
  e.preventDefault()
  const position = new Chess()
  if ($('variant').value === 'standard') {
    try {
      for (const san of $('resume').value.trim().split(/\s+/).filter(Boolean)) {
        position.move(san, { strict: true })
        if (position.isGameOver()) throw Error()
      }
    } catch {
      $('resume').setCustomValidity('Usa jugadas legales en SAN, sin números, de una partida en curso.')
      return $('resume').reportValidity()
    }
  }
  dialog.close()
  $('resume').value = ''
  start(position)
}
start()
