import numpy as np
from scipy.ndimage import minimum_filter1d
SR=44100
def limit(x, ceil_db=-1.0, attack_ms=1.0, release_ms=25.0):
    """Look-ahead peak limiter: gain never lets |x| exceed ceil; returns y, max reduction dB."""
    c=10**(ceil_db/20)
    need=np.minimum(1.0, c/np.maximum(np.abs(x),1e-12))
    la=max(1,int(SR*attack_ms/1000))
    # look-ahead: gain at n is min of need over [n, n+la]
    g=minimum_filter1d(need, size=2*la+1, origin=0, mode='nearest')
    # smooth: attack instant (already looked ahead), release exponential
    r=np.exp(-1/(SR*release_ms/1000)); out=np.empty_like(g); cur=1.0
    for i,v in enumerate(g):
        cur = v if v<cur else v+(cur-v)*r
        out[i]=cur
    # tiny smoothing of attack to avoid clicks: moving average over la
    k=np.ones(la)/la; padded=np.concatenate([np.full(la,out[0]),out,np.full(la,out[-1])]); sm=np.convolve(padded,k,mode='same')[la:-la]; out=sm
    out=np.minimum(out, minimum_filter1d(need, size=2*la+1))  # guarantee ceiling
    y=x*out
    return y, float(-20*np.log10(out.min()))
