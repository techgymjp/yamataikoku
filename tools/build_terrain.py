#!/usr/bin/env python3
"""三世紀前半(西暦230年頃)の推定地形を作る。

現代の標高(AWS Terrain Tiles)に、地域ごとの「当時の汀線にあたる現在の標高」を当て、
外海につながる低地だけを海に戻す。川筋はその地形の上で流量を集めて求める。
使い方: sh fetch_tiles.sh && python3 build_terrain.py tiles ../assets ../js
"""
import sys, math, heapq, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

TILES, OUTA, OUTJ = sys.argv[1:4]
LON0, LON1, LAT1, LAT0 = 123.95, 137.55, 39.0, 30.85   # 西 東 北 南
KX, KY = 91.3, 111.0
W, H = 2484, 1810      # 0.5km/px
CELL = 3.0             # 移動判定の格子(km)

# 当時の汀線の推定: 名称, 経度, 緯度, 半径km, 現在の標高で何mまでが水面だったか
PALEO = [
 ('有明海北岸(筑後川・嘉瀬川の河口低地)',130.30,33.18,24,3.6),
 ('有明海東岸(矢部川・みやま)',130.42,33.08,14,2.6),
 ('菊池川河口・玉名',130.53,32.90,10,3.2),
 ('熊本平野の海寄り',130.62,32.75,12,3.0),
 ('八代海北部',130.62,32.55,14,3.2),
 ('諫早湾',130.08,32.86,11,3.0),
 ('博多湾・草香江',130.37,33.58,12,2.6),
 ('糸島の入り江(加布里湾・今津湾)',130.22,33.57,9,3.4),
 ('唐津の潟',129.98,33.45,8,3.0),
 ('古遠賀潟・洞海湾',130.70,33.87,14,4.0),
 ('周防灘沿岸(行橋・中津)',131.10,33.68,22,2.2),
 ('大分・別府湾岸',131.65,33.25,14,2.2),
 ('宮崎平野の潟',131.45,31.90,16,2.6),
 ('伊万里湾',129.85,33.30,10,2.5),
 ('河内湖・大阪湾奥',135.55,34.70,17,4.2),
 ('西摂の海岸',135.38,34.71,10,3.0),
 ('巨椋池',135.77,34.90,6,12.2),
 ('吉備の穴海(児島は島)',133.87,34.60,24,3.0),
 ('高梁川河口',133.70,34.53,12,3.2),
 ('福山・鞆の入り江',133.38,34.46,10,3.0),
 ('広島湾奥',132.45,34.37,10,3.4),
 ('防府・山口の海岸',131.57,34.03,12,2.6),
 ('讃岐の海岸',133.95,34.32,18,2.0),
 ('吉野川河口',134.55,34.08,12,3.0),
 ('紀ノ川河口',135.17,34.21,8,3.0),
 ('松山平野',132.72,33.83,8,2.4),
 ('高知の浦戸湾',133.56,33.55,11,3.0),
 ('神門水海・宍道湖・中海',132.90,35.42,42,2.6),
 ('鳥取・湖山の潟',134.20,35.51,14,2.6),
 ('円山川下流(豊岡)',134.82,35.60,11,3.4),
 ('伊勢湾奥・濃尾平野',136.74,35.10,30,3.0),
 ('伊勢平野の海岸',136.62,34.70,22,1.8),
 ('福井・三国の潟',136.18,36.15,14,3.0),
 ('加賀・河北の潟',136.62,36.60,24,2.4),
 ('古金海湾(洛東江河口)',128.90,35.19,17,5.0),
 ('栄山江の内海',126.55,34.88,26,4.2),
 ('錦江・万頃江河口',126.75,35.88,28,3.4),
 ('牙山・浅水湾',126.65,36.80,32,3.0),
 ('漢江河口・江華',126.60,37.55,34,3.4),
 ('載寧江・大同江河口',125.55,38.55,34,3.4),
 ('順天・光陽の湾',127.55,34.90,16,3.0),
]
BASE = 0.8

