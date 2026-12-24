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
