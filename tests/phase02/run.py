"""Phase 02 camera-choreography tests (Playwright + real Chromium).

IMPORTANT: Three.js is replaced by tests/phase02/mock_three.js (a recording test double, NOT Three.js).
These tests measure the camera path the app hands to render(), timing, events, resize, reduced motion
and mobile behaviour. They do NOT verify what is drawn, GLSL, or GPU performance.

Usage: python3 run.py [section ...]   sections: fallback desktop reduced mobile resize   (default: all)
"""
import math, os, sys, threading, http.server, socketserver, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
CDN = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"
MOCK = open(os.path.join(HERE, "mock_three.js")).read()


class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass


socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(("127.0.0.1", 8766), Q)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8766/index.html"

results = []
T0 = time.time()
# The render loop caps dt at 100 ms per frame (so a stall never makes the camera jump). On a slow software
# rasteriser (~1-3 fps) animations therefore run in slow motion, so "wait until at rest" needs a generous timeout.
REST_TIMEOUT = 30000


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + f"[{time.time()-T0:5.0f}s] " + name, ("| " + str(detail)) if detail else "", flush=True)


EVENT_HOOK = """
window.__ev=[];['ugh:scene-change','ugh:rejection-step','ugh:forgiven','ugh:instagram-reveal','ugh:reset','ugh:3d-ready']
 .forEach(n=>window.addEventListener(n,e=>window.__ev.push([n,JSON.stringify(e.detail)])));
"""

# Page-side sampler: records Ugh3D.getCameraState() once per animation frame.
SAMPLER = """
window.__rec=null;
window.__startRec=()=>{window.__rec={t:[],s:[],on:true};const t0=performance.now();
 (function loop(){ if(!window.__rec||!window.__rec.on)return; const s=Ugh3D.getCameraState();
   window.__rec.t.push(performance.now()-t0); window.__rec.s.push([s.position.x,s.position.y,s.position.z,s.target.x,s.target.y,s.target.z,s.preset,s.moving?1:0]);
   requestAnimationFrame(loop);})();};
window.__stopRec=()=>{const r=window.__rec;if(r)r.on=false;window.__rec=null;return r;};
"""


def new_page(br, mode, **ctx):
    c = br.new_context(**ctx)
    page = c.new_page()
    logs = {"console": [], "errors": [], "req": []}
    page.on("console", lambda m: logs["console"].append((m.type, m.text)))
    page.on("pageerror", lambda e: logs["errors"].append(str(e)))
    page.on("request", lambda r: logs["req"].append(r.url))
    page.add_init_script(EVENT_HOOK)
    page.add_init_script(SAMPLER)
    if mode == "nowebgl":
        page.add_init_script("const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){if(/webgl/.test(t))return null;return g.call(this,t,...a)};")
    if mode == "mock":
        page.route(CDN, lambda r: r.fulfill(status=200, content_type="application/javascript", headers={"access-control-allow-origin": "*"}, body=MOCK))
    page.route("https://fonts.googleapis.com/**", lambda r: r.abort())
    return c, page, logs


def ready(page, timeout=15000):
    page.wait_for_function("window.Ugh3D && window.Ugh3D.status==='ready'", timeout=timeout)


def record(page, seconds):
    page.evaluate("window.__startRec()")
    time.sleep(seconds)
    return page.evaluate("window.__stopRec()")


def pose(p):
    """position/target -> (az_deg, r, y, ty)"""
    return (math.degrees(math.atan2(p[0] - p[3], p[2] - p[5])), math.hypot(p[0] - p[3], p[2] - p[5]), p[1], p[4])


def settle_time(rec, tol=0.02):
    """seconds until the camera stays within tol (world units, position+target) of its final pose"""
    s = rec["s"]; t = rec["t"]; last = s[-1]
    for i in range(len(s) - 1, -1, -1):
        d = max(abs(s[i][k] - last[k]) for k in range(6))
        if d > tol:
            return t[min(i + 1, len(t) - 1)] / 1000
    return 0.0


def max_step(rec):
    s = rec["s"]
    return max((max(abs(s[i][k] - s[i - 1][k]) for k in range(6)) for i in range(1, len(s))), default=0)


