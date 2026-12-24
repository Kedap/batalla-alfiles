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
    .slice(0, 3)
}
