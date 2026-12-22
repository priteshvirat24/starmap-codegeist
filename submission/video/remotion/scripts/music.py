"""Original quiet music bed for the Starmap demo. Everything synthesised here; nothing licensed.
usage: uv run --with numpy bed.py <total_seconds> <out.wav> [accent_s ...]"""
import sys, wave, numpy as np
SR=48000; TOTAL=float(sys.argv[1]); OUT=sys.argv[2]; ACC=[float(a) for a in sys.argv[3:]]
N=int((TOTAL+2)*SR); L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(3)
BPM=84; B=60/BPM
def m2f(m): return 440*2**((m-69)/12)
def add(sig,t,pan=0.0,g=1.0):
    i=int(t*SR); j=min(N,i+len(sig))
    if i>=N: return
    s=sig[:j-i]*g; L[i:j]+=s*(1-pan)*0.5**0.5*1.2; R[i:j]+=s*(1+pan)*0.5**0.5*1.2
def lp(x,c):
    n=len(x); m=1<<(n-1).bit_length(); X=np.fft.rfft(x,2*m); f=np.fft.rfftfreq(2*m,1/SR)
    return np.fft.irfft(X/(1+1j*f/c),2*m)[:n]
def epiano(m,dur=1.6,vel=0.5):
    n=int(dur*SR); t=np.arange(n)/SR; f=m2f(m)
    mod=np.sin(2*np.pi*f*2*t)*np.exp(-t*6)*1.2
    s=np.sin(2*np.pi*f*t+mod)*np.exp(-t*2.2)+0.25*np.sin(2*np.pi*f*2*t)*np.exp(-t*4)
    a=np.minimum(1,t/0.004); r=np.ones(n); rl=int(0.08*SR); r[-rl:]=np.linspace(1,0,rl)
    return s*a*r*vel
def pad(ms,dur):
    n=int(dur*SR); t=np.arange(n)/SR; s=np.zeros(n)
    for m in ms:
        for d in (-0.07,0.07): s+=np.sin(2*np.pi*m2f(m)*(1+d/100)*t+rng.uniform(0,6))
    e=np.minimum(1,t/1.2)*np.minimum(1,(dur-t)/1.2); return lp(s*e/len(ms),900)*0.5
def bass(m,dur):
    n=int(dur*SR); t=np.arange(n)/SR
    return np.sin(2*np.pi*m2f(m)*t)*np.exp(-t*1.2)*np.minimum(1,t/0.01)*np.minimum(1,(dur-t)/0.05)
def hat():
    n=int(0.05*SR); x=rng.standard_normal(n); x=x-lp(x,6000); return x*np.exp(-np.arange(n)/SR*90)*0.12
# progression: Cmaj7 Am7 Fmaj7 G6 (one bar = 4 beats each)
prog=[([48,55,59,64],48),([45,52,55,60],45),([41,48,52,57],41),([43,50,52,59],43)]
bar=4*B; nb=int(TOTAL/bar)+1
arp=[0,2,1,3,2,1,3,2]
for k in range(nb):
    ch,root=prog[k%4]; t0=k*bar
    add(pad([c+12 for c in ch],bar+1.2),t0,0,0.55)
    add(bass(root-12,bar*0.95),t0,0,0.30)
    for i,a in enumerate(arp):
        add(epiano(ch[a]+12+ (12 if i in (3,6) else 0),1.4,0.16 if i%2 else 0.22),t0+i*B/2,0.3*np.sin(i),1)
    if k>=2:
        for i in range(8): add(hat(),t0+i*B/2+B/4,0.4,0.8 if i%2 else 0.5)
# accents: soft shimmer swell
for a in ACC:
    n=int(2.5*SR); t=np.arange(n)/SR; s=np.zeros(n)
    for m in (76,79,83,88): s+=np.sin(2*np.pi*m2f(m)*t)*np.exp(-t*1.4)
    add(s*np.minimum(1,t/0.02)*0.08,a,0,1)
# fade in/out
env=np.ones(N); fi=int(2*SR); env[:fi]=np.linspace(0,1,fi)
fo=int(4*SR); e=int(TOTAL*SR); env[e-fo:e]=np.linspace(1,0,fo); env[e:]=0
L*=env; R*=env
st=np.stack([L,R],1); st/=np.max(np.abs(st))+1e-9; st*=0.6
with wave.open(OUT,'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st*32767).astype('<i2').tobytes())
print('wrote',OUT)
