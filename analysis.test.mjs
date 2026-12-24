import { Chess } from 'chess.js'
import assert from 'node:assert/strict'
import { intention } from './analysis.js'
import book from './book.json' with { type: 'json' }

const game = new Chess()
const first = game.move('d4')
assert.match(book.examples[first.before.split(' ').slice(0, 4).join(' ') + ' d4'], /Spassky.*Fischer.*1972/)
for (const san of 'Nf6 Nc3 e6 Bg5 c5 Nf3'.split(' ')) game.move(san)
const capture = intention(game, game.move('cxd4'))
assert.match(capture.text, /Qxd4/)
assert.match(capture.text, /Nxd4/)
assert.deepEqual(capture.arrows, [['d4', 'c3']])
game.move('Qxd4')
assert.match(intention(game, game.move('Nc6')).text, /dama/)
const castle = intention(game, game.move('O-O-O'))
assert.deepEqual(castle.arrows, [['a1', 'd1']])
assert.match(castle.text, /b2, c2/)

import { commentary } from './narration.js'
const memory = commentary()
memory.record(first, 'Gana espacio.', 'Presión sobre el centro')
const position = new Chess(first.after)
const expected = position.move('Nf6')
memory.remember({ move: expected, text: 'Ataca e4.' })
assert.equal(memory.context(expected).predicted.text, 'Ataca e4.')
assert.equal(memory.context(expected).recent[0].line[0].san, 'Nf6')
const other = new Chess()
other.move('e4')
assert.equal(memory.seen(other.move('Nf6')), undefined)
for (let i = 0; i < 18; i++) memory.record(expected, 'Comentario ' + i, 'Idea ' + i)
assert.equal(memory.context(expected).recent.length, 4)
assert.equal(memory.context(expected).themes[0].theme, 'Presión sobre el centro')
assert.equal(commentary().seen(expected), undefined)

import { arrowsFor } from './narration.js'
const route = [
  { frase: 1, desde: 'f8', hasta: 'g7' },
  { frase: 2, desde: 'g7', hasta: 'd4' },
  { frase: 1, desde: 'x0', hasta: 'd1' },
]
assert.deepEqual(arrowsFor(route, 1), [route[0]])
assert.deepEqual(arrowsFor(route, 2), [route[1]])

import { perspectives, engineScore } from './narration.js'
const followup = position.move('c4')
const plan = {
  name: 'Sol',
  move: first,
  text: 'Centro',
  frames: [
    { move: expected, text: 'Desarrollo' },
    { move: followup, text: 'Espacio' },
  ],
}
const engine = { name: 'Stockfish', frames: [{ move: followup }] }
const context = perspectives([plan, null], [engine], expected.after)
assert.deepEqual(context.plans[0].linea, [{ san: 'c4', idea: 'Espacio' }])
assert.equal(context.plans[0].vigente, true)
assert.deepEqual(context.matches(followup), ['Sol', 'Stockfish'])
const deviation = new Chess(first.after).move('d5')
assert.equal(perspectives([plan], [], deviation.after).plans[0].vigente, false)
assert.deepEqual(context.matches(deviation), [])
assert.equal(engineScore({ value: 75 }, 'b'), -0.75)
assert.equal(engineScore({ value: -2, mate: true }, 'b'), 'M2')

import { counterArrows } from './narration.js'
const sicilian = new Chess()
for (const san of 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7 g4 b5 Bxf6 Nxf6 e5'.split(
  ' ',
))
  sicilian.move(san)
assert(sicilian.attackers('a8', 'w').includes('f3'))
assert(sicilian.attackers('f6', 'w').includes('e5'))
const bishop = sicilian.move('Bb7')
const annotated = counterArrows(
  [
    { frase: 1, desde: 'e5', hasta: 'f6' },
    { frase: 1, desde: 'f3', hasta: 'a8' },
    { frase: 2, desde: 'c8', hasta: 'b7' },
  ],
  { move: bishop, idea: intention(sicilian, bishop) },
)
assert.deepEqual(
  arrowsFor(annotated, 2).map((a) => a.hasta),
  ['b7', 'f3'],
)
sicilian.move('Qg3')
assert(sicilian.attackers('h1', 'b').includes('b7'))
