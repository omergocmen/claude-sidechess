"""Checks sounds/packs: every pack has every event, as plain 16-bit PCM mono
44.1 kHz WAV (eski: 22.05 kHz) (fmt + data chunks only, which System.Media.SoundPlayer plays),
each under 200 KB. Usage: python3 tools/sesler/check.py"""
import os, struct, sys
EVENTS = ['move', 'capture', 'check', 'castle', 'promote', 'select', 'start', 'found', 'win', 'lose', 'draw']
PACKS = ['A', 'B', 'C', 'eski']
root = os.path.join(os.path.dirname(__file__), '..', '..', 'sounds', 'packs')
bad = []
for p in PACKS:
    for e in EVENTS:
        f = os.path.join(root, p, e + '.wav')
        if not os.path.exists(f):
            bad.append(f'{p}/{e}.wav yok'); continue
        b = open(f, 'rb').read()
        if b[:4] != b'RIFF' or b[8:12] != b'WAVE':
            bad.append(f'{p}/{e}.wav WAV değil'); continue
        i, chunks, fmt = 12, [], None
        while i + 8 <= len(b):
            cid, n = b[i:i + 4], struct.unpack('<I', b[i + 4:i + 8])[0]
            chunks.append(cid)
            if cid == b'fmt ': fmt = struct.unpack('<HHIIHH', b[i + 8:i + 24])
            i += 8 + n + (n & 1)
        # The old synthesized pack ships at 22.05 kHz, as it always did.
        rate = 22050 if p == 'eski' else 44100
        if fmt is None or (fmt[0], fmt[1], fmt[2], fmt[5]) != (1, 1, rate, 16):
            bad.append(f'{p}/{e}.wav biçim {fmt}')
        if chunks != [b'fmt ', b'data']:
            bad.append(f'{p}/{e}.wav parçalar {chunks}')
        if len(b) >= 200 * 1024:
            bad.append(f'{p}/{e}.wav {len(b)} bayt')
print('\n'.join(bad) or f'tamam: {len(PACKS)} paket x {len(EVENTS)} ses')
sys.exit(1 if bad else 0)
