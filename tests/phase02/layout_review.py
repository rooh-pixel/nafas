import math
DEG=math.pi/180
fov=38; th=math.tan(fov*DEG/2)
home=dict(az=-2.5,r=9.4,y=0.5,ty=0.1)
scenes=dict(
 intro=dict(az=-2.5,r=9.4,y=0.5,ty=0.1,spread=1,glow=1,frm=dict(az=3.5,r=12.8,y=0.05,ty=0.1)),
 evidence=dict(az=8.5,r=8.3,y=0.4,ty=0.05,spread=0.92),
 forgiveness=dict(az=0.5,r=8.8,y=0.3,ty=0,spread=0.82),
 success=dict(az=-5,r=11.4,y=1.55,ty=0.15,spread=1.2),
 instagram=dict(az=0,r=10.6,y=0.9,ty=0.1,spread=1.1))
props=[dict(fx=-0.92,fw=0.14,h=8,y=0.2,z=1.6,ry=0.22),dict(fx=0.92,fw=0.18,h=10,y=-0.3,z=-1.4,ry=-0.2),dict(fx=-0.78,fw=0.14,h=11,y=0.5,z=-7.5,ry=0.12)]
panels=[dict(w=7,h=10,x=-5.6,y=0.4,z=-3,ry=0.34),dict(w=8,h=11,x=6.2,y=-0.4,z=-6.5,ry=-0.3),dict(w=13,h=7.5,x=0.4,y=1.2,z=-11,ry=0.04)]

def resolve(s,aspect,mobile):
    k=0.6 if mobile else 1
    lat=min(1,max(0.4,aspect/(16/9)))
    return dict(az=(home['az']+(s['az']-home['az'])*k*lat)*DEG, r=home['r']+(s['r']-home['r'])*k,
                y=home['y']+(s['y']-home['y'])*k, ty=home['ty']+(s['ty']-home['ty'])*k, spread=s['spread'])

def project(p,cam,tgt,aspect):
    # camera basis
    f=[tgt[i]-cam[i] for i in range(3)]; n=math.sqrt(sum(v*v for v in f)); f=[v/n for v in f]
    up=[0,1,0]
    r=[f[1]*up[2]-f[2]*up[1], f[2]*up[0]-f[0]*up[2], f[0]*up[1]-f[1]*up[0]]; n=math.sqrt(sum(v*v for v in r)); r=[v/n for v in r]
    u=[r[1]*f[2]-r[2]*f[1], r[2]*f[0]-r[0]*f[2], r[0]*f[1]-r[1]*f[0]]
    d=[p[i]-cam[i] for i in range(3)]
    x=sum(d[i]*r[i] for i in range(3)); y=sum(d[i]*u[i] for i in range(3)); z=sum(d[i]*f[i] for i in range(3))
    if z<=0.05: return None
    return (x/(z*th*aspect), y/(z*th))

def ray_plane_z(cam,tgt,aspect,ndc,zplane):
    f=[tgt[i]-cam[i] for i in range(3)]; n=math.sqrt(sum(v*v for v in f)); f=[v/n for v in f]
    up=[0,1,0]
    r=[f[1]*up[2]-f[2]*up[1], f[2]*up[0]-f[0]*up[2], f[0]*up[1]-f[1]*up[0]]; n=math.sqrt(sum(v*v for v in r)); r=[v/n for v in r]
    u=[r[1]*f[2]-r[2]*f[1], r[2]*f[0]-r[0]*f[2], r[0]*f[1]-r[1]*f[0]]
    d=[f[i]+ndc[0]*th*aspect*r[i]+ndc[1]*th*u[i] for i in range(3)]
    t=(zplane-cam[2])/d[2]
    return (cam[0]+d[0]*t, cam[1]+d[1]*t)

viewports=[("desktop 1600x900",1600/900,False),("laptop 1440x900",1440/900,False),("phone 390x844",390/844,True),("phone landscape 844x390",844/390,True)]
issues=[]
for vn,aspect,mob in viewports:
    layout=min(1,max(0.5,aspect/(16/9)))
    # backdrop size: sized for cameraZ=13.5
    dist=13.5+24; bh=2*th*dist*1.6; bw=bh*aspect
    print(f"\n== {vn} (aspect {aspect:.2f}) backdrop {bw:.1f}x{bh:.1f}")
    for name,s in scenes.items():
        poses=[("rest",resolve(s,aspect,mob))]
        if name=="intro":
            fr=dict(s,**s['frm']); poses.append(("start",resolve(fr,aspect,mob)))
        for tag,pz in poses:
            for off in (0,-0.55 if not mob else -0.28,0.55 if not mob else 0.28):
                cam=[pz['r']*math.sin(pz['az']),pz['y']+off,pz['r']*math.cos(pz['az'])]
                tgt=[0,pz['ty']+off,0]
                # backdrop coverage at z=-24: frustum corners
                worst=0
                for nd in [(-1,-1),(1,-1),(-1,1),(1,1)]:
                    x,y=ray_plane_z(cam,tgt,aspect,nd,-24)
                    worst=max(worst,abs(x)/(bw/2),abs(y)/(bh/2))
                if worst>0.98: issues.append((vn,name,tag,off,"backdrop edge visible",round(worst,2)))
            # props / panels projected (no scroll offset)
            cam=[pz['r']*math.sin(pz['az']),pz['y'],pz['r']*math.cos(pz['az'])]; tgt=[0,pz['ty'],0]
            sp=pz['spread']
            row=[]
            for i,p in enumerate(props):
                halfw=th*max(0.5,home['r']-p['z'])*aspect
                fx=max(-1.05,min(1.05,p['fx']*sp)); cx=fx*halfw; w=max(0.01,p['fw']*2*halfw)
                ndcs=[]
                for dx in (-w/2,w/2):
                    q=project([cx+dx*math.cos(p['ry']),p['y'],p['z']-dx*math.sin(p['ry'])],cam,tgt,aspect)
                    if q: ndcs.append(q[0])
                if ndcs:
                    lo,hi=min(ndcs),max(ndcs)
                    row.append(f"P{i}[{lo:+.2f},{hi:+.2f}]")
                    if hi<-1.0 or lo>1.0: issues.append((vn,name,tag,0,f"prop {i} fully off-screen",(round(lo,2),round(hi,2))))
                    # prop intruding on centre text column (|ndc|<0.45)
                    if lo>-0.45 and hi<0.45 or (lo<0.45 and hi>-0.45): issues.append((vn,name,tag,0,f"prop {i} overlaps centre column",(round(lo,2),round(hi,2))))
            pl=[]
            for i,p in enumerate(panels):
                q=project([p['x']*layout*sp,p['y'],p['z']],cam,tgt,aspect)
                pl.append(f"pan{i}x={q[0]:+.2f}" if q else f"pan{i}=behind")
            print(f"  {name:11s}{tag:5s} {' '.join(row)} | {' '.join(pl)}")
print("\nISSUES:")
seen=set()
for i in issues:
    if i not in seen: print(" ",i); seen.add(i)
if not issues: print("  none")