def max_speed(rec, dt_cap=0.1, floor=0.008):
    """Largest camera speed (world units per *simulated* second) between two samples, plus the step and real gap.
    The render loop caps dt at 100 ms per frame, so on a slow machine one sample can span 300+ ms of wall time
    while the animation only advanced 100 ms. Dividing by min(real gap, cap) gives the speed the animation
    actually had, which does not depend on the test machine's frame rate (a raw per-sample step does)."""
    s = rec["s"]; t = rec["t"]; best = (0.0, 0.0, 0.0)
    for i in range(1, len(s)):
        step = max(abs(s[i][k] - s[i - 1][k]) for k in range(6))
        gap = max((t[i] - t[i - 1]) / 1000, 0.0)
        sp = step / max(min(gap, dt_cap), floor)
        if sp > best[0]:
            best = (sp, step, gap * 1000)
    return best


def flow_to(page, what):
    """Drive the real UI up to a point. what: evidence|forgiveness|rejections|success"""
    page.click("a[data-scroll-to=evidence]")
    if what == "evidence":
        return
    page.click("a[data-scroll-to=forgiveness]")
    page.wait_for_selector("#choice-no:not([hidden])", timeout=25000)
    page.wait_for_function("document.getElementById('typewriter-text').textContent.includes('جوجه')", timeout=25000)
    if what == "forgiveness":
        return
    for i in range(5):
        page.click("#choice-no")
        page.wait_for_function(f"document.getElementById('protocol-step').textContent.startsWith('0{i+1}')", timeout=10000)
        page.wait_for_function("!document.querySelector('.choices').classList.contains('is-busy')", timeout=25000)
    if what == "rejections":
        return
    page.wait_for_selector("#protocol-escape:not([hidden])", timeout=10000)
    page.click("#choice-yes")
    page.wait_for_function("window.UghApp.state.getState().current==='instagram_reveal'", timeout=25000)


want = set(sys.argv[1:]) or {"fallback", "desktop", "reduced", "mobile", "resize"}

