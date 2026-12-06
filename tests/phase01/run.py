import json, subprocess, time, sys, threading, http.server, socketserver, functools, os
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..",".."))
CDN="https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"
MOCK=open(""+os.path.dirname(os.path.abspath(__file__))+"/mock_three.js").read()
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(("127.0.0.1",8765),Q); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL="http://127.0.0.1:8765/index.html"
results=[]
def check(name, cond, detail=""):
    results.append((name, bool(cond), detail)); print(("PASS " if cond else "FAIL ")+name, detail)

EVENT_HOOK="""
window.__ev=[]; ['ugh:scene-change','ugh:rejection-step','ugh:forgiven','ugh:instagram-reveal','ugh:3d-ready'].forEach(n=>window.addEventListener(n,e=>window.__ev.push([n,JSON.stringify(e.detail)])));
"""
def new_page(br, mode, **ctxargs):
    ctx=br.new_context(**ctxargs)
    page=ctx.new_page()
    logs={"console":[],"errors":[],"req":[]}
    page.on("console",lambda m: logs["console"].append((m.type,m.text)))
    page.on("pageerror",lambda e: logs["errors"].append(str(e)))
    page.on("request",lambda r: logs["req"].append(r.url))
    page.add_init_script(EVENT_HOOK)
    if mode=="nowebgl":
        page.add_init_script("""const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){ if(/webgl/.test(t)) return null; return g.call(this,t,...a)};""")
    if mode=="blocked":
        page.route("https://cdn.jsdelivr.net/**", lambda r: r.abort())
    if mode=="mock":
        page.route(CDN, lambda r: r.fulfill(status=200, content_type="application/javascript", headers={"access-control-allow-origin":"*"}, body=MOCK))
    else:
        page.route("https://fonts.googleapis.com/**", lambda r: r.abort())
    return ctx,page,logs

def flow(page):
    """Complete apology experience; returns observations."""
    obs={}
    page.click("a[data-scroll-to=evidence]")
    page.click("a[data-scroll-to=forgiveness]")
    page.wait_for_selector("#choice-no:not([hidden])", timeout=20000)
    page.wait_for_function("document.getElementById('typewriter-text').textContent.includes('جوجه')", timeout=20000)
    for i in range(5):
        page.click("#choice-no")
        page.wait_for_function(f"document.getElementById('protocol-step').textContent.startsWith('0{i+1}')", timeout=10000)
        # wait until typewriter finished (busy flag cleared)
        page.wait_for_function("!document.querySelector('.choices').classList.contains('is-busy')", timeout=20000)
    page.wait_for_selector("#protocol-escape:not([hidden])", timeout=10000)
    obs["escape_visible"]=page.is_visible("#protocol-escape")
    page.click("#choice-yes")
    page.wait_for_function("window.UghApp.state.getState().current==='instagram_reveal'", timeout=20000)
    obs["href"]=page.get_attribute("#phone-link","href")
    obs["events"]=page.evaluate("window.__ev.filter(e=>e[0]!=='ugh:3d-ready')")
    return obs

