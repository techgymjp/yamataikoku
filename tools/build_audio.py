#!/usr/bin/env python3
"""音をすべて計算で作り、mp3にする(要 numpy, scipy, ffmpeg)。 python3 build_audio.py ../assets/audio"""
import sys, os, subprocess, numpy as np
from scipy.signal import lfilter, butter
from scipy.io import wavfile
OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True); SR=32000; rng=np.random.default_rng(3)
def t(d): return np.arange(int(SR*d))/SR
def band(x,a,b): B,A=butter(2,[a/(SR/2),b/(SR/2)],'band'); return lfilter(B,A,x)
def low(x,a): B,A=butter(2,a/(SR/2)); return lfilter(B,A,x)
def save(n,x,br='64k',loop=0):
    x=x/np.max(np.abs(x))*.85
    if loop: x=np.concatenate([x,x[:int(SR*.4)]])      # 頭と尾を重ね、本体側で .1秒〜.1秒+長さ を繰り返す
    wavfile.write('/tmp/_a.wav',SR,(x*32767).astype(np.int16)); subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/tmp/_a.wav','-ac','1','-b:a',br,f'{OUT}/{n}.mp3'],check=True)
def wrap(buf,x,at):
    i=(int(at*SR)+np.arange(len(x)))%len(buf); np.add.at(buf,i,x)
def pluck(f,d=2.6,bright=.5):
    n=int(SR/f); b=low(rng.uniform(-1,1,n),2500+4000*bright); y=np.zeros(int(SR*d)); y[:n]=b
    A=np.zeros(n+2); A[0]=1; A[n]=-.498; A[n+1]=-.498; ex=np.zeros(int(SR*d)); ex[:n]=b
    y=lfilter([1],A,ex); return y/np.max(np.abs(y))*np.minimum(1,np.arange(len(y))[::-1]/(SR*.2))
def drum(f=70,d=1.2,n=.3):
    T=t(d); return np.sin(2*np.pi*(f*T+18*(1-np.exp(-T*22))/22*4))*np.exp(-T*5)+low(rng.normal(0,1,len(T)),900)*np.exp(-T*38)*n*3
def flute(f,d):
    T=t(d); v=1+.006*np.sin(2*np.pi*5*T)*np.minimum(1,T); e=np.minimum(1,T/.18)*np.minimum(1,(d-T)/.35)
    ph=2*np.pi*np.cumsum(f*v)/SR; return e*(np.sin(ph)+.28*np.sin(2*ph)+.1*np.sin(3*ph)+.05*band(rng.normal(0,1,len(T)),f*.9,f*3))
def noise(L):  # 周期的な雑音
    n=int(SR*L); s=np.fft.rfft(rng.normal(0,1,n)); return s,n
def shaped(L,fn): s,n=noise(L); f=np.fft.rfftfreq(n,1/SR); return np.fft.irfft(s*fn(f),n)
# 海: 寄せ返す波と船板のきしみ
L=12; T=t(L); w=shaped(L,lambda f:1/(1+(f/500)**1.6)*(f>40)); w/=w.std(); h=shaped(L,lambda f:(f>900)/(1+(f/3500)**2)); h/=h.std()
sw=.45+.55*np.clip(np.sin(2*np.pi*T/6)+.4*np.sin(2*np.pi*T/4),-.6,1.3); sea=w*sw+h*.35*np.clip(sw,0,2)**3
for a in (2.2,8.1): x=t(.5); wrap(sea,np.sin(2*np.pi*(190+60*np.sin(9*x))*x)*np.exp(-x*7)*.5*np.sign(np.sin(2*np.pi*38*x)),a)
save('sea',sea,'56k',1)
# 陸: 鳥と虫だけ。風の雑音は波に聞こえるので入れない
land=np.zeros(len(T))
def chirp(f,df,d,at,v): x=t(d); wrap(land,np.sin(2*np.pi*(f*x+df*x*x))*np.sin(np.pi*x/d)**2*v,at)
for a,f in ((1.2,2900),(1.5,3300),(1.75,2900),(5.1,2300),(5.5,2500),(8.6,3500),(8.8,3500),(9.0,3700),(10.4,2400)): chirp(f,900,.16,a,.55)
for a in (3.1,3.6,7.2): chirp(1500,-160,.34,a,.3)
land+=np.sin(2*np.pi*4200*T)*(np.sin(2*np.pi*22*T)>0)*.05*np.clip(np.sin(2*np.pi*T/3),0,1); save('land',land,'56k',1)
# 夏: 蝉(ミーンミンミン)。秋と夜: 鈴虫とこおろぎ。冬と春の夜: 遠い梟と小鳥
c=np.zeros(len(T))
def semi(at,f,v):
    for k,(o,d) in enumerate(((0,1.1),(1.2,.34),(1.6,.34),(2.0,.34),(2.4,.34),(2.8,1.0))):
        x=t(d); e=np.minimum(1,x/.05)*np.minimum(1,(d-x)/.18)*(.6+.4*np.sin(2*np.pi*94*x)); wrap(c,sum(np.sin(2*np.pi*f*h*x*(1-.012*x))*a for h,a in((1,1),(1.31,.5),(.74,.35)))*e*v,at+o)