with sync_playwright() as p:
    br = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])

    # ------------------------------------------------------------------ fallback
    if "fallback" in want:
        c, page, logs = new_page(br, "nowebgl")
        page.goto(URL)
        page.wait_for_function("window.Ugh3D && window.Ugh3D.status!=='initializing'", timeout=10000)
        flow_to(page, "success")
        ev_fallback = page.evaluate("window.__ev.map(e=>e[0])")
        check("F1 WebGL off: full flow completes, Phase 02 raised no errors", not logs["errors"], logs["errors"])
        check("F2 WebGL off: Phase 02 API is inert (goToPreset false, presets listed, moving false)",
              page.evaluate("Ugh3D.goToPreset('evidence')===false && Ugh3D.getPresets().length===5 && Ugh3D.getCurrentPreset()===null && Ugh3D.isCameraMoving()===false"))
        check("F3 WebGL off: exactly one [Ugh3D] warning", sum("[Ugh3D]" in t for _, t in logs["console"]) == 1)
        c.close()

    # ------------------------------------------------------------------ desktop
    if "desktop" in want:
        c, page, logs = new_page(br, "mock", viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        page.goto(URL)
        ready(page)
        page.evaluate("__mock.record=true")
        info = page.evaluate("Ugh3D.getInfo()")
        check("D0 desktop profile ready, continuous", info["profile"] == "desktop" and info["renderMode"] == "continuous", info)
        check("D1 API version is 1.1.0-phase02, presets = intro/evidence/forgiveness/success/instagram",
              page.evaluate("Ugh3D.version")=="1.1.0-phase02" and page.evaluate("Ugh3D.getPresets()")==["intro","evidence","forgiveness","success","instagram"])

        c.close()

        c, page, logs = new_page(br, "mock", viewport={"width": 1600, "height": 900}, device_scale_factor=2)
        # Record from the very first frame by arming the recorder before the module runs.
        page.add_init_script("window.__armRec=true;")
        page.goto(URL)
        t_start = time.time()
        page.wait_for_function("window.__mock && window.__mock.render>0", timeout=15000)
        page.evaluate("__mock.record=true; __mock.frames.length=0")
        page.evaluate("window.__startRec()")
        time.sleep(3.6)
        rec = page.evaluate("window.__stopRec()")
        poses = [pose(s) for s in rec["s"]]
        rs = [q[1] for q in poses]
        check("D2 intro: opens on the dolly-in preset", rec["s"][-1][6] == "intro", rec["s"][-1][6])
        check("D3 intro: ends at the rest pose (az -2.5deg, r 9.4, y 0.5)", abs(poses[-1][0] + 2.5) < 0.05 and abs(poses[-1][1] - 9.4) < 0.01 and abs(poses[-1][2] - 0.5) < 0.01, poses[-1])
        check("D4 intro: dolly is perceptible (>= 2.2 world units travelled after the first frame)", max(rs) - min(rs) >= 2.2, f"{max(rs):.2f} -> {min(rs):.2f}")
        check("D5 intro: camera only moves forward (no reversals in distance)", all(rs[i] <= rs[i-1] + 1e-6 for i in range(1, len(rs))))
        st = settle_time(rec)
        check("D6 intro: settled within 3.0 s (+ readiness slack)", st <= 3.3, f"settled at {st:.2f}s of window")
        check("D7 intro: no single-frame jump larger than 0.25 units", max_step(rec) < 0.25, f"max step {max_step(rec):.3f}")

        # Real flow: record evidence
        page.evaluate("window.__startRec()")
        page.click("a[data-scroll-to=evidence]")
        time.sleep(2.8)
        rec = page.evaluate("window.__stopRec()")
        pe = pose(rec["s"][-1])
        check("D8 evidence: preset reached (az 8.5deg, r 8.3, y 0.4)", rec["s"][-1][6] == "evidence" and abs(pe[0] - 8.5) < 0.1 and abs(pe[1] - 8.3) < 0.02 and abs(pe[2] - 0.4) < 0.05, pe)
        az = [pose(s)[0] for s in rec["s"]]
        check("D9 evidence: lateral orbit is perceptible (>= 8 degrees of arc)", max(az) - min(az) >= 8, f"{min(az):.1f}..{max(az):.1f}")
        st = settle_time(rec)
        check("D10 evidence: settled within 2.0 s of the event (long copy appears after)", st <= 2.6, f"{st:.2f}s (window includes scroll latency)")
        evidence_final = rec["s"][-1][:6]

        # Forgiveness
        page.click("a[data-scroll-to=forgiveness]")
        page.wait_for_selector("#choice-no:not([hidden])", timeout=25000)
        time.sleep(0.5)
        check("D11 forgiveness: preset active, stable centred (|az| < 1 deg)", page.evaluate("Ugh3D.getCurrentPreset()") == "forgiveness" and abs(pose([page.evaluate("Ugh3D.getCameraState().position.x"), 0, page.evaluate("Ugh3D.getCameraState().position.z"), 0, 0, 0])[0]) < 1.0)
        page.wait_for_function("document.getElementById('typewriter-text').textContent.includes('جوجه')", timeout=25000)
        page.wait_for_function("!document.querySelector('.choices').classList.contains('is-busy')", timeout=25000)
        time.sleep(1.0)
        check("D12 forgiveness: camera is fully at rest while the question is read", page.evaluate("Ugh3D.isCameraMoving()") is False)

        # Five rejections must NOT move the camera (Phase 03 owns them)
        page.evaluate("window.__startRec()")
        for i in range(2):  # two real rejections keep the run short; the camera has no rejection handler at all
            page.click("#choice-no")
            page.wait_for_function(f"document.getElementById('protocol-step').textContent.startsWith('0{i+1}')", timeout=10000)
            page.wait_for_function("!document.querySelector('.choices').classList.contains('is-busy')", timeout=25000)
        rec = page.evaluate("window.__stopRec()")
        spread = max(abs(s[k] - rec["s"][0][k]) for s in rec["s"] for k in range(6))
        check("D13 rejection steps 1-2: camera stays put (Phase 03 owns rejection visuals)", spread < 0.05 and page.evaluate("Ugh3D.getCurrentPreset()") == "forgiveness", f"max drift {spread:.4f}")
        forgiveness_final = rec["s"][-1][:6]

        # Success + instagram
        page.evaluate("window.__startRec()")
        page.click("#choice-yes")
        page.wait_for_function("window.__ev.some(e=>e[0]==='ugh:forgiven')", timeout=5000)
        time.sleep(0.25)
        check("D14 ugh:forgiven -> success preset immediately", page.evaluate("Ugh3D.getCurrentPreset()") == "success")
        page.wait_for_function("window.UghApp.state.getState().current==='instagram_reveal'", timeout=25000)
        t_rev = time.time()
        page.wait_for_function("!Ugh3D.isCameraMoving()", timeout=REST_TIMEOUT)
        settle_after_reveal = time.time() - t_rev
        rec = page.evaluate("window.__stopRec()")
        presets = []
        for s in rec["s"]:
            if not presets or presets[-1] != s[6]:
                presets.append(s[6])
        check("D15 success then instagram, in that order", presets[:1] == ["forgiveness"] and "success" in presets and presets[-1] == "instagram" and presets.index("success") < presets.index("instagram"), presets)
        ys = [s[1] for s in rec["s"]]
        check("D16 success crane is perceptible (camera rises >= 0.9 and pulls back >= 2 units)", max(ys) - rec["s"][0][1] >= 0.9 and max(pose(s)[1] for s in rec["s"]) - pose(rec["s"][0])[1] >= 2.0, f"dy={max(ys)-rec['s'][0][1]:.2f}")
        check("D17 instagram: camera comes fully to rest after the reveal (incl. smooth page scroll)", page.evaluate("Ugh3D.isCameraMoving()") is False and page.evaluate("Ugh3D.getCurrentPreset()") == "instagram", f"{settle_after_reveal:.1f}s after the reveal event")
        sp, st_, gap_ = max_speed(rec)
        # Bound from the config: success tween peaks at ~1.8 u/s (inOutSine, ~3.0 units over 2.6 s) and the scroll
        # parallax follows its target at <= 0.55 * 6/s = 3.3 u/s; a discontinuity would show up far above that.
        check("D18 transitions are smooth across forgiven -> instagram (no discontinuity: speed <= 6 units/s)", sp <= 6.0, f"max speed {sp:.2f} u/s (step {st_:.3f} over a {gap_:.0f} ms sample gap)")

        # Replay: repeatability
        page.evaluate("window.__ev.length=0")
        page.click("#replay-link")
        page.wait_for_function("window.scrollY===0", timeout=8000)
        time.sleep(0.8)
        page.wait_for_function("!Ugh3D.isCameraMoving()", timeout=REST_TIMEOUT)
        check("D19 replay: camera returns to intro and rests (viewport reconciliation after the app re-announces scenes)", page.evaluate("Ugh3D.getCurrentPreset()") == "intro" and page.evaluate("Ugh3D.isCameraMoving()") is False)
        page.evaluate("window.__startRec()")
        flow_to(page, "evidence")
        time.sleep(2.6)
        rec = page.evaluate("window.__stopRec()")
        page.wait_for_function("!Ugh3D.isCameraMoving()", timeout=REST_TIMEOUT)
        again = page.evaluate("(()=>{const s=Ugh3D.getCameraState();return [s.position.x,s.position.y,s.position.z,s.target.x,s.target.y,s.target.z]})()")
        page.wait_for_function("!Ugh3D.isCameraMoving()", timeout=REST_TIMEOUT)
        check("D20 second run reaches the identical evidence pose (repeatable)", all(abs(again[k] - evidence_final[k]) < 0.03 for k in range(6)), (again, evidence_final))
        page.click("a[data-scroll-to=forgiveness]")
        page.wait_for_function("document.getElementById('typewriter-text').textContent.includes('جوجه')", timeout=25000)
        time.sleep(2.2)
        again = page.evaluate("(()=>{const s=Ugh3D.getCameraState();return [s.position.x,s.position.y,s.position.z,s.target.x,s.target.y,s.target.z]})()")
        check("D21 second run reaches the identical forgiveness pose", all(abs(again[k] - forgiveness_final[k]) < 0.05 for k in range(6)), (again, forgiveness_final))

        # Rapid, interrupted transitions
        page.evaluate("Ugh3D.goToPreset('intro',{instant:true})")
        page.evaluate("window.__startRec()")
        page.evaluate("['evidence','forgiveness','success','intro','evidence','instagram','intro'].forEach((n,i)=>setTimeout(()=>Ugh3D.goToPreset(n),i*90))")
        time.sleep(4.0)
        rec = page.evaluate("window.__stopRec()")
        fin = pose(rec["s"][-1])
        finite = all(math.isfinite(v) for s in rec["s"] for v in s[:6])
        check("D22 7 interrupted transitions in 0.6 s: continuous path, no NaN, ends exactly on the last preset", finite and rec["s"][-1][6] == "intro" and abs(fin[1] - 9.4) < 0.01 and max_step(rec) < 0.3, f"max step {max_step(rec):.3f}, final {fin}")
        check("D23 unknown / invalid preset rejected", page.evaluate("[Ugh3D.goToPreset('nope'),Ugh3D.goToPreset(42),Ugh3D.goToPreset()]") == [False, False, False])

        # Scroll parallax
        page.evaluate("window.scrollTo(0, 0)")
        page.evaluate("Ugh3D.goToPreset('intro',{instant:true,force:true})")
        time.sleep(2.5)
        y0 = page.evaluate("Ugh3D.getCameraState().position.y")
        page.evaluate("window.__startRec()")
        page.evaluate("window.scrollTo(0, 500)")
        time.sleep(0.12)
        page.evaluate("window.scrollTo(0, 1100)")
        time.sleep(0.5)
        rec = page.evaluate("window.__stopRec()")
        dy = [s[1] - y0 for s in rec["s"]]
        check("D24 scroll parallax: camera responds (|dy| >= 0.15) but stays restrained (<= 0.56)", 0.15 <= max(abs(v) for v in dy) <= 0.56 and min(dy) < 0, f"dy range {min(dy):.2f}..{max(dy):.2f}")
        page.wait_for_function("!Ugh3D.isCameraMoving()", timeout=REST_TIMEOUT)
        y1 = page.evaluate("Ugh3D.getCameraState().position.y")
        # Scrolling mid-page legitimately switches the preset (viewport reconciliation), so compare with the
        # preset that is active now, not with the one we started on.
        end_preset = page.evaluate("Ugh3D.getCurrentPreset()")
        preset_y = {"intro": 0.5, "evidence": 0.4, "forgiveness": 0.3, "success": 1.55, "instagram": 0.9}[end_preset]
        check("D25 scroll parallax: offset decays to zero, camera rests exactly on the active preset's pose", abs(y1 - preset_y) < 0.01 and page.evaluate("Ugh3D.isCameraMoving()") is False, f"{y0:.3f} -> {y1:.3f}, preset {end_preset} (y {preset_y})")
        page.evaluate("window.scrollTo(0,0)")

        # Frame pacing: transitions must not double-schedule frames
        page.evaluate("Ugh3D.goToPreset('intro',{instant:true,force:true})")
        time.sleep(0.3)
        f0 = page.evaluate("__mock.render"); t0 = time.time()
        page.evaluate("Ugh3D.goToPreset('success')")
        time.sleep(2.0)
        f1 = page.evaluate("__mock.render"); dt = time.time() - t0
        check("D26 render rate during a transition stays under the 60 fps cap (no duplicate rAF chains)", (f1 - f0) / dt <= 64, f"{(f1-f0)/dt:.1f} fps")
        time.sleep(3.0)
        f2 = page.evaluate("__mock.render"); time.sleep(2.0); f3 = page.evaluate("__mock.render")
        check("D27 idle after settling: still under the cap", (f3 - f2) / 2.0 <= 64, f"{(f3-f2)/2.0:.1f} fps (headless software raster; lower bound not asserted)")

        # Depth props
        pr = page.evaluate("""(()=>{const g=__mock.sceneRef.kids[1];return g.children.filter(c=>c.constructor.name==='LineSegments').length})()""")
        check("D28 environment contains 3 hairline depth props (LineSegments at group level)", pr == 3, pr)
        page.evaluate("Ugh3D.goToPreset('intro',{instant:true,force:true})")
        op0 = page.evaluate("(()=>{const g=__mock.sceneRef.kids[1];return g.children.filter(c=>c.constructor.name==='LineSegments').map(c=>c.material.opacity)})()")
        page.evaluate("Ugh3D.goToPreset('success',{instant:true})")
        op1 = page.evaluate("(()=>{const g=__mock.sceneRef.kids[1];return g.children.filter(c=>c.constructor.name==='LineSegments').map(c=>c.material.opacity)})()")
        check("D29 success pose warms the depth set (prop opacity x1.45), values bounded <= 1", all(abs(b / a - 1.45) < 0.01 and b <= 1 for a, b in zip(op0, op1)), (op0, op1))
        check("D30 no page errors / console errors in the whole desktop run", not logs["errors"] and not [t for k, t in logs["console"] if k == "error"], (logs["errors"], [t for k, t in logs["console"] if k == "error"]))
        ev_desktop = page.evaluate("window.__ev.map(e=>e[0])")
        c.close()

    # ------------------------------------------------------------------ reduced motion
    if "reduced" in want:
        c, page, logs = new_page(br, "mock", viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
        page.goto(URL)
        ready(page)
        time.sleep(0.6)
        page.evaluate("__mock.record=true")
        info = page.evaluate("Ugh3D.getInfo()")
        check("R1 reduced motion: on-demand render mode", info["renderMode"] == "on-demand" and info["reducedMotion"], info)
        check("R2 reduced motion: opens directly on the intro rest pose (no dolly)", page.evaluate("Ugh3D.getCurrentPreset()") == "intro" and page.evaluate("Ugh3D.isCameraMoving()") is False and abs(pose([*[page.evaluate('Ugh3D.getCameraState().position.'+k) for k in 'xyz'], 0,0,0])[1] - 9.4) < 0.01)
        n0 = page.evaluate("__mock.render")
        page.evaluate("window.__startRec()")
        flow_to(page, "evidence")
        time.sleep(0.8)
        rec = page.evaluate("window.__stopRec()")
        distinct = []
        for s in rec["s"]:
            if not distinct or any(abs(s[k] - distinct[-1][k]) > 1e-9 for k in range(6)):
                distinct.append(s)
        check("R3 reduced motion: scene change is an instant jump (<= 1 pose change, no in-between frames)", len(distinct) <= 2 and distinct[-1][6] == "evidence", len(distinct))
        check("R4 reduced motion: camera never reports 'moving'", all(s[7] == 0 for s in rec["s"]))
        n1 = page.evaluate("__mock.render")
        check("R5 reduced motion: renders only on demand (few frames for a scene change)", 0 < n1 - n0 <= 12, n1 - n0)
        page.evaluate("window.scrollTo(0,900)"); time.sleep(0.6)
        y = page.evaluate("Ugh3D.getCameraState().position.y")
        check("R6 reduced motion: no scroll parallax", abs(y - 0.4) < 0.1 and page.evaluate("Ugh3D.isCameraMoving()") is False, y)
        page.evaluate("window.scrollTo(0,0)")
        flow_to(page, "success")
        time.sleep(0.5)
        check("R7 reduced motion: full flow, ends on instagram preset, no errors", page.evaluate("Ugh3D.getCurrentPreset()") == "instagram" and not logs["errors"], logs["errors"])
        c.close()

        # live toggle: motion -> reduced mid-transition
        c, page, logs = new_page(br, "mock", viewport={"width": 1280, "height": 800})
        page.goto(URL); ready(page); time.sleep(3.4)
        page.evaluate("Ugh3D.goToPreset('success')")
        time.sleep(0.4)
        page.emulate_media(reduced_motion="reduce")
        time.sleep(0.5)
        check("R8 toggling reduced motion mid-transition finishes the move instantly", page.evaluate("Ugh3D.isCameraMoving()") is False and page.evaluate("Ugh3D.getCurrentPreset()") == "success" and abs(page.evaluate("Ugh3D.getCameraState().position.y") - 1.55) < 0.02)
        c.close()

    # ------------------------------------------------------------------ mobile
    if "mobile" in want:
        c, page, logs = new_page(br, "mock", viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        page.add_init_script("window.__armRec=true;")
        page.goto(URL)
        page.wait_for_function("window.__mock && window.__mock.render>0", timeout=15000)
        page.evaluate("__mock.record=true")
        info = page.evaluate("Ugh3D.getInfo()")
        check("M0 mobile profile: 45 particles, DPR cap 1.5, continuous", info["profile"] == "mobile" and info["particleCount"] == 45 and info["pixelRatio"] == 1.5 and info["renderMode"] == "continuous", info)
        page.evaluate("window.__startRec()")
        time.sleep(2.8)
        rec = page.evaluate("window.__stopRec()")
        poses = [pose(s) for s in rec["s"]]
        rs = [q[1] for q in poses]
        st = settle_time(rec)
        check("M1 mobile intro: shorter dolly (travel 1.5-2.2 units vs 3.4 desktop)", 1.5 <= max(rs) - min(rs) <= 2.2, f"{max(rs):.2f}->{min(rs):.2f}")
        check("M2 mobile intro: settles within 0.75 x 3.0 s (+ slack)", st <= 2.6, f"{st:.2f}s")
        check("M3 mobile intro: reaches its mobile rest pose (r 9.4)", abs(poses[-1][1] - 9.4) < 0.01, poses[-1])
        page.evaluate("window.__startRec()")
        page.click("a[data-scroll-to=evidence]")
        time.sleep(2.2)
        rec = page.evaluate("window.__stopRec()")
        az = [pose(s)[0] for s in rec["s"]]
        lateral = max(math.hypot(s[0] - rec["s"][0][0], 0) for s in rec["s"])
        check("M4 mobile evidence orbit is much smaller than desktop (arc <= 3 deg, lateral shift <= 0.9 units)", (max(az) - min(az)) <= 3.0 and lateral <= 0.9, f"arc {max(az)-min(az):.2f} deg, lateral {lateral:.2f}")
        check("M5 mobile evidence still moves in depth (dolly >= 0.4 units)", abs(pose(rec["s"][-1])[1] - pose(rec["s"][0])[1]) >= 0.4, pose(rec["s"][-1])[1] - pose(rec["s"][0])[1])
        st = settle_time(rec)
        check("M6 mobile evidence settles within 0.75 x 2.0 s (+ scroll latency)", st <= 2.0, f"{st:.2f}s")
        # Isolate the scroll offset: park inside the evidence section (preset stays "evidence" while we scroll),
        # otherwise a preset change during the measurement would be counted as parallax.
        geo = page.evaluate("(()=>{const e=document.querySelector('section[data-scene=evidence]').getBoundingClientRect();return {top:e.top+scrollY,h:e.height}})()")
        page.evaluate(f"window.scrollTo(0,{geo['top']})")
        page.wait_for_function("Ugh3D.getCurrentPreset()==='evidence'", timeout=REST_TIMEOUT)
        page.wait_for_function("!Ugh3D.isCameraMoving()", timeout=REST_TIMEOUT)
        y0 = page.evaluate("Ugh3D.getCameraState().position.y")
        delta = min(900, geo["h"] * 0.5)
        page.evaluate("window.__startRec()")
        page.evaluate(f"window.scrollTo(0,{geo['top'] + delta})")
        time.sleep(0.4)
        rec = page.evaluate("window.__stopRec()")
        dy = max(abs(s[1] - y0) for s in rec["s"])
        stayed = all(s[6] == "evidence" for s in rec["s"])
        check("M7 mobile scroll parallax is capped at 0.28 units", stayed and 0.05 <= dy <= 0.29, f"{dy:.3f}, scrolled {delta:.0f}px inside evidence (h {geo['h']:.0f}), preset stayed: {stayed}")
        page.evaluate("window.scrollTo(0,0)")
        f0 = page.evaluate("__mock.render"); t0 = time.time(); time.sleep(2.0); f1 = page.evaluate("__mock.render")
        check("M8 mobile frame cap respected (<= 48 fps)", (f1 - f0) / (time.time() - t0) <= 48, f"{(f1-f0)/(time.time()-t0):.1f}")
        flow_to(page, "success"); time.sleep(2.5)
        check("M9 mobile full flow completes, ends on instagram, no errors", page.evaluate("Ugh3D.getCurrentPreset()") == "instagram" and not logs["errors"], logs["errors"])
        check("M10 no horizontal overflow introduced (scrollWidth <= innerWidth)", page.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
        c.close()

    # ------------------------------------------------------------------ resize
    if "resize" in want:
        c, page, logs = new_page(br, "mock", viewport={"width": 1440, "height": 900})
        page.goto(URL); ready(page); time.sleep(3.4)
        page.evaluate("Ugh3D.goToPreset('evidence')")
        time.sleep(0.5)
        page.set_viewport_size({"width": 390, "height": 844})
        time.sleep(0.3)
        page.set_viewport_size({"width": 1440, "height": 900})
        page.wait_for_function("!Ugh3D.isCameraMoving()", timeout=REST_TIMEOUT)
        s = page.evaluate("(()=>{const s=Ugh3D.getCameraState();return [s.position.x,s.position.y,s.position.z,s.target.x,s.target.y,s.target.z]})()")
        pe = pose(s)
        # 1440x900: lateral scale = min(1, (1440/900) / (16/9)) = 0.9 -> az = -2.5 + (8.5 + 2.5) * 0.9 = 7.4 deg
        az_expected = -2.5 + (8.5 + 2.5) * min(1.0, (1440 / 900) / (16 / 9))
        check("Z1 resize desktop->phone->desktop during a transition: lands exactly on the 1440x900 evidence pose", abs(pe[0] - az_expected) < 0.1 and abs(pe[1] - 8.3) < 0.02, (pe, az_expected))
        page.set_viewport_size({"width": 390, "height": 844}); time.sleep(0.6)
        s = page.evaluate("(()=>{const s=Ugh3D.getCameraState();return [s.position.x,s.position.y,s.position.z,s.target.x,s.target.y,s.target.z]})()")
        pm = pose(s)
        check("Z2 shrinking to a phone viewport re-resolves the preset to the gentler mobile pose", abs(pm[1] - (9.4 + (8.3 - 9.4) * 0.6)) < 0.02 and abs(pm[0]) < 3, pm)
        page.set_viewport_size({"width": 844, "height": 390}); time.sleep(0.6)
        check("Z3 orientation change: camera aspect follows, still at rest", abs(page.evaluate("Ugh3D.getCameraState().aspect") - 844 / 390) < 0.02 and page.evaluate("Ugh3D.isCameraMoving()") is False)
        page.evaluate("Ugh3D.stop()")
        page.evaluate("Ugh3D.goToPreset('success')")
        time.sleep(0.2)
        check("Z4 while stopped, a preset change snaps (no animation, no stuck 'moving')", page.evaluate("Ugh3D.isCameraMoving()") is False and page.evaluate("Ugh3D.getCurrentPreset()") == "success")
        page.evaluate("Ugh3D.start()")
        page.evaluate("Ugh3D.setCameraPosition(1,2,7)")
        check("Z5 manual setCameraPosition still works and clears the active preset", page.evaluate("Ugh3D.getCameraState().position.z") == 7 and page.evaluate("Ugh3D.getCurrentPreset()") is None)
        page.evaluate("Ugh3D.goToPreset('forgiveness')"); page.wait_for_function("!Ugh3D.isCameraMoving()", timeout=REST_TIMEOUT)
        check("Z6 a preset after a manual move animates from the manual pose and lands exactly", abs(pose(page.evaluate("(()=>{const s=Ugh3D.getCameraState();return [s.position.x,s.position.y,s.position.z,s.target.x,s.target.y,s.target.z]})()"))[1] - 8.8) < 0.02)
        check("Z7 no page errors", not logs["errors"], logs["errors"])
        page.evaluate("Ugh3D.dispose()")
        page.evaluate("window.dispatchEvent(new CustomEvent('ugh:scene-change',{detail:{scene:'evidence'}}))")
        check("Z8 after dispose, events are ignored without errors", not logs["errors"] and page.evaluate("Ugh3D.status") == "disposed")
        c.close()

    br.close()
srv.shutdown()
bad = [r for r in results if not r[1]]
print(f"\n{len(results)-len(bad)}/{len(results)} passed")
sys.exit(1 if bad else 0)
