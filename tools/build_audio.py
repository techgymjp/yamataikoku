#!/usr/bin/env python3
"""音をすべて計算で作り、mp3にする(要 numpy, scipy, ffmpeg)。 python3 build_audio.py ../assets/audio [作る音の名…]"""
import sys, os, subprocess, numpy as np
from scipy.signal import lfilter, butter
from scipy.io import wavfile
OUT=sys.argv[1]; ONLY=sys.argv[2:]; os.makedirs(OUT,exist_ok=True); SR=32000; rng=np.random.default_rng(3)
def t(d): return np.arange(int(SR*d))/SR
def band(x,a,b): B,A=butter(2,[a/(SR/2),b/(SR/2)],'band'); return lfilter(B,A,x)
def low(x,a): B,A=butter(2,a/(SR/2)); return lfilter(B,A,x)
def save(n,x,br='64k',loop=0):
    if ONLY and n not in ONLY: return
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

# ---- 場面ごとの曲。音は midi の番号、並びは (拍, 音, 長さ)
hz=lambda m: 440*2**((m-69)/12)
def tune(n,beat,beats,f,br='48k'): b=np.zeros(int(SR*beat*beats)); f(b,beat,beats); save(n,b,br,1); print(n,round(beat*beats,3))
def ko(b,B,at,m,v=.5,d=2.6,br=.5): wrap(b,pluck(hz(m),d,br)*v,at*B)
def fu(b,B,mel,v=.2):
    for at,m,d in mel: wrap(b,flute(hz(m),d*B*1.12)*v,at*B)
def bell(f,d=5): # 銅の鐸
    T=t(d); return sum(a*np.sin(2*np.pi*f*h*T)*np.exp(-T*k) for h,a,k in((.5,.35,.8),(1,1,1.1),(1.19,.5,1.5),(2.0,.4,2.4),(2.74,.3,3.6),(4.1,.15,6)))*np.minimum(1,T/.004)
def clap(v=1): x=t(.09); return band(rng.normal(0,1,len(x)),1200,3200)*np.exp(-x*60)*v
def wood(f=820): x=t(.12); return np.sin(2*np.pi*f*x)*np.exp(-x*50)
def ocarina(f,d): # 土笛。まるい音
    T=t(d); e=np.minimum(1,T/.04)*np.minimum(1,(d-T)/.09); return e*(np.sin(2*np.pi*f*T+.03*np.sin(2*np.pi*5.5*T))+.07*np.sin(4*np.pi*f*T))
def drone(L,ms): # 継ぎ目のない低い響き。周波数を曲の長さに合わせる
    T=t(L); y=np.zeros(len(T))
    for m in ms:
        for h,a in((1,1),(2,.45),(3,.2)): k=round(hz(m)*h*L); y+=a*np.sin(2*np.pi*k/L*T)*(.75+.25*np.sin(2*np.pi*round(L/6)*T/L+m))
    return y
# 題: ゆるやかな琴の上がりと笛
def _title(b,B,N):
    for i,c in enumerate(([50,57,62,64],[47,54,59,62],[43,50,55,59],[45,52,57,64])*2):
        for j,m in enumerate(c+[c[2]+12,c[3],c[2],c[1]]): ko(b,B,i*4+j*.5,m,.42 if j else .6,3.4)
    fu(b,B,((4,69,3),(7,71,1),(8,74,3.4),(12,71,1.5),(13.5,69,2.4),(16,66,2),(18,69,2),(20,71,3.6),(24,74,2),(26,76,2),(28,74,3.6)),.24)
    for i in (0,16): wrap(b,drum(58,1.6)*.5,i*B); wrap(b,bell(hz(62),5)*.1,i*B)
tune('title',.9,32,_title)
# 船旅: 三つ刻みで揺れる
def _voy(b,B,N):
    for i,c in enumerate(([45,52,57,60,57,52],[45,52,57,60,57,52],[41,48,53,57,53,48],[43,50,55,59,55,50])*2):
        for j in range(12): ko(b,B,i*12+j,c[j%6]+(12 if j in(3,9) else 0),.5 if j%6==0 else .28,1.8,.35)
        wrap(b,drum(52,1.1)*.45,i*12*B); wrap(b,drum(60,.7)*.2,(i*12+6)*B); wrap(b,wood(520)*.07,(i*12+9)*B)
    fu(b,B,((6,69,6),(12,72,3),(15,74,3),(18,76,6),(24,72,5),(29,69,1),(30,69,6),(37,67,5),(42,71,5),(54,76,3),(57,79,3),(60,81,8),(69,79,3),(72,76,6),(78,72,6),(84,74,5),(90,71,6)),.24)
