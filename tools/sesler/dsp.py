import os, numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy.signal import butter, sosfilt, sosfiltfilt
SR=44100
_cache={}
def src(f):
    if f not in _cache:
        x,sr=sf.read(os.path.join(os.environ['SIDECHESS_SRC'], f'{f}.wav')); assert sr==SR
        _cache[f]=x if x.ndim==1 else x.mean(1)
    return _cache[f]
def cut(f, t, ms, pre_ms=2.0, fade_frac=0.45, hp=70, lp=None, shelf=None):
    x=src(f); a=int((t-pre_ms/1000)*SR); a=max(a,0); b=a+int(SR*(ms+pre_ms)/1000)
    # take extra context for zero-phase filtering
    pad=2048; s=x[max(0,a-pad):b+pad].copy(); off=a-max(0,a-pad)
    if hp: s=sosfiltfilt(butter(2,hp,'hp',fs=SR,output='sos'),s)
    if lp: s=sosfiltfilt(butter(2,lp,'lp',fs=SR,output='sos'),s)
    s=s[off:off+(b-a)]
    n=len(s); fi=int(SR*0.0015)
    s[:fi]*=np.linspace(0,1,fi)**2
    fo=int(n*fade_frac); s[n-fo:]*=(0.5+0.5*np.cos(np.linspace(0,np.pi,fo)))
    return s
def place(n_ms, layers):
    out=np.zeros(int(SR*n_ms/1000))
    for at_ms, sig, gain_db in layers:
        a=int(SR*at_ms/1000); e=min(len(out), a+len(sig)); out[a:e]+=sig[:e-a]*10**(gain_db/20)
    return out
_meters={}
def momentary_max(x, win=0.4):
    m=_meters.get(win) or _meters.setdefault(win, pyln.Meter(SR, block_size=win))
    n=int(SR*win)
    if len(x)<n: x=np.concatenate([x,np.zeros(n-len(x))])
    best=-200
    step=int(SR*0.005)
    for a in range(0, len(x)-n+1, step):
        w=x[a:a+n]
        if np.max(np.abs(w))<1e-6: continue
        best=max(best,m.integrated_loudness(w))
    return best
def peak_db(x): return 20*np.log10(np.max(np.abs(x))+1e-12)
def normalise(x, target=-16.0, ceil=-1.0):
    l=momentary_max(x); g=target-l
    if peak_db(x)+g>ceil: g=ceil-peak_db(x)
    y=x*10**(g/20)
    return y, momentary_max(y), peak_db(y)
def write(path, x):
    sf.write(path, x, SR, subtype='PCM_16')
