// Usa los TSV de lichess-org/chess-openings y los PGN WorldChamp de PGN Mentor.
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
const openings = {},
  examples = {}
const read = (id) => readFileSync(process.argv[2] + id, 'utf8').replaceAll('\r', '')
const key = (fen) => fen.split(' ').slice(0, 4).join(' ')
for (const letter of 'abcde') {
  for (const row of read(letter + '.tsv')
    .trim()
    .split('\n')
    .slice(1)) {
    const [eco, name, pgn] = row.split('\t')
    const g = new Chess()
    g.loadPgn(pgn)
    openings[key(g.fen())] = eco + ' · ' + name
  }
}
for (const year of [1972, 1985, 1990, 2000, 2013, 2018, 2021, 2023, 2024]) {
  for (const pgn of read(year + '.pgn')
    .trim()
    .split(/\n+(?=\[Event )/)) {
    const g = new Chess()
    g.loadPgn(pgn)
    const { White, Black, Round } = g.getHeaders()
    for (const m of g.history({ verbose: true }).slice(0, 40)) {
      examples[key(m.before) + ' ' + m.san] ??=
        White.split(',')[0] + ' – ' + Black.split(',')[0] + ', Mundial de ' + year + ', ronda ' + Round
    }
  }
}
console.log(Object.keys(openings).length, Object.keys(examples).length)
writeFileSync('book.json', JSON.stringify({ openings, examples }))