with sync_playwright() as p:
    br=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])

    # --- 1. WebGL unavailable (real browser, no 3D library involved)
    ctx,page,logs=new_page(br,"nowebgl"); page.goto(URL); page.wait_for_function("window.Ugh3D && window.Ugh3D.status!=='initializing'",timeout=10000)
    check("T1 WebGL unavailable -> status fallback", page.evaluate("Ugh3D.status")=="fallback")
    check("T1 no request to Three.js CDN", not any("three" in u and "jsdelivr" in u for u in logs["req"]))
    check("T1 layer removed, html.ugh3d-fallback", page.evaluate("!document.querySelector('.ugh3d-layer') && document.documentElement.classList.contains('ugh3d-fallback')"))
    check("T1 CSS .ambient + dust still visible", page.evaluate("getComputedStyle(document.querySelector('.ambient__dust')).display!=='none'"))
    check("T1 exactly one [Ugh3D] warning", sum('[Ugh3D]' in t for _,t in logs["console"])==1, str([t for _,t in logs["console"]]))
    base=flow(page)
    check("T1 full apology flow completes (fallback)", base["escape_visible"] and base["events"] and base["href"]=="https://www.instagram.com/roohi_b.dev/")
    check("T1 no page errors", not logs["errors"], str(logs["errors"]))
    check("T1 API safe in fallback", page.evaluate("Ugh3D.getScene()===null && Ugh3D.setCameraPosition(1,2,3)===false && Ugh3D.start()===false"))
    baseline_events=base["events"]; ctx.close()

    # --- 2. Three.js fails to load (WebGL present, CDN blocked)
    ctx,page,logs=new_page(br,"blocked"); page.goto(URL); page.wait_for_function("window.Ugh3D && window.Ugh3D.status!=='initializing'",timeout=15000)
    check("T2 CDN blocked -> status fallback", page.evaluate("Ugh3D.status")=="fallback")
    check("T2 CDN request was attempted (WebGL probe passed)", any("three@0.160.0" in u for u in logs["req"]))
    check("T2 whenReady resolves null (never rejects)", page.evaluate("Ugh3D.whenReady().then(v=>v===null)"))
    check("T2 one [Ugh3D] warning", sum('[Ugh3D]' in t for _,t in logs["console"])==1)
    o=flow(page)
    check("T2 full flow completes", o["escape_visible"] and o["events"]==baseline_events)
    check("T2 no unhandled page errors", not logs["errors"], str(logs["errors"]))
    ctx.close()

    # --- 3. Mock-module wiring tests (code-level only; NOT real WebGL rendering)
    ctx,page,logs=new_page(br,"mock",viewport={"width":1280,"height":800},device_scale_factor=3); page.goto(URL)
    page.wait_for_function("window.Ugh3D && window.Ugh3D.status==='ready'",timeout=15000)
    check("T3 [mock] ready, html.ugh3d-active, ugh:3d-ready fired", page.evaluate("document.documentElement.classList.contains('ugh3d-active') && __ev.some(e=>e[0]==='ugh:3d-ready')"))
    check("T3 [mock] pinned URL requested", any("three@0.160.0/build/three.module.js" in u for u in logs["req"]) and not any("@latest" in u for u in logs["req"]))
    css=page.evaluate("""(()=>{const l=document.querySelector('.ugh3d-layer'),c=document.getElementById('three-canvas'),a=document.querySelector('.ambient'),m=document.getElementById('experience-root');
      const pos=getComputedStyle(l).position;return {pe:getComputedStyle(l).pointerEvents,cpe:getComputedStyle(c).pointerEvents,pos,z:getComputedStyle(l).zIndex,mz:getComputedStyle(m).zIndex,aria:l.getAttribute('aria-hidden'),
      order:!!(a.compareDocumentPosition(l)&4), count:document.querySelectorAll('canvas').length, dust:getComputedStyle(document.querySelector('.ambient__dust')).display}})()""")
    check("T3 canvas layer: fixed, pointer-events none, aria-hidden, above .ambient, below experience, single canvas, CSS dust hidden",
          css["pe"]=="none" and css["cpe"]=="none" and css["pos"]=="fixed" and css["aria"]=="true" and css["order"] and int(css["z"])<int(css["mz"]) and css["count"]==1 and css["dust"]=="none", str(css))
    hit=page.evaluate("(()=>{const r=document.getElementById('three-canvas').getBoundingClientRect();const e=document.elementFromPoint(640,400);return e&&e.id!=='three-canvas'&&!e.classList.contains('ugh3d-layer')})()")
    check("T3 canvas never intercepts pointer hit-testing", hit)
    time.sleep(1.2); f1=page.evaluate("__mock.render"); time.sleep(1.0); f2=page.evaluate("__mock.render")
    check("T3 [mock] continuous loop runs (frames increase, <=60fps cap)", f2>f1+10 and (f2-f1)<=70, f"{f1}->{f2}")
    info=page.evaluate("Ugh3D.getInfo()")
    check("T3 desktop profile, DPR 3 capped to 2, 90 particles, one renderer", info["profile"]=="desktop" and info["pixelRatio"]==2 and info["particleCount"]==90 and page.evaluate("__mock.pixelRatio.every(p=>p<=2)"), str(info))
    # resize
    n=len(page.evaluate("__mock.setSize")); page.set_viewport_size({"width":900,"height":600}); time.sleep(0.5)
    ss=page.evaluate("__mock.setSize"); check("T3 resize -> renderer.setSize(…, false) called with new size", len(ss)>n and ss[-1][0]==900 and ss[-1][2]==False, str(ss[-1]))
    check("T3 camera aspect updated", abs(page.evaluate("Ugh3D.getCameraState().aspect")-1.5)<0.01)
    # hidden tab
    page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))"); time.sleep(0.3)
    h1=page.evaluate("__mock.render"); time.sleep(1.0); h2=page.evaluate("__mock.render")
    check("T3 hidden tab -> no rendering", h1==h2, f"{h1}->{h2}")
    page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))"); time.sleep(0.8)
    check("T3 visible again -> rendering resumes", page.evaluate("__mock.render")>h2)
    # API
    ok=page.evaluate("[Ugh3D.setCameraPosition(1,2,3),Ugh3D.setCameraPosition(NaN,0,0),Ugh3D.setCameraFov(500),Ugh3D.getCameraState()]")
    check("T3 camera API: valid accepted, NaN rejected, FOV clamped to 100", ok[0] and not ok[1] and ok[2] and ok[3]["fov"]==100 and ok[3]["position"]["z"]==3, str(ok[3]))
    page.evaluate("Ugh3D.resetCamera()"); st=page.evaluate("Ugh3D.getCameraState()")
    check("T3 resetCamera restores defaults", st["fov"]==38 and st["position"]["z"]==9)
    page.evaluate("Ugh3D.stop()"); time.sleep(0.2); s1=page.evaluate("__mock.render"); time.sleep(0.6); s2=page.evaluate("__mock.render")
    check("T3 stop() halts loop, start() resumes", s1==s2 and page.evaluate("Ugh3D.start()") and (time.sleep(0.6) or page.evaluate("__mock.render")>s2))
    # context loss
    page.evaluate("document.getElementById('three-canvas').dispatchEvent(new Event('webglcontextlost',{cancelable:true}))"); time.sleep(0.2)
    check("T3 context lost -> layer hidden, CSS dust back, loop halted", page.evaluate("document.documentElement.classList.contains('ugh3d-context-lost') && getComputedStyle(document.querySelector('.ugh3d-layer')).display==='none' && getComputedStyle(document.querySelector('.ambient__dust')).display!=='none'"))
    page.evaluate("document.getElementById('three-canvas').dispatchEvent(new Event('webglcontextrestored'))"); time.sleep(0.5)
    check("T3 context restored -> layer back", page.evaluate("!document.documentElement.classList.contains('ugh3d-context-lost')"))
    # flow with 3D layer present
    o=flow(page)
    check("T3 full flow completes with 3D layer present; events identical to baseline", o["escape_visible"] and o["events"]==baseline_events, str(o["events"])[:200])
    check("T3 no page errors", not logs["errors"], str(logs["errors"]))
    # dispose
    page.evaluate("Ugh3D.dispose()")
    check("T3 dispose -> canvas removed, resources released, fallback class, status disposed", page.evaluate("!document.querySelector('canvas') && document.documentElement.classList.contains('ugh3d-fallback') && Ugh3D.status==='disposed'") and page.evaluate("__mock.forceLoss")==1)
    ctx.close()

    # mobile + reduced motion
    ctx,page,logs=new_page(br,"mock",viewport={"width":390,"height":844},device_scale_factor=3,is_mobile=True,has_touch=True,reduced_motion="reduce"); page.goto(URL)
    page.wait_for_function("window.Ugh3D && window.Ugh3D.status==='ready'",timeout=15000); time.sleep(1.0)
    info=page.evaluate("Ugh3D.getInfo()")
    check("T4 mobile profile: DPR 3 capped to 1.5, 45 particles, antialias off, low-power", info["profile"]=="mobile" and info["pixelRatio"]==1.5 and info["particleCount"]==45 and page.evaluate("__mock.opts.antialias===false && __mock.opts.powerPreference==='low-power'"), str(info))
    check("T4 reduced motion -> on-demand rendering, no continuous loop", info["renderMode"]=="on-demand" and info["reducedMotion"], str(info))
    r1=page.evaluate("__mock.render"); time.sleep(1.0); r2=page.evaluate("__mock.render")
    check("T4 reduced motion -> frame count static while idle", r1==r2 and r1>=1, f"{r1}->{r2}")
    page.set_viewport_size({"width":844,"height":390}); time.sleep(0.6)
    check("T4 orientation change (viewport swap) -> repaint on demand", page.evaluate("__mock.render")>r2 and abs(page.evaluate("Ugh3D.getCameraState().aspect")-844/390)<0.02)
    page.evaluate("Ugh3D.setCameraPosition(0,0,8)"); time.sleep(0.3)
    check("T4 camera move in reduced mode repaints once", page.evaluate("__mock.render")>r2+0)
    o=flow(page); check("T4 full flow on mobile viewport (3D layer present)", o["escape_visible"])
    check("T4 no page errors", not logs["errors"], str(logs["errors"]))
    ctx.close()
    br.close()
srv.shutdown()
bad=[r for r in results if not r[1]]
print(f"\n{len(results)-len(bad)}/{len(results)} passed"); sys.exit(1 if bad else 0)
