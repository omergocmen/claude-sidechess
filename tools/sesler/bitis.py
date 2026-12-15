# The end-of-game sound, "tık tık": two taps of the pack's own wooden move,
# the second a little softer, as a game-end knock. Built from each pack's
# move.wav, itself cut from the CC0 recordings in sounds/packs/LICENSES.md,
# so nothing new is brought in. win, lose and draw sound the same: the result
# card says which it was.
#
#   python bitis.py ../../sounds/packs
import sys, wave, numpy as np
from dsp import momentary_max, peak_db, write, SR
from limiter import limit

GAP_MS = 130      # from the first tap to the second
SECOND_DB = -2.0  # the second tap, a little softer
TARGET = -20.0    # LUFS over 100 ms, as every other event

def read(path):
    with wave.open(path) as w:
        assert w.getframerate() == SR and w.getnchannels() == 1 and w.getsampwidth() == 2, path
        return np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float64) / 32768.0

def knock(tap):
    gap = int(SR * GAP_MS / 1000)
    x = np.zeros(gap + len(tap) + int(SR * 0.005))
    x[:len(tap)] += tap
    x[gap:gap + len(tap)] += tap * 10 ** (SECOND_DB / 20)
    return x - np.mean(x)

def master(x):
    g = TARGET - momentary_max(x, 0.1)
    y, red = limit(x * 10 ** (g / 20), -1.0)
    return y, red

out = sys.argv[1]
for pack in ['A', 'B', 'C', 'D']:
    y, red = master(knock(read(f'{out}/{pack}/move.wav')))
    for ev in ['win', 'lose', 'draw']:
        write(f'{out}/{pack}/{ev}.wav', y)
    print(f'| {pack}/win.wav, lose.wav, draw.wav | {round(len(y) / SR * 1000)} ms | {momentary_max(y, 0.1):.1f} | {momentary_max(y, 0.4):.1f} | {peak_db(y):.2f} | {red:.1f} |')
