// Ignore move counters, but keep the turn, castling rights and en passant square.
function key(move) {
  return move.before.split(' ').slice(0, 4).join(' ') + ' ' + move.san
}

export function commentary() {
  const shown = new Map()
  const recent = []
  const themes = []
  const seen = (move) => shown.get(key(move))
  return {
    seen,
    context(move) {
      return { recent, themes, predicted: seen(move) }
    },
    record(move, text, theme) {
      const turn = move.before.split(' ')[5] + (move.color === 'w' ? '. ' : '… ') + move.san
      recent.push({ turn, text: text.slice(0, 550), line: [] })
      if (recent.length > 4) recent.shift()
      if (theme && !themes.some((entry) => entry.theme === theme)) {
        themes.push({ turn, theme: theme.slice(0, 140) })
        // Keep the opening plans available for a callback in the endgame.
        if (themes.length > 10) themes.splice(3, 1)
      }
    },
    remember(frame) {
      const entry = recent.at(-1)
      const step = { san: frame.move.san, text: frame.text.slice(0, 140) }
      entry.line.push(step)
      shown.set(key(frame.move), { turn: entry.turn, ...step })
    },
  }
}

// A diagram may illustrate a future diagonal, not just an immediately legal move.
export function arrowsFor(marks, sentence) {
  if (!Array.isArray(marks)) return []
  return marks
    .filter(
      (mark) =>
        mark &&
        (sentence === undefined || mark.frase === sentence) &&
        typeof mark.desde === 'string' &&
        typeof mark.hasta === 'string' &&
        /^[a-h][1-8]$/.test(mark.desde) &&
        /^[a-h][1-8]$/.test(mark.hasta) &&
        mark.desde !== mark.hasta,
    )
    .slice(0, sentence === undefined ? 12 : 4)
}

// A prediction is current only if the moves leading to it were actually played.
export function perspectives(players, engines, fen) {
  const plans = players.filter(Boolean).map(({ name, move, text, frames }) => {
    const start = frames.findIndex((f) => f.move.before === fen)
    return {
      nombre: name,
      color: move.color === 'w' ? 'blancas' : 'negras',
      tras: move.before.split(' ')[5] + (move.color === 'w' ? '. ' : '… ') + move.san,
      objetivo: text,
      vigente: move.after === fen || start >= 0,
      linea: frames
        .slice(start < 0 ? 0 : start)
        .map((f) => ({ san: f.move.san, idea: f.text.slice(0, 160) })),
    }
  })
  const sources = [...players.filter(Boolean), ...engines]
  return {
    plans,
    matches(move) {
      return sources.filter((s) => s.frames.some((f) => key(f.move) === key(move))).map((s) => s.name)
    },
  }
}

export function engineScore(line, turn) {
  const value = line.value * (turn === 'w' ? 1 : -1)
  return line.mate ? (value < 0 ? '-M' : 'M') + Math.abs(value) : value / 100
}

// If the first reply blocks a line and attacks its origin, show that return threat.
export function counterArrows(marks, reply) {
  if (!reply) return marks
  const arrows = arrowsFor(marks)
  const { from, to } = reply.move
  const arrival = arrows.find((a) => a.desde === from && a.hasta === to)
  if (!arrival) return marks
  const result = [...arrows]
  for (const [source, target] of reply.idea.arrows) {
    if (source !== to || !arrows.some((a) => a.desde === target && a.frase < arrival.frase)) continue
    if (!arrows.some((a) => a.desde === to && a.hasta === target))
      result.push({ frase: arrival.frase, desde: to, hasta: target })
  }
  return result
}