semi(.3,3600,.5); semi(5.9,3420,.32); semi(8.2,3750,.18); save('cicada',c,'56k',1)
c=np.zeros(len(T))
for a in np.arange(.2,12,1.5):
    x=t(1.1); wrap(c,np.sin(2*np.pi*4100*x)*np.sin(np.pi*x/1.1)*(np.sin(2*np.pi*13*x)>-.2)*.4,a)
for a in np.arange(.7,12,2.0):
    for k in range(4): x=t(.09); wrap(c,np.sin(2*np.pi*3100*x)*np.sin(np.pi*x/.09)*.25,a+k*.13)
save('insect',c,'56k',1)
c=np.zeros(len(T))
for a,f,d,v in ((1.5,330,.32,.7),(2.0,330,.22,.6),(2.4,300,.6,.8),(8.0,330,.32,.35),(8.5,330,.22,.3),(8.9,300,.6,.4)): x=t(d); wrap(c,(np.sin(2*np.pi*f*x)+.2*np.sin(4*np.pi*f*x))*np.sin(np.pi*x/d)*v,a)
for a in (5.2,5.45,10.6): x=t(.09); wrap(c,np.sin(2*np.pi*(5200*x-6000*x*x))*np.sin(np.pi*x/.09)*.16,a)
save('winter',c,'56k',1)
# 曲: 琴と笛(五音)
B=.72; N=64; L=B*N; bgm=np.zeros(int(SR*L)); sc={'D':146.83,'E':164.81,'G':196,'A':220,'B':246.94,'d':293.66,'e':329.63,'g':392,'a':440,'b':493.88}
for i,k in enumerate('D.A.d.e.d.A...G.E.A.B.d...B.A.E.D.A.d.g.e.d.B.A...G.A.B.d.A...D.'[:N]):
    if k!='.': wrap(bgm,pluck(sc[k],3.2)*.55,i*B)
for i,k in ((0,'D'),(8,'A'),(16,'G'),(24,'D'),(32,'E'),(40,'A'),(48,'G'),(56,'D')): wrap(bgm,pluck(sc[k]/2,4,.2)*.6,i*B)
for i,k,d in ((4,'a',3),(9,'g',1.6),(12,'e',3.2),(20,'d',2.2),(24,'e',3),(36,'b',2.6),(40,'a',2.4),(44,'g',1.4),(46,'e',3.4),(54,'d',4)): wrap(bgm,flute(sc[k],d*B*1.25)*.22,i*B)
for i in range(0,N,16): wrap(bgm,drum(62)*.35,i*B)
save('bgm',bgm,'72k',1)
# 争い
L=6.4; war=np.zeros(int(SR*L))
for i in range(32):
    if i%8 in(0,3,4,6): wrap(war,drum(84 if i%8 else 66,.6)*(.9 if i%8==0 else .6),i*.2)
    if i%4==2: x=t(.05); wrap(war,band(rng.normal(0,1,len(x)),1800,5000)*np.exp(-x*90)*.7,i*.2)
save('war',war,'64k',1)
x=t(.7); clang=sum(np.sin(2*np.pi*f*x)*np.exp(-x*k) for f,k in((1870,9),(2790,12),(4150,15),(5230,22)))+band(rng.normal(0,1,len(x)),2000,9000)*np.exp(-x*60)
save('hit',clang); x=t(.5); save('hurt',drum(95,.5,1)+low(rng.normal(0,1,len(x)),1500)*np.exp(-x*16)*.5)
x=t(.12); save('tap',np.sin(2*np.pi*760*x)*np.exp(-x*55)+np.sin(2*np.pi*1900*x)*np.exp(-x*90)*.4)
a=np.zeros(int(SR*2.6))
for i,k in enumerate('DAde'): y=pluck(sc[k]*1,1.9)*.7; j=int(i*.13*SR); a[j:j+len(y)]+=y[:len(a)-j]
y=drum(62); a[:len(y)]+=y*.8; save('arrive',a)
a=np.zeros(int(SR*5))
for i,k in enumerate(('d','e','g','a','b')): y=pluck(sc[k],3)*.6; j=int(i*.16*SR); a[j:j+len(y)]+=y[:len(a)-j]
for i in (0,.9,1.4,1.7): y=drum(60,1.4); j=int(i*SR); a[j:j+len(y)]+=y*.8
y=flute(sc['a'],2.6)*.3; j=int(1.0*SR); a[j:j+len(y)]+=y; save('flag',a)
L=3; x=t(L); th=low(rng.normal(0,1,len(x)),160); save('storm',th*np.exp(-x*1.2)*6+band(rng.normal(0,1,len(x)),300,2500)*.25*np.minimum(1,(L-x)))
# 立ち回りの音
x=t(.28); save('swing',band(rng.normal(0,1,len(x)),700,4200)*np.sin(np.pi*np.minimum(1,x/.24))**2)
x=t(.45); save('block',drum(130,.45,.6)+sum(np.sin(2*np.pi*f*x)*np.exp(-x*k) for f,k in((320,26),(510,30),(1480,18)))*.6)
x=t(.4); save('bow',np.sin(2*np.pi*(190-120*x)*x)*np.exp(-x*14)+band(rng.normal(0,1,len(x)),1500,6000)*np.exp(-x*12)*.35)
x=t(.22); save('warn',(np.sin(2*np.pi*620*x)+np.sin(2*np.pi*930*x)*.5)*np.exp(-x*16))
