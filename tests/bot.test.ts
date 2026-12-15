import { expect, test } from 'claude-code/testing'
import { chooseMove, makeBotProfile, searchBudget, thinkTime } from '../hooks/bot.ts'
import { replay } from '../hooks/chess.ts'

// A real game the stand-in played (and resigned) in a 5-minute game.
const GAME = ['e2e4', 'e7e5', 'd1f3', 'h7h5', 'f1c4', 'g8h6', 'h2h3', 'b8c6', 'g1e2', 'd8h4', 'e1g1', 'd7d6', 'b2b3', 'f8e7', 'c1b2', 'e8f8', 'd2d4', 'c6d4', 'b2d4', 'e5d4', 'e2d4', 'c8d7', 'f3g3', 'h4e4', 'd4f3', 'e4c2', 'b1a3', 'c2g6', 'a3b5', 'g6g3', 'f2g3', 'd7b5', 'c4b5', 'f8g8', 'f1e1', 'e7f6']

test('the search never holds the thread past its budget, at any strength', () => {
  // It runs on the mod's only thread: while it thinks nothing else moves.
  for (const rating of [800, 1200, 1600, 2100]) {
    const bot = { ...makeBotProfile(rating), rating }
    for (const n of [5, 13, 21, 29, 35]) {
      const pos = replay(GAME.slice(0, n)).pos
      const t = Date.now()
      expect(chooseMove(pos, bot, Math.random, searchBudget(5))).not.toBe(null)
      expect(Date.now() - t).toBeLessThan(searchBudget(5) + 150)
    }
  }
})

test('held to its budget the stand-in still takes a hanging queen and mates in one', () => {
  const bot = { nick: 'x', rating: 1150, style: 'solid' as const }
  const half = () => 0.5
  // 1. e4 d5 2. Qg4?? : the bishop takes it.
  expect(chooseMove(replay(['e2e4', 'd7d5', 'd1g4']).pos, bot, half, searchBudget(1))!.uci).toBe('c8g4')
  // Fool's mate, from the other side: 1. f3 e5 2. g4 Qh4#.
  expect(chooseMove(replay(['f2f3', 'e7e5', 'g2g4']).pos, bot, half, searchBudget(1))!.uci).toBe('d8h4')
})

test('the stand-in answers at a blitz pace, quicker in a 1-minute game', () => {
  const avg = (tc: number) => {
    let sum = 0
    for (let i = 0; i < 400; i++) sum += thinkTime(20 + (i % 20), 30, Math.random, tc)
    return sum / 400
  }
  // A person's pace, not a machine's: a few seconds in the middlegame.
  expect(avg(5)).toBeGreaterThan(2500)
  expect(avg(5)).toBeLessThan(5500)
  expect(avg(1)).toBeLessThan(avg(5))
  expect(avg(10)).toBeGreaterThan(avg(5))
  // The opening goes by in one to two and a half seconds.
  expect(thinkTime(2, 20, () => 0.99, 5)).toBeLessThan(2600)
  expect(thinkTime(2, 20, () => 0, 5)).toBeGreaterThan(700)
  // A recapture comes quickly.
  expect(thinkTime(30, 30, () => 0.99, 5, true)).toBeLessThan(1300)
})
