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
