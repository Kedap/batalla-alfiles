const pieces = { p: 'peón', r: 'torre', k: 'rey', q: 'dama', n: 'caballo', b: 'alfil' }
export function describe(m) {
  const side = m.color === 'w' ? 'Las blancas' : 'Las negras'
  if (m.isKingsideCastle() || m.isQueensideCastle())
    return side + ' enrocan ' + (m.isKingsideCastle() ? 'corto' : 'largo') + '.'
  return (
    side +
    ' mueven su ' +
    pieces[m.piece] +
    ' de ' +
    m.from +
    ' a ' +
    m.to +
    (m.captured ? ' y capturan ' + pieces[m.captured] : '') +
    (m.promotion ? ' y coronan en ' + pieces[m.promotion] : '') +
    '.'
  )
}

export function intention(game, m) {
  const all = game.board().flat().filter(Boolean)
  const allied = (p) => p.color === m.color
  const opponent = game.turn()
  if (m.isKingsideCastle() || m.isQueensideCastle()) {
    const short = m.isKingsideCastle(),
      rank = m.to[1],
      front = m.color === 'w' ? 2 : 7
    const rook = (short ? 'f' : 'd') + rank,
      from = (short ? 'h' : 'a') + rank
    const shield = [...(short ? 'fgh' : 'bcd')]
      .map((f) => f + front)
      .filter((s) => {
        const p = game.get(s)
        return p?.type === 'p' && allied(p)
      })
    const cover = shield.length
      ? 'Tiene peones en ' + shield.join(', ') + ' como escudo.'
      : 'Le faltan los peones de cobertura en su fila original.'
    const file = all.filter((p) => p.type === 'p' && p.square[0] === rook[0])
    const lane = file.length
      ? file.some(allied)
        ? 'Para aprovechar la columna tendrá que despejar su propio peón.'
        : 'La columna está semiabierta para esa torre.'
      : 'La torre ocupa una columna abierta.'
    const exposed = all.some((p) => allied(p) && p.type === 'p' && p.square[0] === 'e')
      ? ''
      : ' La columna e ya no tiene un peón propio que lo proteja.'
    return {
      arrows: [[from, rook]],
      text:
        'El rey sale del centro hacia ' +
        m.to +
        '.' +
        exposed +
        ' ' +
        cover +
        ' La torre pasa de ' +
        from +
        ' a ' +
        rook +
        '. ' +
        lane,
    }
  }
  const controls = (s) => game.attackers(s, m.color).includes(m.to)
  const targets = all.filter((p) => !allied(p) && controls(p.square))
  targets.sort((a, b) => 'kqrbnp'.indexOf(a.type) - 'kqrbnp'.indexOf(b.type))
  const arrows = [],
    facts = []
  if ('nb'.includes(m.piece) && m.from[1] === (m.color === 'w' ? '1' : '8'))
    facts.push('Desarrolla el ' + pieces[m.piece] + ' desde la última fila.')
  if (targets.length) {
    const list = targets.slice(0, 3).map((p) => {
      arrows.push([m.to, p.square])
      return pieces[p.type] + ' en ' + p.square
    })
    facts.push('Desde ' + m.to + ' ataca ' + list.join(' y ') + '.')
    const target = targets[0]
    if (target.type === 'q' && m.piece !== 'q')
      facts.push('La amenaza sobre la dama puede ganar un tiempo si obliga a retirarla.')
    if (m.piece === 'p' && 'nb'.includes(target.type))
      facts.push('El peón busca expulsar una pieza de mayor valor.')
    const support = game.attackers(target.square, m.color).filter((s) => s !== m.to)
    const guards = game.attackers(target.square, opponent)
    if (support.length) facts.push('También apunta a ' + target.square + ' desde ' + support.join(', ') + '.')
    if (target.type !== 'k' && guards.length)
      facts.push('La defensa de ' + target.square + ' viene de ' + guards.join(', ') + '.')
  }
  const center = ['e4', 'd4', 'e5', 'd5'].filter((s) => controls(s) && !targets.some((p) => p.square === s))
  if (center.length) {
    facts.push('Controla ' + center.join(' y ') + ' en el centro.')
    if (!arrows.length) arrows.push(...center.map((s) => [m.to, s]))
  }
  const pressure = game.attackers(m.to, opponent)
  if (m.captured && pressure.length) {
    const recaptures = game.moves({ verbose: true }).filter((r) => r.to === m.to)
    if (recaptures.length)
      facts.push('Se puede recuperar en ' + m.to + ' con ' + recaptures.map((r) => r.san).join(' o ') + '.')
  }
  const defenders = game.attackers(m.to, m.color)
  if (!m.captured && pressure.length && m.piece !== 'k')
    facts.push(
      'En ' +
        m.to +
        ' recibe presión desde ' +
        pressure.join(', ') +
        (defenders.length ? ' y apoyo desde ' + defenders.join(', ') : ' y queda sin defensa directa') +
        '.',
    )
  if (!arrows.length) {
    const ally = all.find((p) => allied(p) && p.type !== 'k' && controls(p.square))
    if (ally) {
      arrows.push([m.to, ally.square])
      facts.push('Defiende ' + ally.square + ' (' + pieces[ally.type] + ').')
    }
  }
  if (game.isCheckmate()) facts.push('¡Jaque mate!')
  else if (game.inCheck()) facts.push('El rival debe atender el jaque.')
  return { arrows, text: facts.join(' ') || 'Deja libre ' + m.from + ' y ocupa ' + m.to + '.' }
}
