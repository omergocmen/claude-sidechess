import { expect, test } from 'claude-code/testing'
import { setLang } from '../hooks/i18n.ts'
import { fitNick, makeAccountCode, nickProblem, readAccountCode } from '../hooks/account.ts'

test('nicks follow the leaderboard rule: 3 to 16 letters, digits, _ . -', () => {
  setLang('tr')
  expect(nickProblem('Ayşe_ş.G')).toBe(null)
  expect(nickProblem('  selin-06 ')).toBe(null)
  expect(nickProblem('ab')).toContain('en az 3')
  expect(nickProblem('x'.repeat(17))).toContain('en fazla 16')
  expect(nickProblem('iki kelime')).toContain('boşluk')
  expect(nickProblem('<script>')).not.toBe(null)
})

test('an account code carries the whole account, and nothing else reads as one', () => {
  const a = { uid: 'abcd1234efgh5678ijkl9012', secret: 'q1w2e3r4t5y6u7i8o9p0a1s2d3f4', nick: 'Ayşe_ş', rating: 1347, games: 52, wins: 30, losses: 18, draws: 4 }
  const code = makeAccountCode(a)
  expect(code.startsWith('SC1-')).toBe(true)
  expect(readAccountCode(code)).toEqual(a)
  // Pasted with a line break or spaces around it: still read.
  expect(readAccountCode(`  ${code.slice(0, 20)}\n${code.slice(20)} `)).toEqual(a)
  // Cut short, a character changed, another prefix, plain text: refused.
  expect(readAccountCode(code.slice(0, -3))).toBe(null)
  const i = 12
  const changed = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1)
  expect(readAccountCode(changed)).toBe(null)
  expect(readAccountCode(code.replace('SC1-', 'SC2-'))).toBe(null)
  expect(readAccountCode('merhaba')).toBe(null)
  expect(readAccountCode('')).toBe(null)
})

test('a nick from before the rule still travels, made to fit it', () => {
  for (const old of ['ab', 'iki kelime adım', 'x'.repeat(20), 'a', '']) {
    expect(nickProblem(fitNick(old))).toBe(null)
  }
  expect(fitNick('iki kelime')).toBe('iki_kelime')
  const code = makeAccountCode({ uid: 'abcd1234efgh5678ijkl9012', secret: 'q1w2e3r4t5y6u7i8o9p0a1s2', nick: 'Ö', rating: 1200, games: 0, wins: 0, losses: 0, draws: 0 })
  expect(readAccountCode(code)?.nick).toBe('oyuncu_Ö')
})
