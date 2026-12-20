# Generates public/assets/maps/valley.tmj (python3 art/maps/valley.py) and valley-meadow.tmj (... code): the river-valley
# test map. Tile ids come from the PixelLab tileset metadata, so re-running it after swapping a tileset keeps edges right.
import json, math, random, sys
MODE=sys.argv[1] if len(sys.argv)>1 else 'pixellab'  # 'pixellab': the T3 grass tileset; 'code': code-painted meadow
import os
R=os.path.dirname(os.path.abspath(__file__))+'/../../'
W,H=(72 if MODE=='pixellab' else 48),30
rnd=random.Random(7)
COLS=16
def meta(f): return json.load(open(R+'art/pixellab-p1/'+f))['tileset_data']['tiles']
def tid(t,off): b=t['bounding_box']; return (b['y']//16)*COLS + b['x']//16 + off
T1=meta('T1_grass_dirt.metadata.json'); T3=json.load(open(R+'art/pixellab-p1b/T3_meadow_dirt.metadata.json'))['tileset_data']['tiles']; T2=json.load(open(R+'art/pixellab-p1c/T2b_river_meadow.metadata.json'))['tileset_data']['tiles']; E1=json.load(open(R+'art/pixellab-p1c/E1b_cliff_meadow.metadata.json'))['tileset_data']['tiles']
E2=json.load(open(R+'art/pixellab-p2b/E2_terrace_cliff.metadata.json'))['tileset_data']['tiles']  # rust sandstone terrace, rows 14-21
K=('NW','NE','SW','SE')
t1={tuple(t['corners'][k] for k in K):tid(t,0) for t in T1}
t3={tuple(t['corners'][k] for k in K):(tid(t,0)+10*COLS) for t in T3}
t2={tuple(t['corners'][k] for k in K):tid(t,4) for t in T2}
T4=json.load(open(R+'art/pixellab-p2a/T4_forest_floor.metadata.json'))['tileset_data']['tiles']; T3d=json.load(open(R+'art/pixellab-p2a/T3_deep_water.metadata.json'))['tileset_data']['tiles']
t4={tuple(t['corners'][k] for k in K):tid(t,4)+10*COLS for t in T4}    # lower meadow g, upper forest floor f
t3d={tuple(t['corners'][k] for k in K):tid(t,8)+10*COLS for t in T3d}  # lower deep water k, upper shallow water w
# --- ground corners: d dirt, g grass, w water
def river_c(y): return 33+3.5*math.sin(y/4.5)+1.5*math.sin(y/2.1)
gc=[['g']*(W+1) for _ in range(H+1)]
for y in range(H+1):
    for x in range(W+1):
        if abs(x-river_c(y))<1.3: gc[y][x]='k'
        elif abs(x-river_c(y))<2.6: gc[y][x]='w'
        elif x>=50+2*math.sin(y/3)+1.5*math.sin(y/1.7): gc[y][x]='f'   # the forest east of the river
        elif ((x-12)/7.5)**2+((y-22)/4.2)**2<1: gc[y][x]='d'
        elif 21<=y<=23 and x<12: gc[y][x]='d'        # path from the left edge
        elif 14<=y<=22 and 15<=x<=17 and y+x>30: gc[y][x]='d'  # path up toward the plateau
# a stream that starts on the upper terrace, falls down both cliffs and ends in a pond (Fawndell reference)
TERRACES = MODE=='pixellab'
if TERRACES:
    for y in range(H+1):
        for x in range(W+1):
            if 6<=x<=8 and y<=9: gc[y][x]='w'                          # the stream on both terraces
            elif ((x-7)/3.4)**2+((y-14)/2.3)**2<1 and y>=12: gc[y][x]='w'  # the pond under the falls
# deep water only where every neighbouring corner is water, so deep never meets the bank
for y in range(H+1):
    for x in range(W+1):
        if gc[y][x]=='k' and any(gc[y+dy][x+dx] not in 'wk' for dy in (-1,0,1) for dx in (-1,0,1) if 0<=y+dy<=H and 0<=x+dx<=W): gc[y][x]='w'
# --- plateau corners: u raised, l low, t face
pc=[['l']*(W+1) for _ in range(H+1)]
for y in range(H+1):
    for x in range(W+1):
        bottom = 9 if x<10 else (7 if x<14 else 10)
        if 3<=x<=20 and y<=bottom: pc[y][x]='u'
for y in range(H,0,-1):
    for x in range(W+1):
        if pc[y][x]=='l' and pc[y-1][x]=='u': pc[y][x]='t'
# the upper terrace, on top of the plateau: same corner scheme, its own sandstone cliff (E2)
pc2=[['l']*(W+1) for _ in range(H+1)]
if TERRACES:
    for y in range(H+1):
        for x in range(W+1):
            if 4<=x<=12 and y<=4: pc2[y][x]='u'
    for y in range(H,0,-1):
        for x in range(W+1):
            if pc2[y][x]=='l' and pc2[y-1][x]=='u': pc2[y][x]='t'
# grass under the cliff faces (the face rows and the row below them); terrace tops keep their own ground
for y in range(H+1):
    for x in range(W+1):
        for g in (pc,pc2):
            if (not TERRACES and g is pc and pc[y][x]!='l') or g[y][x]=='t' or (y>0 and g[y-1][x]=='t'): gc[y][x]='g'
V={'l':0,'u':1,'t':2}
def e1(cx,cy,grid=None,TS=None,off=8):
    grid=grid or pc; TS=TS or E1
    def pv(x,y):
        if 0<=x<=W and 0<=y<=H: return V[grid[y][x]]
        return None
    best=None
    for t in TS:
        p=t['pattern_4x4']; ok=True; score=0
        for r in range(4):
            for c in range(4):
                want=p['row_%d'%r][c]
                if want==255: continue
                got=pv(cx-1+c,cy-1+r)
                if got is None: continue
                if got!=want: ok=False;break
                score+=1
            if not ok: break
        if ok and (best is None or score>best[0]): best=(score,t)
    if best: return tid(best[1],off), best[1]
    # centre only
    want=tuple(grid[cy+dy][cx+dx][0] for dy,dx in((0,0),(0,1),(1,0),(1,1)))
    for t in TS:
        if tuple(t['corners'][k][0] for k in K)==want: return tid(t,off),t
    return None,None
G=1  # firstgid
ground=[0]*(W*H); decor=[0]*(W*H); walls=[0]*(W*H); above=[0]*(W*H)
collide=set(); missing=0
for k,c in t2.items():
    if sum(v=='lower' for v in k)>=2: collide.add(c)
for t in E1:
    if 'transition' in t['corners'].values(): collide.add(tid(t,8))
for t in E2:
    if 'transition' in t['corners'].values(): collide.add(tid(t,0)+14*COLS)
collide.update(t3d.values())
cellkind=[['']*W for _ in range(H)]
for cy in range(H):
    for cx in range(W):
        p=[pc[cy][cx],pc[cy][cx+1],pc[cy+1][cx],pc[cy+1][cx+1]]
        p2=[pc2[cy][cx],pc2[cy][cx+1],pc2[cy+1][cx],pc2[cy+1][cx+1]]
        if any(v!='l' for v in p2) and not all(v=='u' for v in p2):  # the upper terrace's edge and face
            i,t=e1(cx,cy,pc2,E2,0)
            if i is None: raise SystemExit('no terrace tile at %d,%d'%(cx,cy))
            ground[cy*W+cx]=i+14*COLS+G; cellkind[cy][cx]='cliff'; continue
        if TERRACES and all(v=='u' for v in p): pass  # terrace top: meadow ground like below (the cliff sets share it)
        elif any(v!='l' for v in p):
            if TERRACES: i,t=e1(cx,cy,pc,E2,0); i=None if i is None else i+14*COLS  # both levels in the rust sandstone
            else: i,t=e1(cx,cy)
            if i is None: missing+=1; i=t1[('upper',)*4] if p.count('u')>=2 else t1[('upper',)*4]
            ground[cy*W+cx]=i+G; cellkind[cy][cx]='plateau' if all(v=='u' for v in p) else 'cliff'; continue
        c=[gc[cy][cx],gc[cy][cx+1],gc[cy+1][cx],gc[cy+1][cx+1]]
        if 'w' in c and 'd' in c: raise SystemExit('dirt touches water at %d,%d'%(cx,cy))
        if 'k' in c:
            if any(v not in 'wk' for v in c): raise SystemExit('deep water touches land at %d,%d'%(cx,cy))
            i=t3d[tuple('lower' if v=='k' else 'upper' for v in c)]; kind='water'
        elif 'f' in c:
            if any(v not in 'gf' for v in c): raise SystemExit('forest touches dirt or water at %d,%d'%(cx,cy))
            i=t4[tuple('upper' if v=='f' else 'lower' for v in c)]; kind='forest' if c.count('f')>=2 else 'edge'
        elif 'w' in c: i=t2[tuple('lower' if v=='w' else 'upper' for v in c)]; kind='water' if c.count('w')==4 else 'bank'
        else:
            i=t1[tuple('lower' if v=='d' else 'upper' for v in c)]; kind='dirt' if c.count('d')>=2 else 'grass'
            if MODE=='pixellab': i=t3[tuple('lower' if v=='d' else 'upper' for v in c)]
            elif c.count('g')==4 and rnd.random()<0.9: i=4*COLS+rnd.randrange(8)  # plain grass: one of the 8 fill variants
        ground[cy*W+cx]=i+G; cellkind[cy][cx]=kind
print('unmatched cliff cells',missing)
# --- decor scatter
def dcell(i): return (i//4)*COLS+12+i%4+G
def fcell(c,r): return (5+r)*COLS+c+G  # forest-decor sheet (art/tilesets/valley/layout.json)
PEB=range(0,13); TUFT=range(13,23); FLOW=range(23,31)
for cy in range(H):
    for cx in range(W):
        k=cellkind[cy][cx]; r=rnd.random()
        if k in('grass','plateau'):
            if r<0.05: decor[cy*W+cx]=dcell(rnd.choice(TUFT))
            elif r<0.09: decor[cy*W+cx]=dcell(rnd.choice(FLOW))
            elif r<0.11: decor[cy*W+cx]=dcell(rnd.choice(PEB))
        elif k=='dirt' and r<0.18: decor[cy*W+cx]=dcell(rnd.choice(PEB))
        elif k=='bank' and r<0.2: decor[cy*W+cx]=dcell(rnd.choice(PEB))
        elif k=='forest':
            if r<0.10: decor[cy*W+cx]=fcell(rnd.randrange(5),0)
            elif r<0.12 and cx+1<W and cellkind[cy][cx+1]=='forest' and not decor[cy*W+cx-1]:
                decor[cy*W+cx]=fcell(5,0); decor[cy*W+cx+1]=fcell(6,0)
            elif r<0.13 and cx+2<W and all(cellkind[cy][cx+j]=='forest' for j in (1,2)):
                for j in range(3): decor[cy*W+cx+j]=fcell(j,1)
# grass overhangs (D6) hanging from a grass edge onto the dirt below it, two cells wide
HANG=[(3,1),(5,1),(0,2),(2,2),(4,2),(6,2)]
for cy in range(1,H):
    for cx in range(W-1):
        if cellkind[cy][cx]==cellkind[cy][cx+1]=='dirt' and cellkind[cy-1][cx] in ('grass',) and cellkind[cy-1][cx+1]=='grass' \
           and not decor[cy*W+cx] and not decor[cy*W+cx+1] and rnd.random()<0.6:
            hx,hy=rnd.choice(HANG); decor[cy*W+cx]=fcell(hx,hy); decor[cy*W+cx+1]=fcell(hx+1,hy)
# mossy rocks (2x2: top row Above, bottom row Walls)
ROCK=[8*COLS+12+G,8*COLS+13+G,9*COLS+12+G,9*COLS+13+G]
collide.update({9*COLS+12,9*COLS+13})
rocks=[(6,19),(22,24),(27,12),(40,5),(42,25),(19,16)]
for x,y in rocks:
    assert cellkind[y][x] in('grass','dirt') and cellkind[y][x+1] in('grass','dirt'),(x,y,cellkind[y][x])
    above[(y-1)*W+x]=ROCK[0]; above[(y-1)*W+x+1]=ROCK[1]; walls[y*W+x]=ROCK[2]; walls[y*W+x+1]=ROCK[3]
    decor[y*W+x]=decor[y*W+x+1]=decor[(y-1)*W+x]=decor[(y-1)*W+x+1]=0
# --- objects
oid=[1]
def obj(**kw):
    o={'id':oid[0],'name':'','rotation':0,'visible':True,'width':0,'height':0}; o.update(kw); oid[0]+=1; return o
def pt(type_,x,y,props=None):
    o=obj(type=type_,x=x,y=y,point=True)
    if props: o['properties']=props
    return o
trees=[]
def bank_x(y,side): return (river_c(y/16)+side*3.6)*16
for y,side,kind in [(40,-1,'willow'),(150,1,'willow'),(300,-1,'willow'),(410,1,'willow'),(230,1,'alder'),(90,1,'alder'),(360,-1,'alder')]:
    trees.append(pt(kind,round(bank_x(y,side)),y))
for x,y,k in [(700,120,'alder'),(735,150,'alder'),(712,190,'young-oak'),(690,330,'alder'),(730,380,'spreading-oak'),(470,470,'alder'),
              (90,40,'alder'),(185,60,'young-oak'),(260,40,'alder'),(300,120,'round-bush'),(80,130,'berry-bush'),
              (40,330,'alder'),(250,440,'alder'),(290,460,'young-oak'),(180,250,'flowering-bush'),(70,440,'round-bush'),
              (420,250,'round-bush'),(600,40,'young-oak'),(640,250,'berry-bush')]:
    trees.append(pt(k,x,y))
# the forest: spruces inside, birches along its edge, undergrowth, ferns and dead wood between them
if MODE=='pixellab':
    placed=[]
    def free(x,y,d): return all((x-a)**2+(y-b)**2>=d*d for a,b in placed)
    def fx0(y): return (50+2*math.sin(y/16/3)+1.5*math.sin(y/16/1.7))*16
    for _ in range(4000):
        x=rnd.uniform(fx0(0)-40,W*16-8); y=rnd.uniform(40,H*16-4)
        inside=x-fx0(y)
        if inside<-40: continue
        if inside<24: k=rnd.choice(['birch','birch-twin','birch','fern-a','fern-b','undergrowth'])
        else: k=rnd.choice(['spruce','spruce','spruce','spruce-full','spruce-full','birch','undergrowth','low-bush','teal-bush','blueberry-bush','fern-a','fern-b','fern-c','leafy-bush']+(['stump','roots','fallen-log'] if rnd.random()<0.35 else []))
        d={'spruce':30,'spruce-full':28,'birch':24,'birch-twin':22,'undergrowth':20,'fallen-log':30,'stump':16,'roots':16}.get(k,14)
        if free(x,y,d):
            placed.append((x,y)); trees.append(pt(k,round(x),round(y)))
            if k.startswith('spruce') and rnd.random()<0.15: trees.append(pt('roots-trail',round(x)+3,round(y)+2))  # roots running off the trunk
        if len(placed)>=70: break
# accent trees on the open meadow, spaced out like the reference: pink blossom and orange autumn, plus low shrubs
if MODE=='pixellab':
    for x,y,k in [(360,340,'blossom-tree'),(500,445,'orange-tree'),(140,300,'orange-tree'),(380,60,'blossom-tree'),(640,150,'blossom-tree'),
                  (600,330,'weedy-bush'),(260,330,'leafy-bush'),(450,420,'low-bush'),(110,410,'weedy-bush')]:
        for dx,dy in [(0,0),(16,0),(-16,0),(0,16),(0,-16),(32,0),(-32,0),(0,32),(0,-32),(32,32),(-32,-32)]:  # nearest meadow spot
            cx,cy=int((x+dx)//16),int((y+dy-1)//16)
            if 0<=cx<W and 0<=cy<H and cellkind[cy][cx] in ('grass','plateau'): trees.append(pt(k,x+dx,y+dy)); break
grass=[]
def area(x,y,w,h,props): grass.append(obj(type='',x=x,y=y,width=w,height=h,properties=props))
# meadow grass over every grass cell, as row runs; golden patches and flower meadows in places
def patch(cx,cy):
    if ((cx-38)/5)**2+((cy-22)/4)**2<1 or ((cx-8)/6)**2+((cy-13)/3)**2<1 or ((cx-24)/4)**2+((cy-27)/2.5)**2<1: return 'autumn'
    if ((cx-12)/5)**2+((cy-3)/3)**2<1 or ((cx-44)/4)**2+((cy-10)/4)**2<1 or ((cx-20)/4)**2+((cy-15)/2)**2<1: return 'flowers'
    return 'grass'
for cy in range(H):
    cx=0
    while cx<W:
        k=cellkind[cy][cx]
        if k in('grass','plateau'):
            p=patch(cx,cy); x0=cx
            while cx<W and cellkind[cy][cx] in('grass','plateau') and patch(cx,cy)==p: cx+=1
            props=[{'name':'density','type':'float','value':22},{'name':'kind','type':'string','value':'golden' if p=='autumn' else 'meadow'}]
            props.append({'name':'flowers','type':'float','value':0.2 if p=='flowers' else 0.05})
            area(x0*16,cy*16,(cx-x0)*16,16,props)
        elif k=='bank':
            x0=cx
            while cx<W and cellkind[cy][cx]=='bank': cx+=1
            area(x0*16,cy*16,(cx-x0)*16,16,[{'name':'kind','type':'string','value':'reeds'},{'name':'density','type':'float','value':6}])
        else: cx+=1
ents=[pt('PlayerSpawn',200,352)]
if TERRACES:  # the falls over the two cliff faces where the stream tips over
    ents.append(obj(type='Waterfall',x=6*16+8,y=4*16+6,width=24,height=2*16+6))
    ents.append(obj(type='Waterfall',x=6*16+8,y=9*16+6,width=24,height=2*16+10))
def tl(id_,name,data): return {'id':id_,'name':name,'type':'tilelayer','width':W,'height':H,'x':0,'y':0,'opacity':1,'visible':True,'data':data}
def og(id_,name,objs): return {'id':id_,'name':name,'type':'objectgroup','draworder':'topdown','x':0,'y':0,'opacity':1,'visible':True,'objects':objs}
# wangset for painting dirt/grass/water in Tiled
cols={'lower':None}
wt=[]
def wid(k,a,b):
    m={'upper':2}; m2={'lower':a}
    v=[ (b if c=='upper' else a) for c in k]  # NW NE SW SE
    nw,ne,sw,se=v; return [0,ne,0,se,0,sw,0,nw]
for k,i in t1.items(): wt.append({'tileid':i,'wangid':wid(k,1,2)})
for v in range(8): wt.append({'tileid':4*COLS+v,'wangid':[0,2,0,2,0,2,0,2]})
for k,i in t3.items(): wt.append({'tileid':i,'wangid':wid(k,1,4)})
for k,i in t2.items():
    if all(c=='upper' for c in k): continue
    wt.append({'tileid':i,'wangid':wid(k,3,2)})
patch_ids={i for k,i in t1.items() if 'upper' in k}|{i for k,i in t2.items() if 'upper' in k}|set(range(4*COLS,4*COLS+8)) if MODE=='code' else set()
tiles=[]
for i in sorted(collide|patch_ids):
    pr=[]
    if i in collide: pr.append({'name':'collides','type':'bool','value':True})
    if i in patch_ids: pr.append({'name':'meadow','type':'bool','value':True})
    tiles.append({'id':i,'properties':pr})
for k,i in t4.items(): wt.append({'tileid':i,'wangid':wid(tuple('upper' if v=='upper' else 'lower' for v in k),4,5)})
for k,i in t3d.items(): wt.append({'tileid':i,'wangid':wid(k,6,3)})
ts={'firstgid':G,'name':'valley','image':'../tilesets/valley.png','imagewidth':256,'imageheight':352,'tilewidth':16,'tileheight':16,
    'tilecount':352,'columns':16,'margin':0,'spacing':0,'tiles':tiles,
    'wangsets':[{'name':'Valley ground','type':'corner','tile':-1,'colors':[
        {'name':'Dirt','color':'#d2ad80','tile':-1,'probability':1},{'name':'Grass','color':'#3f7a2e','tile':-1,'probability':1},{'name':'Water','color':'#549e9f','tile':-1,'probability':1},{'name':'Meadow','color':'#8ebe48','tile':-1,'probability':1},{'name':'Forest floor','color':'#4f4a1c','tile':-1,'probability':1},{'name':'Deep water','color':'#27596c','tile':-1,'probability':1}],'wangtiles':wt}]}
m={'compressionlevel':-1,'height':H,'width':W,'infinite':False,'orientation':'orthogonal','renderorder':'right-down','tiledversion':'1.11.0','type':'map','version':'1.10',
   'tilewidth':16,'tileheight':16,'properties':[{'name':'weather','type':'string','value':'haze' if MODE=='pixellab' else 'golden'}],'tilesets':[ts],
   'layers':[tl(1,'Ground',ground),tl(2,'Decor',decor),tl(3,'Walls',walls),tl(4,'Above',above),og(5,'Grass',grass),og(6,'Trees',trees),og(7,'Entities',ents)],
   'nextlayerid':8,'nextobjectid':oid[0]}
json.dump(m,open(R+'public/assets/maps/'+('valley' if MODE=='pixellab' else 'valley-meadow')+'.tmj','w'),indent=1)
print('ok',len(trees),'trees')
