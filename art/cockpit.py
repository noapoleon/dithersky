# The cockpit, as pixel art: low-poly parts with pixel textures, rendered at one dot per art pixel (480 x 300 for a 1440 x 900 window).
# It writes two pictures of each part, with the keys up and with the keys pressed, and where every screen and key is.
#   blender -b --python-exit-code 1 -P art/cockpit.py && npm run hull
import bpy, bmesh, math, sys, random, os
from mathutils import Vector, Matrix, Euler
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); OUT=HERE+'/out/'; os.makedirs(OUT,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; rnd=random.Random(7); nr=np.random.default_rng(5)
DENS=40 # dots on the metal per unit: one for each dot of the picture, at a distance of 8
# ---- textures: 128 dots, tiled
def img(name,a):
    h,w=a.shape[:2]; i=bpy.data.images.new(name,w,h); px=np.ones((h,w,4),np.float32); px[...,:3]=a[::-1]; i.pixels.foreach_set(px.ravel()); i.pack(); return i
RAMP=[tuple(int(h[k:k+2],16)/255 for k in(1,3,5)) for h in('#0b0c0f','#16171b','#212327','#2f3135','#424549','#585b5f','#6d6f72','#8a8985','#a8a49d','#c8c2b7')]
def shade(v):
    v=np.clip(v,0,9); lo=np.floor(v).astype(int); hi=np.minimum(lo+1,9); k=(v-lo)[...,None]; R=np.array(RAMP); return R[lo]*(1-k)+R[hi]*k
def plate(base,n=128,lines=True,rivets=True,wear=10,seed=1):
    r=np.random.default_rng(seed); v=np.full((n,n),base,float)+np.round(r.random((n,n))*2)*.18-.18
    big=r.random((n//8,n//8)); v+=np.kron(big,np.ones((8,8)))*.35
    if lines:
        for y in(0,64): v[y,:]=base-2.4; v[y+1,:]+=1.1
        for x in(0,): v[:,x]=base-2.4; v[:,x+1]+=1.1
        v[:64,80]=base-2.2; v[:64,81]+=.9
    if rivets:
        for y in(5,58,69,122):
            for x in range(6,128,24): v[y:y+2,x:x+2]=base+2; v[y+1,x+1]=base-1.6; v[y+2,x:x+2]=base-2
    for _ in range(wear):
        x,y,l=r.integers(0,n),r.integers(0,n),r.integers(3,12); s=r.choice([-1,0,1])
        for k in range(l): v[(y+(k//2)*s)%n,(x+k)%n]=base+(2.2 if _%3 else -1.8)
    return shade(v)
def ridges(base,n=128):
    v=np.full((n,n),base,float); v[:,::4]=base-3; v[:,1::4]=base-2.4; v[:,2::4]=base+1.2; return shade(v)
def edge(base,seed):
    r=np.random.default_rng(seed); v=np.full((128,128),base,float); v+=np.kron(r.random((32,32)),np.ones((4,4)))*1.5; c=r.random((128,128)); v[c>.93]+=2.2; v[c<.05]-=2.5; return shade(v)
I={'plate':img('plate',plate(4.3,seed=1)),'dark':img('dark',plate(3.0,seed=2,wear=7)),'light':img('light',plate(5.4,lines=False,rivets=False,wear=5,seed=3)),'key':img('key',plate(8.0,lines=False,rivets=False,wear=3,seed=4)),'white':img('white',plate(9,lines=False,rivets=False,wear=2,seed=5)),'ridge':img('ridge',ridges(4)),'edge':img('edge',edge(6.2,6)),'kedge':img('kedge',edge(8,7))}
hz=np.full((128,128),2.4); yy,xx=np.mgrid[0:128,0:128]; h=shade(hz+nr.random((128,128))*.4); band=((xx+yy)//8)%2==0; h[band]=np.array([.50,.36,.13])*(.85+nr.random((band.sum(),1))*.2); ch=nr.random((32,32)); ch=np.kron(ch,np.ones((4,4)))>.86; h[ch]=shade(np.full(ch.sum(),4.2)); I['stripe']=img('stripe',h)
def mat(name,image=None,emit=0,rough=.55,metal=.55,color=None,alpha=False):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; p=n['Principled BSDF']; p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    if image:
        t=n.new('ShaderNodeTexImage'); t.image=image; t.interpolation='Closest'; 
        if emit:
            p.inputs['Base Color'].default_value=(.004,.004,.005,1); l.new(t.outputs['Color'],p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value=emit; p.inputs['Coat Weight'].default_value=.12; p.inputs['Coat Roughness'].default_value=.12
        else: l.new(t.outputs['Color'],p.inputs['Base Color'])
        if alpha: l.new(t.outputs['Alpha'],p.inputs['Alpha']); t.extension='CLIP'
    elif color:
        p.inputs['Base Color'].default_value=(*color,1)
        if emit: p.inputs['Emission Color'].default_value=(*color,1); p.inputs['Emission Strength'].default_value=emit
    return m
M={k:mat(k,i,metal=.35 if k in('key','white','kedge') else .5,rough=.5) for k,i in I.items()}
M['rubber']=mat('rubber',color=(.012,.012,.014),rough=.75,metal=0); M['lit']=mat('lit',color=(1,.235,.025),emit=1.25); M['off']=mat('off',color=(.02,.012,.008),rough=.3,metal=0); M['chrome']=mat('chrome',color=(.16,.155,.15),rough=.35,metal=1)
# ---- geometry
def node(parent=None,loc=(0,0,0),rot=(0,0,0)):
    o=bpy.data.objects.new('node',None); sc.collection.objects.link(o); o.parent=parent; o.location=loc; o.rotation_euler=Euler([math.radians(a) for a in rot],'XYZ'); return o
def finish(bm,name,mats,parent,loc,rot,off=None):
    off=off or (rnd.random()*4,rnd.random()*4); uv=bm.loops.layers.uv.new('UVMap'); bm.normal_update()
    for f in bm.faces:
        nx,ny,nz=[abs(c) for c in f.normal]
        for l in f.loops:
            x,y,z=l.vert.co; u,v=((x,z) if ny>=nx and ny>=nz else (y,z) if nx>=nz else (x,y)); l[uv].uv=((u+off[0])*DENS/128,(v+off[1])*DENS/128)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
    for m in mats: me.materials.append(M[m])
    o.parent=parent; o.location=loc; o.rotation_euler=Euler([math.radians(a) for a in rot],'XYZ'); return o
def box(w,d,h,loc=(0,0,0),m='plate',e='edge',ch=.05,cut=0,parent=None,rot=(0,0,0),taper=1,top=None):
    """A chamfered box. `cut` slices its four corners as seen from the front; `taper` makes the back smaller."""
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts:
        k=taper if v.co.y>0 else 1; v.co=Vector((v.co.x*w*k,v.co.y*d,v.co.z*h*k))
    if cut: bmesh.ops.bevel(bm,geom=[x for x in bm.edges if abs((x.verts[0].co-x.verts[1].co).normalized().y)>.5],offset=cut,segments=1,affect='EDGES')
    bm.normal_update(); keep=set(bm.faces)
    if ch:
        r=bmesh.ops.bevel(bm,geom=list(bm.edges),offset=ch,segments=1,affect='EDGES',clamp_overlap=True)
        for f in r['faces']: f.material_index=1
    if top:
        for f in bm.faces:
            if f.material_index==0 and abs(f.normal.y)<.5: f.material_index=2
    return finish(bm,'box',[m,e]+([top] if top else []),parent,loc,rot)
def rod(a,b,r,m='chrome',n=8,parent=None):
    a,b=Vector(a),Vector(b); bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r,depth=(b-a).length); q=(b-a).to_track_quat('Z','Y'); bmesh.ops.transform(bm,matrix=Matrix.Translation((a+b)/2)@q.to_matrix().to_4x4(),verts=bm.verts); return finish(bm,'rod',[m],parent,(0,0,0),(0,0,0))
def hose(pts,r,m='rubber',parent=None,n=14):
    P=[Vector(p) for p in pts]; c=[]
    for i in range(n+1):
        t=i/n; q=list(P)
        while len(q)>1: q=[q[k].lerp(q[k+1],t) for k in range(len(q)-1)]
        c.append(q[0])
    for i in range(n): rod(c[i],c[i+1]+(c[i+1]-c[i])*.12,r*(1.22 if i%2 else 1),m,6,parent)
def bolt(x,z,y,parent,r=.05):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=6,radius1=r,radius2=r*.8,depth=.05); bmesh.ops.rotate(bm,matrix=Matrix.Rotation(math.radians(90),3,'X'),verts=bm.verts); finish(bm,'bolt',['kedge'],parent,(x,y,z),(0,0,0))

# ---- layout: everything is placed by art pixel, counted from the top left of the picture
import json
TAN=math.tan(math.radians(25)); S=lambda y:2*y*TAN/300; PARTS={}; SLOTS={}; cur=None
def part(name):
    global cur
    cur=bpy.data.collections.new(name); sc.collection.children.link(cur); PARTS[name]=cur; SLOTS[name]={}
def keep():
    """Moves what was just made into the current part."""
    for o in list(sc.collection.objects):
        sc.collection.objects.unlink(o); cur.objects.link(o)
def at(x,y,d): return ((x-240)*S(d),d,(150-y)*S(d))
def slot(name,w,h,parent,y,m='glass'):
    o=box(w,.002,h,(0,y,0),m,m,0,0,parent); o['slot']=name; return o
M['glass']=mat('glass',color=(1,.36,.09),emit=.5); M['pit']=mat('pit',color=(.006,.006,.008),metal=0)
def monitor(name,r,d=8,handle=0,fins=True):
    x,y,w,h=r; s=S(d-.2); W,H=w*s,h*s; c=at(x+w/2,y+h/2,d-.2); p=node(None,(c[0],d,c[2])); b=.17; k=.34
    box(W+2*b,.16,H+2*b,(0,.1,0),'plate','edge',.045,.2,p)
    for q in(-1,1): box(b,k,H+2*b-.36,(q*(W/2+b/2),-.06,0),'dark','edge',.035,0,p,top='ridge')
    for q in(-1,1): box(W+2*b-.36,k+(.14 if q>0 else 0),b,(0,-.06-(.07 if q>0 else 0),q*(H/2+b/2)),'plate','edge',.035,0,p)
    for i in(-1,1):
        for j in(-1,1): box(.3,k+.06,.3,(i*(W/2+b/2-.04),-.06,j*(H/2+b/2-.04)),'light','kedge',.045,.09,p); bolt(i*(W/2+b/2),j*(H/2+b/2),-.06-k/2-.045,p,.05)
    if fins: box(W*.86,.9,H*.8,(0,.6,0),'dark','edge',.06,.14,p,taper=.85,top='ridge')
    slot(name,W,H,p,-.2)
    if handle:
        X=handle*(W/2+b+.16); rod((X,-.05,-H*.3),(X,-.05,H*.3),.05,'chrome',8,p)
        for j in(-1,1): rod((X,-.05,j*H*.3),(X-handle*.2,.02,j*H*.3),.05,'chrome',8,p)
    return p
def key(name,r,d=7.6,m='key',depth=.2,lit=False):
    """`r` is the face of the key. What shows of its sides comes from the perspective."""
    x,y,w,h=r; f=d-.02-depth; s=S(f); c=at(x+w/2,y+h/2,f); W,H=(w-.6)*s,(h-.6)*s
    back=S(d); z=at(x+w/2,y+h/2,d); box(W*back/s*1.02+.03,.05,H*back/s*1.02+.03,(c[0]*d/f,d+.01,c[2]*d/f),'rubber','rubber',0)
    o=box(W,depth,H,(c[0],f+depth/2,c[2]),m,'kedge',.045,.05); o['key']=name
    if lit: l=box(W*.6,.03,.04,(c[0],f-.01,c[2]-H/2+.11),'lit','lit',0); l['key']=name
def deck(r,d=7.6,thick=.5,foot=True):
    x0,y0,x1,y1=r; s=S(d); c=at((x0+x1)/2,(y0+y1)/2,d); W,H=(x1-x0)*s,(y1-y0)*s
    box(W,thick,H,(c[0],d+thick/2+.06,c[2]),'plate','edge',.07,.2,top='ridge'); box(W-.16,.06,H-.16,(c[0],d+.04,c[2]),'dark','edge',.02,.12)
    if foot: box(W*.86,1.1,1.2,(c[0],d+.9,c[2]-H/2-.1),'dark','edge',.06,.1)
def strut(a,b,w=.22): # a square beam between two points
    a,b=Vector(a),Vector(b); m=(a+b)/2; o=box(w,(b-a).length,w*1.3,m,'dark','edge',.04); o.rotation_euler=(b-a).to_track_quat('Y','Z').to_euler()

part('tl'); monitor('facts',(15,10,84,48)); c=at(57,10,8)
for k in(-.55,.55): strut((c[0]+k,8.7,c[2]+.1),(c[0]+k*.8,9.6,c[2]+1.6)); rod((c[0]+k-.2,8.45,c[2]-.12),(c[0]+k+.2,8.45,c[2]-.12),.13,'chrome',8)
hose([at(92,52,8.6),at(116,70,8.7),at(118,20,8.8),at(108,-14,9)],.07); hose([at(88,50,8.7),at(126,62,8.9),at(112,14,9),at(100,-14,9)],.05); keep()

part('tr'); monitor('music',(381,10,84,40)); c=at(423,10,8)
for k in(-.55,.55): strut((c[0]+k,8.7,c[2]+.1),(c[0]+k*.8,9.6,c[2]+1.6)); rod((c[0]+k-.2,8.45,c[2]-.12),(c[0]+k+.2,8.45,c[2]-.12),.13,'chrome',8)
deck((377,58,469,80),7.8,.4,False)
for i,n in enumerate(('play','next','mute')): key('music-'+n,(381+i*17,61,16,15),7.8,depth=.14)
p=at(450,68.5,7.7); slot('volume',30*S(7.7),12*S(7.7),node(None,p),0,'pit')
hose([at(388,46,8.6),at(364,66,8.7),at(362,20,8.8),at(372,-14,9)],.07); hose([at(392,46,8.7),at(354,58,8.9),at(368,14,9),at(380,-14,9)],.05); keep()

part('tc'); monitor('types',(145,7,190,16),8.1,fins=False)
for x in(176,304): strut((at(x,8,8.5)),(at(x,-30,9.4)))
keep()

def stalk(s,x):
    a,b=at(x,236,8.5),at(x+s*4,262,8.3); rod(a,b,.17,'chrome',8); box(.62,.5,.5,(a[0],8.6,a[2]),'dark','edge',.06,.1); hose([at(x-s*12,232,8.6),at(x-s*30,240,8.6),at(x-s*28,262,8.5),at(x-s*16,272,8.4)],.075)
part('bl'); stalk(-1,58); monitor('place',(14,174,92,60),8,handle=1); deck((4,256,123,299))
for i,n in enumerate(('style','motion','presets','random')): key('open-'+n,(9+i*28,262,26,30))
keep()
part('br'); stalk(1,422); monitor('view',(374,174,92,60),8,handle=-1); deck((357,256,476,299)); key('open-photo',(362,262,32,30),m='white',depth=.26,lit=True)
for i,n in enumerate(('undo','redo','card','share')): key(n,(398+i*18.3,261.5,16.6,14.6),depth=.15)
for i,n in enumerate(('help','maths','github','hide')): key(n,(398+i*18.3,278.5,16.6,14.6),depth=.15)
keep()
part('bc'); deck((138,266,342,299),7.5,.5); key('play',(146,272,20,19),7.5,depth=.14); p=at(253,281.5,7.42); slot('time',162*S(7.42),19*S(7.42),node(None,p),0,'pit')
for s,x in((-1,140),(1,340)): c=at(x,282,7.5); box(.24,.62,.86,(c[0],7.7,c[2]),'light','kedge',.06,.08); bolt(c[0],c[2],7.37,None,.05)
keep()
part('tablet'); monitor('page',(120,144,240,108),8.1)
for x in(170,310): strut(at(x,250,8.6),at(x,330,8.6),.34)
keep()

# ---- light: a lamp above, blue from space at both sides, and the sun on the top edges
def light(loc,target,power,col,size):
    l=bpy.data.lights.new('l','AREA'); l.energy=power; l.color=col; l.size=size; o=bpy.data.objects.new('l',l); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
L=[light((-2.5,1.5,6.5),(0,8.5,-1.5),860,(1,.94,.85),1),light((9,13,2),(3,7,-1),330,(.45,.55,1),2.5),light((-9,13,1),(-3,7,-1),330,(.45,.55,1),2.5),light((0,0,-3.5),(0,8,1.5),190,(1,.8,.62),3)]
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.04,.045,.06,1)
cam=bpy.data.cameras.new('c'); cam.sensor_fit='VERTICAL'; cam.angle=math.radians(50); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); co.rotation_euler=(math.pi/2,0,0); sc.camera=co
sc.render.engine='CYCLES'; pr=bpy.context.preferences.addons['cycles'].preferences
for kind in('HIP','OPTIX','CUDA','ONEAPI','METAL'):
    try: pr.compute_device_type=kind; pr.get_devices()
    except Exception: continue
    for d in pr.devices: d.use=d.type==kind
    if any(d.use for d in pr.devices): sc.cycles.device='GPU'; break
# One ray bundle through the middle of each dot: hard edges, no blending between neighbours
sc.cycles.pixel_filter_type='BOX'; sc.cycles.filter_width=.01; sc.cycles.samples=600; sc.cycles.use_denoising=False; sc.cycles.max_bounces=5; sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'; sc.render.resolution_x,sc.render.resolution_y=480,300; sc.render.image_settings.color_mode='RGBA'
def shoot(name): sc.render.filepath=OUT+name+'.png'; bpy.ops.render.render(write_still=True)
def only(n):
    for k,c in PARTS.items(): c.hide_render=k!=n
keys=[o for o in bpy.data.objects if 'key' in o]
if '--' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index('--')+1])
for n in PARTS: only(n); shoot(n)
for o in keys: o.location.y+=.1 if 'photo' not in o['key'] else .14
for n in('tr','bl','br','bc'): only(n); shoot(n+'-down')
for o in keys: o.location.y-=.1 if 'photo' not in o['key'] else .14
# Where things are: every slot and key in a flat colour of its own, the rest black
ids={}; black=mat('black',color=(0,0,0),emit=.0)
def flat(i):
    m=bpy.data.materials.new('id'); m.use_nodes=True; n=m.node_tree.nodes; n.clear(); e=n.new('ShaderNodeEmission'); o=n.new('ShaderNodeOutputMaterial'); g=(((i*12+15)/255+.055)/1.055)**2.4; e.inputs[0].default_value=(g,1,0,1); m.node_tree.links.new(e.outputs[0],o.inputs[0]); return m
for n in('glass','pit','lit','stripe'): pass
for o in [x for x in bpy.data.objects if x.type=='MESH']:
    nm=o.get('slot') or o.get('key'); m=black
    if nm: ids.setdefault(nm,len(ids)%19); m=flat(ids[nm])
    for k in range(len(o.data.materials)): o.data.materials[k]=m
for l in L: l.hide_render=True
bg.inputs[1].default_value=0; sc.cycles.samples=1; sc.cycles.max_bounces=0
for n in PARTS: only(n); shoot(n+'-map')
json.dump({n:{(o.get('slot') or o.get('key')):ids[o.get('slot') or o.get('key')] for o in c.objects if 'slot' in o or 'key' in o} for n,c in PARTS.items()},open(OUT+'ids.json','w'))

# ---- pack: cut to size, a fixed set of colours, and the places of screens and keys as JSON
def load(n):
    i=bpy.data.images.load(OUT+n+'.png'); a=np.empty(300*480*4,np.float32); i.pixels.foreach_get(a); return a.reshape(300,480,4)[::-1].copy()
def hexes(t): return np.array([[int(h[k:k+2],16)/255 for k in(0,2,4)] for h in t.split()])
# Grey from the ramp of the app, the same in the blue light of space, worn paint, and what glows
PAL=hexes('0b0c0f 101114 16171b 1b1d21 212327 282a2e 2f3135 383a3e 424549 4d5054 585b5f 626568 6d6f72 7b7c7b 8a8985 999690 a8a49d b8b3aa c8c2b7 e4dfd5 faf7f0  1a2033 252e49 34405f 48567a 6475a0 8b9cc8 bccaf0  2b2110 45351a 5e4923 7a6030  3a2415 6e3d1c b84a22 ff8a2e ffb66b ffd696')
def snapc(a):
    c=a[...,:3].reshape(-1,3); w=np.array([.9,1.2,.8]); out=np.empty_like(c)
    for k in range(0,len(c),20000): d=((c[k:k+20000,None]-PAL[None])*w)**2; out[k:k+20000]=PAL[d.sum(2).argmin(1)]
    b=a.copy(); b[...,:3]=out.reshape(a[...,:3].shape); b[...,3]=(a[...,3]>.5); b[b[...,3]==0]=0; return b
def store(name,a):
    h,w=a.shape[:2]; i=bpy.data.images.new(name,w,h,alpha=True); i.pixels.foreach_set(a[::-1].astype(np.float32).ravel()); i.filepath_raw=DEST+name+'.png'; i.file_format='PNG'; i.save()
DEST=os.path.join(HERE,'..','src','hull','')
ids=json.load(open(OUT+'ids.json')); layout={}
for n in PARTS:
    m=load(n+'-map'); up=load(n); idx=np.where((m[...,1]>.9)&(m[...,3]>.5),np.round((m[...,0]*255-15)/12),-1); ys,xs=np.nonzero(up[...,3]>.5); x0,y0,x1,y1=xs.min(),ys.min(),xs.max()+1,ys.max()+1
    slots={}
    for name,i in ids[n].items():
        yy,xx=np.nonzero(idx==i)
        if not len(yy): print('HIDDEN',n,name); continue
        slots[name]=[int(xx.min()-x0),int(yy.min()-y0),int(xx.max()-xx.min()+1),int(yy.max()-yy.min()+1)]
    glass={'facts','music','types','place','view','page'}; dark=np.isin(idx,[i for k,i in ids[n].items() if k in glass|{'volume','time'}]); layout[n]={'box':[int(x0),int(y0),int(x1-x0),int(y1-y0)],'slots':slots}
    for f in(n,n+'-down'):
        if f!=n and not os.path.exists(OUT+f+'.png'): continue
        a=snapc(load(f)); a[dark,:3]=PAL[0]; store(f,a[y0:y1,x0:x1])
json.dump(layout,open(DEST+'layout.json','w'),indent=1); print('PACKED')