def mosaic():
    X0,X1,Y0,Y1 = 432,453,193,209
    M = np.zeros(((Y1-Y0+1)*256,(X1-X0+1)*256),np.float32)
    for x in range(X0,X1+1):
        for y in range(Y0,Y1+1):
            a=np.asarray(Image.open(f'{TILES}/{x}_{y}.png').convert('RGB')).astype(np.float32)
            M[(y-Y0)*256:(y-Y0+1)*256,(x-X0)*256:(x-X0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    return M,X0*256,Y0*256

def sample():
    M,ox,oy = mosaic(); n=512*256; S=2
    lon=LON0+(np.arange(W*S)+.5)/(W*S)*(LON1-LON0)
    lat=LAT1-(np.arange(H*S)+.5)/(H*S)*(LAT1-LAT0)
    px=(lon+180)/360*n-ox-.5; r=np.radians(lat)
    py=(1-np.arcsinh(np.tan(r))/math.pi)/2*n-oy-.5
    yy,xx=np.meshgrid(py,px,indexing='ij')
    Z=ndi.map_coordinates(M,[yy,xx],order=1)
    return Z.reshape(H,S,W,S).mean((1,3))

def rc(lon,lat,sx=W,sy=H):
    return (lon-LON0)/(LON1-LON0)*sx, (LAT1-lat)/(LAT1-LAT0)*sy

Z=sample()
T=np.full((H,W),BASE,np.float32)
yy,xx=np.mgrid[0:H,0:W]
for _,lo,la,rad,t in PALEO:
    cx,cy=rc(lo,la); d=np.hypot(xx-cx,yy-cy)*.5/rad
    T=np.maximum(T,BASE+(t-BASE)*np.clip((1-d)*3.2,0,1))
low=ndi.gaussian_filter(Z,.6)<=T
# 外海につながる水面だけを採る。湖として残すものは別に加える
lab,n=ndi.label(low,np.ones((3,3)))
sizes=ndi.sum(low,lab,range(1,n+1))
main=np.argmax(sizes)+1
sea=lab==main
lakes=np.zeros_like(sea)
# 琵琶湖・巨椋池・奈良盆地の湿地・河内湖(砂州で外海と隔たる場合)
def lake(lo,la,rad,lev):
    cx,cy=rc(lo,la); m=(np.hypot(xx-cx,yy-cy)*.5<rad)&(Z<=lev); l,k=ndi.label(m)
    if k:
        s=ndi.sum(m,l,range(1,k+1)); global lakes; lakes|=(l==(np.argmax(s)+1))
lake(136.1,35.27,40,85.6); lake(135.77,34.90,5,12.4); lake(135.60,34.705,9,5.6)
hole=~(sea|lakes)
l2,n2=ndi.label(hole); s2=ndi.sum(hole,l2,range(1,n2+1))
sea|=np.isin(l2,1+np.nonzero(s2<6)[0])      # 1.5km2未満の小島は省く
water=sea|lakes
for nm,lo,la in [('大阪',135.5,34.69),('吉野ヶ里',130.38,33.32),('楯築',133.83,34.66),('金海',128.88,35.23),('纒向',135.84,34.55),('三雲',130.24,33.54),('桜馬場',129.96,33.45),('原の辻',129.75,33.76),('対馬',129.32,34.45),('関門',130.95,33.95)]:
    x,y=rc(lo,la); print(nm,'標高%.1f'%Z[int(y),int(x)],'海' if sea[int(y),int(x)] else '陸')

# ---- 川筋: 1km格子で優先度洪水法→流量集積
h,w=H//2,W//2
z=Z[:h*2,:w*2].reshape(h,2,w,2).mean((1,3)); sw=sea[:h*2,:w*2].reshape(h,2,w,2).mean((1,3))>.5
# 1km格子ではふさがる峡谷を開く。大和川は亀の瀬を抜け、付替え(1704年)前の流路で河内湖へ北流させる
def burn(pts,z0,z1):
    N=80*(len(pts)-1); n=0
    for (a,b),(c,d) in zip(pts,pts[1:]):
        for t in np.linspace(0,1,80):
            x,y=rc(a+(c-a)*t,b+(d-b)*t,w,h); z[int(y),int(x)]=min(z[int(y),int(x)],z0+(z1-z0)*n/N); n+=1
burn([(135.84,34.545),(135.79,34.575),(135.735,34.595),(135.70,34.59),(135.66,34.578),(135.625,34.582),(135.61,34.625),(135.60,34.675)],58,4)
F=np.full((h,w),-1,np.int64); done=np.zeros((h,w),bool); q=[]
edge=np.zeros((h,w),bool); edge[0]=edge[-1]=edge[:,0]=edge[:,-1]=True
for i,j in zip(*np.nonzero(sw|edge)):
    done[i,j]=True; q.append((-9999. if sw[i,j] else float(z[i,j]),int(i),int(j)))
heapq.heapify(q); order=[]
N8=[(-1,0),(1,0),(0,-1),(0,1),(-1,-1),(-1,1),(1,-1),(1,1)]
while q:
    e,i,j=heapq.heappop(q); order.append((i,j))
    for a,b in N8:
        I,J=i+a,j+b
        if 0<=I<h and 0<=J<w and not done[I,J]:
            done[I,J]=True; F[I,J]=i*w+j; heapq.heappush(q,(max(e+1e-4*(1.4 if a and b else 1),float(z[I,J])),I,J))
A=np.where(sw,0,1).astype(np.float64).ravel(); Fr=F.ravel()
for i,j in reversed(order):
    k=i*w+j
    if Fr[k]>=0: A[Fr[k]]+=A[k]
A=A.reshape(h,w); A[sw]=0

# ---- 描画(青緑山水)
def lerp(a,b,t): return a+(b-a)*t[...,None]
C=lambda s:np.array([int(s[i:i+2],16) for i in(0,2,4)],np.float32)
def ramp(v,stops):
    out=np.zeros(v.shape+(3,),np.float32)+C(stops[0][1])
    for (a,ca),(b,cb) in zip(stops,stops[1:]):
        t=np.clip((v-a)/(b-a),0,1); m=v>=a; out[m]=lerp(C(ca),C(cb),t)[m]
    return out
zs=ndi.gaussian_filter(Z,1.0)
land=ramp(zs,[(0,'b9c48a'),(40,'a3b979'),(150,'6fa07a'),(400,'3f8576'),(800,'2b6a74'),(1300,'3a5f7d'),(2200,'8fa3ad')])
gy,gx=np.gradient(ndi.gaussian_filter(Z,1.7)); 
shade=(-gx*.7-gy*.7)/34; shade=np.clip(shade,-1,1)
land=np.where(shade[...,None]>0,lerp(land,C('f0e6b8'),np.clip(shade*.55,0,.34)),lerp(land,C('12323c'),np.clip(-shade*.75,0,.5)))
dist=ndi.distance_transform_edt(~(~water))*0.5
dep=np.clip(-ndi.gaussian_filter(np.where(sea,np.minimum(Z,0),0),6),0,3000)
ocean=ramp(np.sqrt(dep),[(0,'4f97a0'),(6,'2f7f92'),(11,'1f6583'),(20,'174d70'),(45,'10395a')])
ocean=lerp(ocean,C('8cc0b4'),np.clip(1-dist/3.5,0,1)*.55)
for r0 in(6,11,17): ocean=lerp(ocean,C('a9d3c8'),np.exp(-((dist-r0)/.45)**2)*(.30-r0*.012))
aw=ndi.gaussian_filter(water.astype(np.float32),.55)[...,None]
img=land*(1-aw)+ocean*aw
coast=np.exp(-((ndi.gaussian_filter(water.astype(np.float32),.9)-.5)/.2)**2)
img=lerp(img,C('173a40'),coast*.55)
im=Image.fromarray(np.clip(img,0,255).astype(np.uint8)); big=im.resize((W*2,H*2),Image.LANCZOS)
dr=ImageDraw.Draw(big)
TH=260; used=np.zeros((h,w),bool); riv=[]
wl=water[:h*2,:w*2].reshape(h,2,w,2).mean((1,3))>.5
src=sorted(((A[i,j],i,j) for i,j in zip(*np.nonzero((A>=TH)&~wl))))
for a,i,j in src:
    if used[i,j]: continue
    k=i*w+j; p=[]
    while k>=0:
        y,x=divmod(k,w); p.append((x,y,A[y,x]))
        if sw[y,x] : break
        if used[y,x] and len(p)>1: break
        used[y,x]=True; k=int(Fr[k])
    if len(p)>4: riv.append(p)
for p in riv:
    P=np.array(p,float); ac=np.maximum.accumulate(P[:,2]); 
    X=ndi.gaussian_filter1d(P[:,0],1.6,mode='nearest'); Y=ndi.gaussian_filter1d(P[:,1],1.6,mode='nearest')
    X[0],Y[0],X[-1],Y[-1]=P[0,0],P[0,1],P[-1,0],P[-1,1]
    for i in range(len(p)-1):
        wd=max(2,min(9,1.2+math.sqrt(ac[i])/16)); a=((X[i]+.5)*4,(Y[i]+.5)*4); b=((X[i+1]+.5)*4,(Y[i+1]+.5)*4)
        dr.line([a,b],fill=(74,146,160),width=int(round(wd))); r=wd/2-.5
        dr.ellipse([b[0]-r,b[1]-r,b[0]+r,b[1]+r],fill=(74,146,160))
out=big.resize((W,H),Image.LANCZOS)
os.makedirs(OUTA,exist_ok=True); os.makedirs(OUTJ,exist_ok=True)
out.save(f'{OUTA}/terrain.jpg',quality=84,optimize=True,progressive=True)

# ---- 3D表示用データ R=高さ(陸)/深さ(海)の平方根 G=汀線からの符号つき距離(陸+) B=川岸からの距離
def sdf(m): return ndi.distance_transform_edt(m)-ndi.distance_transform_edt(~m)
rm=Image.new('L',(W*2,H*2),0); rd=ImageDraw.Draw(rm)
for p in riv:
    P=np.array(p,float); ac=np.maximum.accumulate(P[:,2])
    X=ndi.gaussian_filter1d(P[:,0],1.6,mode='nearest'); Y=ndi.gaussian_filter1d(P[:,1],1.6,mode='nearest')
    X[0],Y[0],X[-1],Y[-1]=P[0,0],P[0,1],P[-1,0],P[-1,1]
    for i in range(len(p)-1):
        wd=max(2,min(8,1.4+math.sqrt(ac[i])/20)); q=[((X[i]+.5)*4,(Y[i]+.5)*4),((X[i+1]+.5)*4,(Y[i+1]+.5)*4)]
        rd.line(q,fill=255,width=int(round(wd))); r=wd/2-.5; rd.ellipse([q[1][0]-r,q[1][1]-r,q[1][0]+r,q[1][1]+r],fill=255)
rs=sdf(np.asarray(rm)>127).reshape(H,2,W,2).mean((1,3))*.25      # km、川の中が+
cs=sdf(~water)*.5
cs=ndi.gaussian_filter(cs,.8)
hv=np.where(water,-np.minimum(ndi.gaussian_filter(Z,2),-1),np.maximum(ndi.gaussian_filter(Z,.7),1))
hv=np.where(lakes&~sea,4,hv)
R=np.sqrt(np.clip(np.abs(hv),0,2500)/2500)*255
G2=127.5+np.clip(cs/8,-1,1)*127.5; B=127.5+np.clip(rs/3,-1,1)*127.5
D=np.stack([R,G2,B],-1)
Image.fromarray(np.round(D).astype(np.uint8)).save(f'{OUTA}/terrain-l.png',optimize=True)
hh,ww=H//2*2,W//2*2
Image.fromarray(np.round(D[:hh,:ww].reshape(hh//2,2,ww//2,2,3).mean((1,3))).astype(np.uint8)).save(f'{OUTA}/terrain-s.png',optimize=True)

# ---- 移動判定の格子 0海 1川(舟が通る) 2平地 3丘陵 4山地
gw,gh=int(W*.5/CELL),int(H*.5/CELL); k=int(CELL*2)
wf=water[:gh*k,:gw*k].reshape(gh,k,gw,k).mean((1,3))
sl=np.hypot(gx,gy)[:gh*k,:gw*k].reshape(gh,k,gw,k).mean((1,3))/500*1000   # m/km
G=np.where(wf>=.5,0,np.where(sl<40,2,np.where(sl<120,3,4)))
for p in riv:
    for x,y,a in p:
        if a>=520 and z[min(y,h-1),min(x,w-1)]<130:
            i,j=min(int(y/CELL),gh-1),min(int(x/CELL),gw-1)
            if G[i,j]>1: G[i,j]=1
def carve(pts):
    for (a,b),(c,d) in zip(pts,pts[1:]):
        for t in np.linspace(0,1,40):
            x,y=rc(a+(c-a)*t,b+(d-b)*t,gw,gh); G[int(y),int(x)]=0
carve([(130.84,33.98),(130.90,33.93),(130.95,33.95),(131.05,33.97)])      # 関門
carve([(134.95,34.61),(135.05,34.62)]); carve([(134.62,34.24),(134.68,34.22)])
rows=[]
for r in G:
    s='';i=0
    while i<gw:
        j=i
        while j<gw and r[j]==r[i]: j+=1
        s+='abcde'[r[i]]+(str(j-i) if j-i>1 else ''); i=j
    rows.append(s)
with open(f'{OUTJ}/terrain.js','w') as f:
    f.write('// tools/build_terrain.py が生成。a海 b川 c平地 d丘陵 e山地 の連長圧縮\n')
    f.write(f'const TERRAIN={{lon0:{LON0},lon1:{LON1},lat0:{LAT0},lat1:{LAT1},kx:{KX},ky:{KY},cell:{CELL},w:{gw},h:{gh},rows:[\n'+',\n'.join(f"'{r}'" for r in rows)+']};\n')
print('grid',gw,gh,[int((G==i).sum()) for i in range(5)],'rivers',len(riv))
