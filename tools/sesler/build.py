import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from dsp import cut, place, momentary_max, peak_db, write, SR
from limiter import limit
# A layer: (at_ms, file, t_sec, len_ms, gain_db, opts)
def L(at, f, t, ms, g=0.0, **o): return (at, f, t, ms, g, o)
PACKS = {
 'A': {
  'move':    [L(0,'733927',38.4436,140)],
  'capture': [L(0,'629182',14.3304,90,-5,hp=400), L(18,'733932',14.3673,150)],
  'check':   [L(0,'733927',30.1325,110), L(95,'733927',40.9519,120,-3)],
  'castle':  [L(0,'733932',19.4957,120), L(130,'733932',30.5156,140,-1)],
  'promote': [L(0,'733932',25.086,90,-4), L(75,'733927',24.4115,90,-2), L(150,'733927',38.4436,140), L(150,'629182',23.4238,110,-10,hp=800)],
  'select':  [L(0,'733927',18.6386,60,0,lp=6000,hp=200)],
  'start':   [L(0,'546121',0.02,420,0,hp=90,fade_frac=0.6)],
  'found':   [L(0,'733932',57.5073,100,-2), L(120,'733932',52.6084,120)],
  'win':     [L(0,'733927',35.6829,90,-6), L(110,'733932',19.4957,90,-3), L(220,'733927',38.4436,140), L(330,'467282',0.02,420,-8,hp=150,fade_frac=0.7)],
  'lose':    [L(0,'707342',0.240,620,0,hp=90,fade_frac=0.6)],
  'draw':    [L(0,'733932',30.5156,120,-2), L(170,'733932',30.5156,140,-2)],
 },
 'B': {
  'move':    [L(0,'555190',91.9311,110)],
  'capture': [L(0,'629182',25.0171,80,-6,hp=800), L(15,'555190',110.5697,120)],
  'check':   [L(0,'555190',99.897,90), L(80,'555190',116.5651,110,-3)],
  'castle':  [L(0,'555190',104.0535,110), L(120,'555190',101.8465,120,-1)],
  'promote': [L(0,'555190',118.4488,70,-5), L(65,'555190',54.3884,80,-3), L(130,'555190',91.9311,120), L(130,'629182',25.0171,100,-12,hp=1000)],
  'select':  [L(0,'555190',113.4362,50,0,lp=7000,hp=250)],
  'start':   [L(0,'467282',0.02,450,0,hp=100,fade_frac=0.65)],
  'found':   [L(0,'555190',116.5651,90,-2), L(110,'555190',91.9311,110)],
  'win':     [L(0,'555190',118.4488,80,-6), L(100,'555190',101.8465,80,-3), L(200,'555190',91.9311,120), L(300,'849792',13.15,450,-9,hp=150,fade_frac=0.7)],
  'lose':    [L(0,'555190',101.8465,120), L(170,'555190',104.0535,100,-6), L(290,'555190',113.4362,80,-11), L(370,'555190',116.5651,80,-16)],
  'draw':    [L(0,'555190',99.897,100,-2), L(160,'555190',99.897,110,-2)],
 },
 'C': {
  'move':    [L(0,'569788',22.2654,120,0,hp=90)],
  'capture': [L(0,'629182',27.0126,80,-6,hp=500), L(15,'629181',0.7493,170,0,hp=90)],
  'check':   [L(0,'569788',1.6922,150,0,hp=90)],
  'castle':  [L(0,'569788',28.0882,110,0,hp=90), L(130,'569788',16.0076,120,-1,hp=90)],
  'promote': [L(0,'569788',21.8473,70,-5,hp=90), L(70,'569788',19.8688,70,-3,hp=90), L(140,'569788',30.1215,120,0,hp=90)],
  'select':  [L(0,'569788',1.9486,55,0,lp=5000,hp=200)],
  'start':   [L(0,'849792',15.45,420,0,hp=100,fade_frac=0.6)],
  'found':   [L(0,'569788',21.0442,100,-2,hp=90), L(120,'569788',22.2654,110,0,hp=90)],
  'win':     [L(0,'569788',30.9756,80,-6,hp=90), L(110,'569788',38.5145,80,-3,hp=90), L(220,'569788',28.0882,120,0,hp=90), L(320,'546121',0.02,450,-10,hp=150,fade_frac=0.7)],
  'lose':    [L(0,'629181',0.7493,140,0,hp=90), L(150,'707342',0.240,600,-3,hp=90,fade_frac=0.6)],
  'draw':    [L(0,'569788',16.0076,110,-2,hp=90), L(170,'569788',16.0076,120,-2,hp=90)],
 },
}
TARGET=float(os.environ.get('TARGET','-20'))
SELECT_OFFSET=-9.0
MAXRED=float(os.environ.get('MAXRED','5'))
def render(layers):
    end=max(at+ms+5 for at,f,t,ms,g,o in layers)
    return place(end, [(at, cut(f,t,ms,**o), g) for at,f,t,ms,g,o in layers])
def master(x, target):
    l0=momentary_max(x, 0.1)
    g=target-l0
    for _ in range(40):
        y,red=limit(x*10**(g/20), -1.0)
        if red<=MAXRED+1e-6: break
        g-=0.25
    return y, red
out=sys.argv[1]; report={}
for p,evs in PACKS.items():
    os.makedirs(f'{out}/{p}', exist_ok=True)
    for ev,layers in evs.items():
        x=render(layers)
        x-=np.mean(x)
        tgt=TARGET+(SELECT_OFFSET if ev=='select' else 0)
        y,red=master(x,tgt)
        write(f'{out}/{p}/{ev}.wav', y)
        report[f'{p}/{ev}']=dict(ms=round(len(y)/SR*1000), lufs100=round(momentary_max(y,0.1),1), lufs400=round(momentary_max(y),1), peak=round(peak_db(y),2), limited_db=round(red,1),
            sources=sorted({f for _,f,*_ in layers}))
json.dump(report, open(f'{out}/report.json','w'), indent=1)
for k,v in report.items(): print(k, v)