tune('voyage',.29,96,_voy)
# 里: 土笛と手拍子
def _town(b,B,N):
    mel='D.EGA.G.E.GAB...A.BdB.A.G.EGA...D.EGA.B.d.BdE...e.dBA.G.EGED...'; sc2={'D':74,'E':76,'G':79,'A':81,'B':83,'d':86,'e':88}
    mel=mel.replace('dE.','de.')
    for i,k in enumerate(mel):
        if k!='.':
            d=1
            while i+d<len(mel) and mel[i+d]=='.' and d<3: d+=1
            wrap(b,ocarina(hz(sc2[k]-12),d*B*.92)*.3,i*B); ko(b,B,i+64,sc2[k]-(12 if i%16<8 else 0),.62,2,.7)   # 後半は琴が歌う
    for i,(lo,hi) in enumerate(((50,57),(52,59),(55,62),(57,64),(50,57),(55,62),(57,64),(50,57))*2):
        for j in range(8): ko(b,B,i*8+j,(lo,hi,lo+12,hi)[j%4],.4 if j%4==0 else .24,1.3,.6)
        for j in (2,6): wrap(b,clap(.5),(i*8+j)*B)
        wrap(b,drum(78,.5,.2)*.4,i*8*B); wrap(b,drum(92,.4,.2)*.22,(i*8+5)*B)
tune('town',.27,128,_town)
# 都を探す土地: くり返す低い琴、遠い鐸、途切れる笛
def _seek(b,B,N):
    for i in range(8):
        c=(40,47,52,55,52,47,50,47) if i%4<2 else (36,43,48,52,48,43,47,43) if i%4==2 else (38,45,50,54,50,45,47,45)
        for j,m in enumerate(c): ko(b,B,i*8+j,m,.5 if j==0 else .27,2.4,.2)
    for i,m in ((0,64),(20,71),(32,67),(52,62)): wrap(b,bell(hz(m),6)*.16,i*B)
    fu(b,B,((10,71,4),(14,74,1.5),(15.5,76,4),(26,79,2),(28,76,1.6),(30,74,3),(42,76,2.5),(44.5,79,1.5),(46,83,4.5),(56,78,2),(58,74,2),(60,76,3)),.17)
    for i in range(0,N,16): wrap(b,drum(50,1.5)*.4,i*B); wrap(b,drum(50,1.2)*.22,(i+1.5)*B)
tune('seek',.46,64,_seek)
# 嵐: 低い響きと乱れ打ち
def _squall(b,B,N):
    b+=drone(len(b)/SR,(33,34,40))*.09
    for i in range(N):
        a=(1,.3,.5,.3,.8,.3,.6,.7)[i%8]; wrap(b,drum(56 if i%8 in(0,4) else 74,.6)*a*.7,i*B)
    for i in range(0,N,4):
        for j,m in enumerate((57,58,64,58)): ko(b,B,i+j,m+(12 if i%16>=8 else 0),.26,.7,.9)
    fu(b,B,((8,76,5),(13,77,3),(24,81,4),(28,77,1.5),(29.5,76,2.4),(48,82,6),(56,81,6)),.17)
tune('squall',.2,64,_squall)
# 女王の都: 鐸と太鼓、ゆっくりした琴
def _queen(b,B,N):
    b+=drone(len(b)/SR,(38,45))*.045
    for i,(c,m) in enumerate((((50,57,62,66),62),((47,54,59,62),59),((43,50,55,59),67),((45,52,57,61),57))*2):
        wrap(b,bell(hz(m),6)*.2,i*4*B); wrap(b,drum(54,1.7)*.6,i*4*B); wrap(b,drum(54,1.2)*.25,(i*4+3)*B)
        for j,x in enumerate(c): ko(b,B,i*4+j*.12,x,.4,4); ko(b,B,i*4+2+j*.12,x+12,.2,3)
    fu(b,B,((2,74,2),(4,78,2),(6,76,1),(7,74,1),(8,71,3.5),(12,73,2),(14,76,2),(16,78,3),(19,81,1),(20,83,3.4),(24,79,2),(26,78,1),(27,76,1),(28,76,1.6),(29.6,74,2.2)),.25)
tune('queen',.92,32,_queen)
# 一夜: 休むときの短い調べ
a=np.zeros(int(SR*5.4))
for i,m in enumerate((74,71,69,66,64,62)): y=pluck(hz(m),2.6,.2)*(.6-.05*i); j=int(i*.42*SR); a[j:j+len(y)]+=y[:len(a)-j]
y=flute(hz(69),2.4)*.12; j=int(2.4*SR); a[j:j+len(y)]+=y; save('night',a,'48k')

# ---- 国ごとの曲。着いた国を離れるまで流れる
def seq(b,B,at,ns,step=1,v=.4,d=1.8,br=.5):
    for i,m in enumerate(ns):
        if m: ko(b,B,at+i*step,m,v,d,br)
def horn(f,d): # 角笛。ゆっくり開く重い音
    T=t(d); e=np.minimum(1,T/.12)*np.minimum(1,(d-T)/.3); y=sum(np.sin(2*np.pi*f*h*T*(1+.0015*np.sin(30*T)/np.maximum(T,.2)*.2))/h**1.25 for h in range(1,9)); return low(y,1500)*e
def chime(f,d=2.2): T=t(d); return sum(a*np.sin(2*np.pi*f*h*T)*np.exp(-T*k) for h,a,k in((1,1,2.6),(2.76,.4,5),(5.4,.15,9)))*np.minimum(1,T/.002)
def anvil(): x=t(.5); return sum(np.sin(2*np.pi*f*x)*np.exp(-x*k) for f,k in((1180,11),(1730,14),(2960,20)))*.6+band(rng.normal(0,1,len(x)),2500,8000)*np.exp(-x*90)*.5
def bam(m): x=t(.35); f=hz(m); return (np.sin(2*np.pi*f*x)+.35*np.sin(2*np.pi*f*3.9*x)*np.exp(-x*30))*np.exp(-x*13)*np.minimum(1,x/.002)   # 竹をたたく音
def put(b,B,at,x,v): wrap(b,x*v,at*B)
# 狗邪韓国: 船出。杖鼓のような三つ刻みに笛が舞う
def _k1(b,B,N):
    for i in range(0,N,12):
        for j,(f,v) in {0:(62,.9),4:(120,.4),6:(78,.6),7:(140,.25),9:(120,.5),11:(150,.25)}.items(): put(b,B,i+j,drum(f,.6,.5),v*.75)
        seq(b,B,i,((43,55,59,62),(40,52,55,59),(45,57,60,64),(43,55,62,67))[i//12%4],3,.5,2)
    fu(b,B,((0,74,3),(3,76,1.5),(4.5,79,4.5),(9,76,3),(12,74,2),(14,71,1),(15,67,5),(24,69,3),(27,71,1.5),(28.5,74,4),(33,76,3),(36,79,8),(48,83,3),(51,81,1.5),(52.5,79,4.5),(57,76,3),(60,79,2),(62,76,1),(63,74,5),(72,76,3),(75,74,1.5),(76.5,71,4),(81,69,3),(84,67,9)),.3)
tune('c_kuya',.2,96,_k1,'40k')
# 対海国: 絶海の島。こだまする笛と深い太鼓
def _k2(b,B,N):
    b+=drone(len(b)/SR,(33,40))*.05
    for a,m,d in ((0,69,3),(3,72,1),(4,76,3.4),(9,74,1.5),(10.5,72,1),(11.5,69,3),(16,67,1.5),(17.5,69,3.5),(22,64,2),(24,81,3),(27,79,1),(28,76,3),(32,74,1.5),(33.5,76,1),(34.5,69,4)):
        for k,v in ((0,.34),(1.5,.12),(3,.05)): put(b,B,a+k,flute(hz(m),d*B*1.1),v)
    for i in range(0,N,4): put(b,B,i,drum(48,1.8),.8); put(b,B,i+2.5,drum(56,1),.35); put(b,B,i+3,drum(56,1),.25); seq(b,B,i,((45,57,64),(41,53,60),(43,55,62),(45,52,60))[i//4%4],.33,.45,3,.3)
tune('c_tsushima',.5,40,_k2,'40k')
# 一大国: 竹の林。竹を打つ軽やかな拍子
def _k3(b,B,N):
    p=(62,69,66,69,74,69,66,69, 64,71,67,71,76,71,67,71, 59,66,62,66,71,66,62,66, 57,64,69,73,76,73,69,64)
    for i in range(N): put(b,B,i,bam(p[i%32]+(12 if i%32 in(4,12) else 0)),.42 if i%4==0 else .26)
    for i in range(0,N,8): put(b,B,i,drum(72,.8,.3),.6); put(b,B,i+3,drum(96,.4),.3); put(b,B,i+6,clap(.6),1)
    for i,m,d in ((0,74,2),(2,78,2),(4,81,4),(8,83,2),(10,81,2),(12,79,3.5),(16,78,2),(18,76,1),(19,74,1),(20,71,4),(24,73,2),(26,76,2),(28,81,4),(32,86,3),(35,83,1),(36,81,4),(40,79,2),(42,83,2),(44,79,3.5),(48,78,3),(51,74,1),(52,71,4),(56,76,2),(58,73,2),(60,74,4),(68,81,3),(74,83,3),(80,78,4),(88,76,4)): put(b,B,i,ocarina(hz(m),d*B*.95),.26)
tune('c_iki',.22,96,_k3,'40k')
# 末盧国: 海の底。泡のような鐘の粒とゆれる笛
def _k4(b,B,N):
    for i in range(0,N,12):
        c=((57,64,69,71,76,81),(53,60,65,69,72,77),(55,62,67,71,74,79),(52,59,64,67,71,76))[i//12%4]
        for j in range(12): put(b,B,i+j,chime(hz(c[(j if j<6 else 11-j)]+12),1.8),.15 if j%3 else .22)
        ko(b,B,i,c[0]-12,.8,3.4,.25); put(b,B,i,drum(50,1.4),.45); put(b,B,i+6,drum(58,.9),.2)
    fu(b,B,((3,76,5),(9,81,3),(12,79,4),(16,77,2),(18,76,5),(26,74,4),(30,79,5),(36,76,9),(48,81,4),(52,84,5),(60,81,3),(63,79,2),(65,77,5),(72,76,3),(75,74,3),(78,71,5)),.24)
tune('c_matsuro',.24,84,_k4,'40k')
# 伊都国: 王の威儀。角笛と鐸と大太鼓
def _k5(b,B,N):
    for i in range(0,N,4):
        r=(38,38,43,45,38,41,43,45,38)[i//4%9]; put(b,B,i,drum(50,1.8),1.1); put(b,B,i+2,drum(60,1.2),.6); put(b,B,i+2.5,drum(66,.8),.35); put(b,B,i+3,drum(66,.8),.5); put(b,B,i+3.5,drum(72,.8),.4)
        for m in (r,r+7,r+12): put(b,B,i,horn(hz(m),4*B),.11)
        put(b,B,i,bell(hz(r+24),5),.24)
        for j in range(8): ko(b,B,i+j*.5,(r+24,r+31,r+36,r+31)[j%4],.2,1.2,.8)
    for i,m,d in ((0,62,2),(2,69,1.5),(3.5,71,.5),(4,74,4),(8,71,2),(10,67,2),(12,69,3.6),(16,74,2),(18,76,1),(19,78,1),(20,77,3),(23,74,1),(24,79,2),(26,76,2),(28,81,4),(32,74,3.8)): put(b,B,i,horn(hz(m),d*B*1.05),.24); put(b,B,i,flute(hz(m+12),d*B*1.05),.12)
tune('c_ito',.6,36,_k5,'40k')
# 奴国: 青銅の工房。槌の響きと走る琴
def _k6(b,B,N):
    for i in range(0,N,8):
        for j,v in ((0,.5),(3,.26),(6,.36)): put(b,B,i+j,anvil(),v)
        for j,v in ((0,1),(2,.35),(4,.8),(5,.35),(7,.5)): put(b,B,i+j,drum(68 if j in(0,4) else 92,.6),v*.85)
        r=(40,40,43,45,40,47,43)[i//8%7]
        seq(b,B,i,(r+12,r+19,r+24,r+19,r+22,r+19,r+24,r+26),1,.4,1.1,.8); ko(b,B,i,r,.7,1.8,.3)
    for i,m,d in ((0,76,3),(3,79,1),(4,83,4),(8,81,2),(10,79,2),(12,76,4),(16,79,3),(19,81,1),(20,83,2),(22,86,2),(24,88,3),(27,86,1),(28,83,4),(32,76,2),(34,79,2),(36,81,4),(40,83,3),(43,81,1),(44,78,4),(48,79,2),(50,76,2),(52,74,4),(56,76,3),(59,79,1),(60,83,4),(64,86,4),(68,83,4),(72,81,3),(75,79,1),(76,81,4),(80,88,6),(88,83,4),(92,81,2),(94,79,2),(96,78,4),(100,81,4),(104,79,2),(106,78,2),(108,76,4)): put(b,B,i,flute(hz(m),d*B*1.1),.25)
tune('c_na',.19,112,_k6,'40k')
# 不弥国: 確かな道の終わり。夕べの琴と、南から届く遠い鐸
def _k7(b,B,N):
    b+=drone(len(b)/SR,(40,47))*.04
    for i,c in enumerate(((52,59,64,67),(48,55,60,64),(50,57,62,66),(47,54,59,64),(45,52,57,60),(48,55,60,67),(52,59,64,71))): seq(b,B,i*4,c+(c[3]+7,c[3],c[2],c[1]),.5,.42,3.6,.35); put(b,B,i*4,drum(50,1.6),.4)
    for a,m in ((3,76),(11,71),(19,76),(26,79)): put(b,B,a,bell(hz(m),6),.13)
    fu(b,B,((2,71,2),(4,76,3),(7,74,1),(8,72,2),(10,71,1.6),(12,69,3.4),(16,72,1),(17,76,2.6),(20,79,2),(22,76,1.6),(24,71,3.8)),.26)
tune('c_fumi',.75,28,_k7,'40k')
# 里の出来事の短い調べ
def sting(n,d,f): b=np.zeros(int(SR*(d+4))); f(b); b=b[:int(SR*d)]; b*=np.minimum(1,np.arange(len(b))[::-1]/(SR*.5)); save('e_'+n,b,'48k')
def arp(b,ns,st,v=.5,d=2,br=.5,at=0):
    for i,m in enumerate(ns): put(b,1,at+i*st,pluck(hz(m),d,br),v)
def _e(b): arp(b,(74,76,79,81,83,86),.11,.4,2,.8); put(b,1,.7,ocarina(hz(83),1.1),.3)
sting('koromo',2.8,_e)
def _e(b): [put(b,1,a,bam(m),.6) for a,m in ((0,69),(.16,74),(.32,78),(.6,74),(.76,81))]; put(b,1,.95,ocarina(hz(78),.9),.3)
sting('teshoku',2.4,_e)
def _e(b): [put(b,1,i*.09,chime(hz(m),1.6),.4) for i,m in enumerate((74,78,81,86,90,93))]; put(b,1,0,drum(70,.9),.5)
sting('hadashi',2.4,_e)
def _e(b): put(b,1,0,bell(hz(57),5),.5); put(b,1,.5,flute(hz(69),1.8),.35); put(b,1,2.1,flute(hz(65),2.2),.3); put(b,1,0,drum(46,1.8),.6)
sting('mo',4.6,_e)
def _e(b): [put(b,1,a,drum(f,.5,.4),v) for a,f,v in ((0,70,1),(.25,95,.5),(.38,95,.5),(.5,70,.9),(.75,95,.6),(1,70,1))]; [put(b,1,a,flute(hz(m),d),.4) for a,m,d in ((0,79,.3),(.25,83,.3),(.5,86,.55),(1,91,1.1))]; [put(b,1,a,clap(.7),1) for a in (.25,.75,1.25)]
sting('sake',2.6,_e)
def _e(b): [put(b,1,a,clap(1),1) for a in (.1,.65)]; put(b,1,1.15,bell(hz(62),4),.4); arp(b,(62,69,74),.06,.5,3,.4,1.15)
sting('haku',3.4,_e)
def _e(b): arp(b,(67,71,74,79,74,79,83),.16,.45,2.2,.5); put(b,1,.3,ocarina(hz(79),1.6),.22)
sting('ine',3,_e)
def _e(b): [put(b,1,a,chime(hz(m),1),.4) for a,m in ((0,88),(.12,93),(.42,88),(.54,95))]; [put(b,1,a,bam(m),.5) for a,m in ((0,64),(.25,69),(.5,71),(.75,76),(1,81))]
sting('ichi',2.4,_e)
def _e(b): put(b,1,0,horn(hz(50),1.1),.4); put(b,1,0,horn(hz(57),1.1),.35); [put(b,1,a,drum(62,.8),v) for a,v in ((0,1),(.4,.6),(.6,.7),(.8,1.1))]; put(b,1,.85,anvil(),.4)
sting('hei',2.4,_e)
