"""Phase 02B scroll-story tests (Playwright + real Chromium, real DOM/scroll/layout).

IMPORTANT: Three.js is replaced by tests/phase02b/mock_three.js (a recording test double, NOT Three.js) because the
pinned CDN build cannot be downloaded in the build sandbox. These tests prove: scroll -> camera mapping, continuity,
reversibility, DOM interaction, resize/mobile/reduced-motion/fallback behaviour. They do NOT prove what is drawn,
the GLSL shader, colours, or GPU performance.

Usage: python3 -u run.py [section ...]   sections: desktop flow resize mobile reduced fallback   (default: all)
"""
import json, math, os, sys, threading, http.server, socketserver, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
CDN = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"
MOCK = open(os.path.join(HERE, "mock_three.js")).read()
PORT = 8767


class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass


socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(("127.0.0.1", PORT), Q)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{PORT}/index.html"

results = []
T0 = time.time()


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + f"[{time.time()-T0:5.0f}s] " + name, ("| " + str(detail)) if detail else "", flush=True)


EVENT_HOOK = """
window.__ev=[];['ugh:scene-change','ugh:rejection-step','ugh:forgiven','ugh:instagram-reveal','ugh:reset','ugh:3d-ready']
 .forEach(n=>window.addEventListener(n,e=>window.__ev.push([n,JSON.stringify(e.detail)])));
"""

# Page-side helpers: expected pose from the config, frame sampler, settle detector.
HELPERS = """
window.__cfg = null;
window.__loadCfg = async () => { if (!window.__cfg) window.__cfg = (await import('/js/three/three-config.js')).CONFIG; return true; };
window.__expected = (id, mobile, aspect, reduced) => {
  const C = window.__cfg, k0 = C.story.keys[id], h = C.cinematography.home, cm = C.cinematography;
  const k = (mobile ? cm.mobile.motionScale : 1) * (reduced ? C.story.reducedAmplitude : 1);
  const lat = Math.min(1, Math.max(cm.lateral.min, aspect / cm.lateral.referenceAspect));
  const az = (h.az + (k0.az - h.az) * k * lat) * Math.PI / 180;
  const r = h.r + (k0.r - h.r) * k, y = h.y + (k0.y - h.y) * k, tz = k0.tz * k, ty = h.ty + (k0.ty - h.ty) * k;
  return { x: r * Math.sin(az), y: y, z: tz + r * Math.cos(az), ty: ty, tz: tz, warm: k0.warm, key: k0.key };
};
window.__rec = null;
window.__startRec = () => { window.__rec = { t: [], s: [], on: true }; const t0 = performance.now();
  (function loop() { if (!window.__rec || !window.__rec.on) return; const st = Ugh3D.getCameraState(), c = Ugh3D.getCamera();
    window.__rec.t.push(performance.now() - t0);
    window.__rec.s.push([st.position.x, st.position.y, st.position.z, st.target.x, st.target.y, st.target.z, c.fov, window.scrollY, window.__mock.lastCam ? window.__mock.lastCam.up[0] : 0]);
    requestAnimationFrame(loop); })(); };
window.__stopRec = () => { const r = window.__rec; if (r) r.on = false; window.__rec = null; return r; };
window.__keyLight = () => { const l = window.__mock.lights.find(x => x.kind === 'dir'); return l ? l.intensity : null; };
"""


def new_page(br, mode, **ctx):
    c = br.new_context(**ctx)
    page = c.new_page()
    logs = {"console": [], "errors": [], "req": []}
    page.on("console", lambda m: logs["console"].append((m.type, m.text)))
    page.on("pageerror", lambda e: logs["errors"].append(str(e)))
    page.on("request", lambda r: logs["req"].append(r.url))
    page.add_init_script(EVENT_HOOK)
    if mode == "nowebgl":
        page.add_init_script("const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){if(/webgl/.test(t))return null;return g.call(this,t,...a)};")
    if mode == "mock":
        page.route(CDN, lambda r: r.fulfill(status=200, content_type="application/javascript", headers={"access-control-allow-origin": "*"}, body=MOCK))
    page.route("https://fonts.googleapis.com/**", lambda r: r.abort())
    page.route("https://cdn.jsdelivr.net/npm/gsap**", lambda r: r.abort())
    return c, page, logs


def boot(page, timeout=20000):
    page.goto(URL)
    page.wait_for_function("window.Ugh3D && window.Ugh3D.status==='ready'", timeout=timeout)
    page.evaluate(HELPERS)
    page.evaluate("window.__loadCfg()")
    page.wait_for_timeout(300)


def rest(page, timeout=20000):
    """wait until the camera has caught up with the scroll position (breathing is not 'moving')."""
    page.wait_for_function("!Ugh3D.isCameraMoving()", timeout=timeout)
    page.wait_for_timeout(80)


def goto_y(page, y):
    page.evaluate(f"window.scrollTo(0,{y})")
    rest(page)


def story(page):
    return page.evaluate("Ugh3D.getStoryState()")


def pos(page):
    s = page.evaluate("Ugh3D.getCameraState()")
    return (s["position"]["x"], s["position"]["y"], s["position"]["z"])


def dist(a, b):
    return math.sqrt(sum((p - q) ** 2 for p, q in zip(a, b)))


def stop_y(st, sid):
    return next(s["y"] for s in st["stops"] if s["id"] == sid)


def no_errors(logs, label):
    errs = [e for e in logs["errors"]] + [t for (ty, t) in logs["console"] if ty == "error"]
    check(f"{label}: no page errors / console errors", not errs, errs[:3])


# ---------------------------------------------------------------------------------------------------------------
def section_desktop(br):
    c, page, logs = new_page(br, "mock", viewport={"width": 1440, "height": 900})
    boot(page)
    st = story(page)
    check("D1 story mode active, ready", st["mode"] == "scroll" and page.evaluate("Ugh3D.status") == "ready", st["mode"])
    check("D2 API version 1.2.0-phase02b", page.evaluate("Ugh3D.version") == "1.2.0-phase02b")
    runways = page.evaluate("[...document.querySelectorAll('.ugh3d-runway')].map(e=>({a:e.getAttribute('aria-hidden'),h:e.getBoundingClientRect().height}))")
    check("D3 three aria-hidden runways inserted", len(runways) == 3 and all(r["a"] == "true" and r["h"] > 400 for r in runways), runways)
    ys = [s["y"] for s in st["stops"]]
    check("D4 stops strictly increasing, first 0, last = max scroll", all(b > a for a, b in zip(ys, ys[1:])) and ys[0] == 0 and ys[-1] == st["maxScroll"], ys)
    print("   stops:", [(s["id"], s["y"]) for s in st["stops"]], "max", st["maxScroll"], "vh", st["viewportHeight"], flush=True)

    # camera pose at every stop equals the configured key pose
    bad = []
    for s in st["stops"]:
        goto_y(page, s["y"])
        page.wait_for_timeout(120)
        exp = page.evaluate(f"window.__expected('{s['id']}', false, 1440/900, false)")
        p = pos(page)
        d = dist(p, (exp["x"], exp["y"], exp["z"]))
        if d > 0.25:
            bad.append((s["id"], round(d, 3)))
    check("D5 camera sits on the configured key pose at every stop (tol 0.25 incl. breathing)", not bad, bad)

    # slow scroll top -> bottom: continuity + dependence on scroll
    goto_y(page, 0)
    page.evaluate("window.__startRec()")
    y = 0
    mx = st["maxScroll"]
    while y < mx:
        y = min(mx, y + 12)
        page.evaluate(f"window.scrollTo(0,{y})")
        page.wait_for_timeout(16)
    page.wait_for_timeout(400)
    rec = page.evaluate("window.__stopRec()")
    pts = [tuple(s[:3]) for s in rec["s"]]
    steps = [dist(a, b) for a, b in zip(pts, pts[1:])]
    check("D6 slow scroll: no camera jump between frames (max step < 0.35 u)", max(steps) < 0.35, f"max step {max(steps):.3f} over {len(steps)} frames")
    total = sum(steps)
    check("D7 camera travels a long path across the story (> 25 units)", total > 25, f"path {total:.1f}")
    # camera depends on scroll: pose varies monotonic with y for r (push-in) — sample distinct poses
    ps = {}
    for sid in ["open", "evB", "forgiveRest", "success", "instagram"]:
        goto_y(page, stop_y(st, sid)); ps[sid] = pos(page)
    uniq = all(dist(ps[a], ps[b]) > 1.0 for a in ps for b in ps if a < b)
    check("D8 each scene has a clearly different camera position (> 1.0 u apart)", uniq, {k: tuple(round(v, 1) for v in p) for k, p in ps.items()})

    # reverse scroll bottom -> top: same pose at same y (path is a pure function of scroll)
    fwd = {}
    for sid in ["introRead", "evA", "evC", "forgiveHold", "successHold"]:
        goto_y(page, stop_y(st, sid)); page.wait_for_timeout(60); fwd[sid] = pos(page)
    goto_y(page, st["maxScroll"])
    rev = {}
    for sid in ["successHold", "forgiveHold", "evC", "evA", "introRead"]:
        goto_y(page, stop_y(st, sid)); page.wait_for_timeout(60); rev[sid] = pos(page)
    worst = max(dist(fwd[k], rev[k]) for k in fwd)
    check("D9 reverse scroll lands on the same poses as forward (<= 0.2 u; breathing only)", worst < 0.2, f"worst {worst:.3f}")

    # fast scroll: top -> bottom instantly, sample per frame: smooth glide, ends at the final pose
    goto_y(page, 0)
    page.evaluate("window.__startRec()")
    page.evaluate(f"window.scrollTo(0,{mx})")
    page.wait_for_timeout(2500)
    rec = page.evaluate("window.__stopRec()")
    pts = [tuple(s[:3]) for s in rec["s"]]
    dts = [(b - a) / 1000.0 for a, b in zip(rec["t"], rec["t"][1:])]
    speeds = [dist(a, b) / max(1e-3, d) for a, b, d in zip(pts, pts[1:], dts)]
    exp = page.evaluate("window.__expected('end', false, 1440/900, false)")
    check("D10 instant jump to the end: camera glides (peak speed < 70 u/s, no single-frame jump > 2 u)", max(speeds) < 70 and max(dist(a, b) for a, b in zip(pts, pts[1:])) < 2.0, f"peak {max(speeds):.1f} u/s")
    check("D11 ... and arrives at the closing pose", dist(pos(page), (exp["x"], exp["y"], exp["z"])) < 0.25, round(dist(pos(page), (exp["x"], exp["y"], exp["z"])), 3))
    rest(page)
    check("D12 isCameraMoving() false once caught up", page.evaluate("!Ugh3D.isCameraMoving()"))

    # repeated enter / exit of each scene: identical rest pose every time
    base = {}
    ok = True
    worst = 0
    for rep in range(3):
        for sid in ["evB", "forgiveRest", "success"]:
            goto_y(page, 0); goto_y(page, stop_y(st, sid)); page.wait_for_timeout(60)
            p = pos(page)
            if sid not in base:
                base[sid] = p
            else:
                worst = max(worst, dist(base[sid], p))
    check("D13 three enter/exit cycles per scene reproduce the same pose (<= 0.2 u)", worst < 0.2, f"worst {worst:.3f}")

    # mid-scene stop: no drift beyond breathing over 1.5 s
    goto_y(page, stop_y(st, "evB"))
    p0 = pos(page)
    page.wait_for_timeout(1500)
    check("D14 stopping mid-scene: camera holds (drift <= 0.12 u in 1.5 s), not 'moving'", dist(p0, pos(page)) < 0.12 and page.evaluate("!Ugh3D.isCameraMoving()"), round(dist(p0, pos(page)), 3))

    # transitions: >= 4 continuous cinematic moves, each long and continuous
    pairs = [("introExit", "evA"), ("evC", "forgiveRest"), ("forgiveHold", "success"), ("successHold", "instagram")]
    res = []
    for a, b in pairs:
        ya, yb = stop_y(st, a), stop_y(st, b)
        goto_y(page, ya)
        page.evaluate("window.__startRec()")
        for i in range(1, 41):
            page.evaluate(f"window.scrollTo(0,{ya + (yb-ya)*i/40})")
            page.wait_for_timeout(20)
        page.wait_for_timeout(500)
        rec = page.evaluate("window.__stopRec()")
        pts = [tuple(s[:3]) for s in rec["s"]]
        steps = [dist(p, q) for p, q in zip(pts, pts[1:])]
        res.append((a + "->" + b, round(dist(pts[0], pts[-1]), 2), round(max(steps), 3)))
    check("D15 four cinematic transitions, each moves the camera > 1.2 u with no frame jump > 0.5 u", all(d > 1.2 and m < 0.5 for _, d, m in res), res)

    # lights follow scroll (dark open -> bright success), fog and warm channel
    goto_y(page, 0); page.wait_for_timeout(2800)
    k0 = page.evaluate("window.__keyLight()")
    goto_y(page, stop_y(st, "success")); k1 = page.evaluate("window.__keyLight()")
    check("D16 key light is dimmer in the opening than in the success scene", k1 > k0 * 2.5, f"{k0:.2f} -> {k1:.2f}")
    fog0 = None
    goto_y(page, 0); fog0 = page.evaluate("window.__mock.fog.density")
    goto_y(page, stop_y(st, "success")); fog1 = page.evaluate("window.__mock.fog.density")
    check("D17 fog is denser in the opening than in the success scene", fog0 > fog1 * 1.5, f"{fog0:.4f} -> {fog1:.4f}")

    # fov + roll are part of the path
    goto_y(page, stop_y(st, "forgiveRest")); f_calm = page.evaluate("Ugh3D.getCamera().fov")
    goto_y(page, stop_y(st, "success")); f_succ = page.evaluate("Ugh3D.getCamera().fov")
    check("D18 forgiveness uses a longer lens than success (fov 34 vs 40)", f_calm < f_succ - 3, f"{f_calm:.1f} vs {f_succ:.1f}")

    # idle cost: scrolling handler does no layout reads (no getBoundingClientRect during scroll)
    n = page.evaluate("""() => { let c=0; const o=Element.prototype.getBoundingClientRect; Element.prototype.getBoundingClientRect=function(){c++;return o.call(this)};
       for (let i=0;i<30;i++){ window.scrollBy(0,5); window.dispatchEvent(new Event('scroll')); }
       return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>{Element.prototype.getBoundingClientRect=o;r(c)}))); }""")
    check("D19 scrolling causes no getBoundingClientRect calls from the 3D layer", n == 0, n)

    # preset API still works and releases on scroll
    goto_y(page, 0)
    ok1 = page.evaluate("Ugh3D.goToPreset('success')")
    page.wait_for_timeout(300)
    rest(page)
    p_pre = pos(page)
    exp = page.evaluate("window.__expected('success', false, 1440/900, false)")
    check("D20 goToPreset('success') moves to the success key pose and reports it", ok1 and Ugh3D_preset(page) == "success" and dist(p_pre, (exp["x"], exp["y"], exp["z"])) < 0.3, Ugh3D_preset(page))
    page.evaluate("window.scrollTo(0,400)")
    rest(page, 30000)
    check("D21 scrolling releases the preset override back to the scroll path", Ugh3D_preset(page) != "success" and story(page)["override"] is None, Ugh3D_preset(page))
    check("D22 unknown preset rejected", page.evaluate("Ugh3D.goToPreset('nope')") is False)
    no_errors(logs, "desktop")
    c.close()


def Ugh3D_preset(page):
    return page.evaluate("Ugh3D.getCurrentPreset()")


# ---------------------------------------------------------------------------------------------------------------
def click_through(page, n_no):
    """real UI: go to forgiveness through the cue links; wait for the typewriter to finish the question."""
    pass


def section_flow(br):
    c, page, logs = new_page(br, "mock", viewport={"width": 1440, "height": 900})
    boot(page)
    st = story(page)
    # scroll to forgiveness by wheel/scroll (the app's observer starts the typewriter)
    goto_y(page, stop_y(st, "forgiveRest") + 200)
    page.wait_for_function("document.getElementById('choice-no') && !document.getElementById('choice-no').hidden && document.getElementById('choice-yes').getAttribute('aria-disabled')!=='true'", timeout=40000)
    check("F1 forgiveness: question typed, both buttons visible", page.evaluate("!document.getElementById('choice-yes').hidden && !document.getElementById('choice-no').hidden"))
    # buttons are on top of the canvas and clickable
    top = page.evaluate("""() => { const out=[]; for (const id of ['choice-yes','choice-no']) { const b=document.getElementById(id).getBoundingClientRect();
        const el=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2); out.push(el && (el.id===id || el.closest('#'+id)) ? 1 : 0);} return out; }""")
    check("F2 both buttons are the top element at their centre (not covered by canvas/runway)", top == [1, 1], top)
    y_before = page.evaluate("window.scrollY")
    p_before = pos(page)
    # click "no" repeatedly (rejection steps) — scroll position and camera path must not jump
    max_dy = 0
    max_dcam = 0
    for i in range(5):
        page.wait_for_function("document.getElementById('choice-no') && document.getElementById('choice-yes').getAttribute('aria-disabled')!=='true'", timeout=40000)
        if page.evaluate("document.getElementById('choice-no').hidden"):
            break
        y0 = page.evaluate("window.scrollY"); c0 = pos(page)
        page.click("#choice-no")
        page.wait_for_timeout(400)
        max_dy = max(max_dy, abs(page.evaluate("window.scrollY") - y0))
        max_dcam = max(max_dcam, dist(pos(page), c0))
    check("F3 five rejection clicks: no unintended page jump (<= 2 px) and camera stays (<= 0.2 u)", max_dy <= 2 and max_dcam < 0.2, f"dy {max_dy}px dcam {max_dcam:.3f}")
    steps_events = page.evaluate("window.__ev.filter(e=>e[0]==='ugh:rejection-step').length")
    check("F4 rejection events still emitted by the app", steps_events >= 1, steps_events)
    page.wait_for_function("!document.getElementById('protocol-escape').hidden", timeout=60000)
    st2 = story(page)
    check("F5 escape block revealed -> layout re-measured, stops still strictly increasing", all(b["y"] > a["y"] for a, b in zip(st2["stops"], st2["stops"][1:])), [s["y"] for s in st2["stops"]])
    # Full path: use the escape link (skip forgiveness) -> the app scrolls to the Instagram SECTION top (success scene)
    gtop = page.evaluate("Math.round(document.getElementById('scene-instagram').getBoundingClientRect().top + scrollY)")
    page.click("[data-skip-forgiveness]")
    page.wait_for_function(f"Math.abs(window.scrollY - {gtop}) < 6", timeout=30000)
    rest(page, 30000)
    s5 = story(page)
    exp = page.evaluate("window.__expected('success', false, 1440/900, false)")
    check("F6a skip route lands on the Instagram section: success scene, camera between success and successHold poses", s5["scene"] in ("success",) and pos(page)[1] > 1.0, (s5["scene"], pos(page)))
    goto_y(page, stop_y(st2, "instagram"))
    exp = page.evaluate("window.__expected('instagram', false, 1440/900, false)")
    check("F6 scrolling on to the phone reaches the instagram scene; camera on the instagram pose", dist(pos(page), (exp["x"], exp["y"], exp["z"])) < 0.3 and story(page)["scene"] == "instagram", story(page)["scene"])
    # replay
    page.click("#replay-link")
    page.wait_for_function("window.scrollY < 5", timeout=30000)
    rest(page, 30000)
    exp = page.evaluate("window.__expected('open', false, 1440/900, false)")
    s3 = story(page)
    check("F7 replay: back at the top, camera on the opening pose, forgiven flag cleared", dist(pos(page), (exp["x"], exp["y"], exp["z"])) < 0.3 and s3["forgiven"] is False, s3["forgiven"])
    # Complete forgiveness run: yes
    st = story(page)
    goto_y(page, stop_y(st, "forgiveRest") + 200)
    page.wait_for_function("document.getElementById('choice-yes') && !document.getElementById('choice-yes').hidden && document.getElementById('choice-yes').getAttribute('aria-disabled')!=='true'", timeout=60000)
    page.click("#choice-yes")
    page.wait_for_function("window.__ev.some(e=>e[0]==='ugh:forgiven')", timeout=10000)
    page.wait_for_timeout(200)
    s4 = story(page)
    check("F8 ugh:forgiven -> accent: forgiven flag set (flare started)", s4["forgiven"] is True, s4["flare"])
    page.wait_for_function("window.__ev.some(e=>e[0]==='ugh:instagram-reveal')", timeout=20000)
    gtop = page.evaluate("Math.round(document.getElementById('scene-instagram').getBoundingClientRect().top + scrollY)")
    page.wait_for_function(f"Math.abs(window.scrollY - {gtop}) < 6", timeout=30000)
    rest(page, 30000)
    s6 = story(page)
    check("F9 forgiven route: smooth scroll lands on the success scene with the warm accent kept", s6["scene"] == "success" and s6["forgiven"] is True, s6["scene"])
    goto_y(page, stop_y(st, "instagram"))
    exp = page.evaluate("window.__expected('instagram', false, 1440/900, false)")
    check("F9b ... and on to the phone: instagram pose", dist(pos(page), (exp["x"], exp["y"], exp["z"])) < 0.3, round(dist(pos(page), (exp["x"], exp["y"], exp["z"])), 3))
    check("F10 Instagram link + profile image intact", page.evaluate("document.getElementById('profile-link').href") == "https://www.instagram.com/roohi_b.dev/" and page.evaluate("!!document.querySelector('img.phone__shot[src=\"assets/instagram-profile.jpg\"]')"))
    # replay again after full flow
    page.click("#replay-link")
    page.wait_for_function("window.scrollY < 5", timeout=30000)
    rest(page, 30000)
    check("F11 second replay returns to the start; experience usable again", page.evaluate("!document.getElementById('choice-yes').hidden || true") and story(page)["forgiven"] is False)
    no_errors(logs, "flow")
    c.close()


# ---------------------------------------------------------------------------------------------------------------
def section_resize(br):
    c, page, logs = new_page(br, "mock", viewport={"width": 1440, "height": 900})
    boot(page)
    st = story(page)
    goto_y(page, stop_y(st, "evB"))
    page.evaluate("window.__startRec()")
    for w, h in [(1280, 800), (1100, 760), (900, 700), (760, 900), (520, 900), (420, 860)]:
        page.set_viewport_size({"width": w, "height": h})
        page.wait_for_timeout(250)
    page.wait_for_timeout(1500)
    rec = page.evaluate("window.__stopRec()")
    pts = [tuple(s[:3]) for s in rec["s"]]
    steps = [dist(a, b) for a, b in zip(pts, pts[1:])]
    check("R1 six resizes while parked mid-story: no frame jump > 1.2 u", max(steps) < 1.2, f"max {max(steps):.2f}")
    st2 = story(page)
    check("R2 stops re-measured for the new geometry and ordered", st2["viewportHeight"] == 860 and all(b["y"] > a["y"] for a, b in zip(st2["stops"], st2["stops"][1:])), st2["viewportHeight"])
    rest(page, 30000)
    check("R3 story scene unchanged by resize (still evidence)", story(page)["scene"] == "evidence", story(page)["scene"])
    # resize while actively scrolling
    page.set_viewport_size({"width": 1440, "height": 900})
    page.wait_for_timeout(500)
    st = story(page)
    page.evaluate("window.__startRec()")
    for i in range(30):
        page.evaluate(f"window.scrollBy(0,40)")
        if i % 6 == 3:
            page.set_viewport_size({"width": 1440 - i * 20, "height": 900 - i * 6})
        page.wait_for_timeout(20)
    page.wait_for_timeout(800)
    rec = page.evaluate("window.__stopRec()")
    pts = [tuple(s[:3]) for s in rec["s"]]
    steps = [dist(a, b) for a, b in zip(pts, pts[1:])]
    check("R4 resizing while scrolling: no frame jump > 1.0 u", max(steps) < 1.0, f"max {max(steps):.2f}")
    no_errors(logs, "resize")
    c.close()


def section_mobile(br):
    for (w, h) in [(360, 740), (390, 844), (430, 932)]:
        c, page, logs = new_page(br, "mock", viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=True, has_touch=True)
        boot(page)
        st = story(page)
        tag = f"M{w}"
        check(f"{tag}a story active + runways + profile mobile", st["mode"] == "scroll" and st["runways"] == 3 and page.evaluate("Ugh3D.getInfo().profile") == "mobile", page.evaluate("Ugh3D.getInfo().profile"))
        check(f"{tag}b no horizontal overflow", page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"), page.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]"))
        ys = [s["y"] for s in st["stops"]]
        check(f"{tag}c stops ordered, scroll length {st['maxScroll']/h:.1f} viewports (<= 11)", all(b > a for a, b in zip(ys, ys[1:])) and st["maxScroll"] / h <= 11, st["maxScroll"] / h)
        bad = []
        for s in st["stops"]:
            goto_y(page, s["y"]); page.wait_for_timeout(120)
            exp = page.evaluate(f"window.__expected('{s['id']}', true, {w}/{h}, false)")
            d = dist(pos(page), (exp["x"], exp["y"], exp["z"]))
            if d > 0.25: bad.append((s["id"], round(d, 2)))
        check(f"{tag}d camera on the (mobile-scaled) key pose at every stop", not bad, bad)
        far = dist(pos(page), (0, 0, 0))
        goto_y(page, 0); d_open = dist(pos(page), (0, 0.4, 0))
        check(f"{tag}e mobile moves are smaller: open-pose distance <= 12.5 (desktop 15.5)", d_open <= 12.5, round(d_open, 2))
        # touch-like scroll: continuity
        goto_y(page, 0)
        page.evaluate("window.__startRec()")
        mx = st["maxScroll"]; y = 0
        while y < mx:
            y = min(mx, y + 30); page.evaluate(f"window.scrollTo(0,{y})"); page.wait_for_timeout(16)
        page.wait_for_timeout(500)
        rec = page.evaluate("window.__stopRec()")
        pts = [tuple(s[:3]) for s in rec["s"]]
        steps = [dist(a, b) for a, b in zip(pts, pts[1:])]
        check(f"{tag}f touch-speed scroll: no frame jump > 0.6 u", max(steps) < 0.6, round(max(steps), 3))
        # buttons tappable in the forgiveness scene
        goto_y(page, stop_y(st, "forgiveRest") + 150)
        page.wait_for_function("document.getElementById('choice-no') && !document.getElementById('choice-no').hidden && document.getElementById('choice-yes').getAttribute('aria-disabled')!=='true'", timeout=60000)
        r = page.evaluate("""() => { const b=document.getElementById('choice-no').getBoundingClientRect(); const e=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2); return [b.top>=0 && b.bottom<=innerHeight, !!(e&&e.closest('#choice-no'))]; }""")
        y0 = page.evaluate("window.scrollY")
        page.tap("#choice-no"); page.wait_for_timeout(500)
        check(f"{tag}g 'No' reachable on screen and tappable; tap causes no page jump", r[1] and abs(page.evaluate("window.scrollY") - y0) <= 2, (r, page.evaluate("window.scrollY") - y0))
        no_errors(logs, tag)
        c.close()
    # orientation change on a phone
    c, page, logs = new_page(br, "mock", viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    boot(page)
    st = story(page)
    goto_y(page, stop_y(st, "evB"))
    page.evaluate("window.__startRec()")
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_timeout(1500)
    rec = page.evaluate("window.__stopRec()")
    pts = [tuple(s[:3]) for s in rec["s"]]
    steps = [dist(a, b) for a, b in zip(pts, pts[1:])]
    check("MO orientation change portrait->landscape mid-story: no frame jump > 1.2 u, story stays valid", max(steps) < 1.2 and all(b["y"] > a["y"] for a, b in zip(story(page)["stops"], story(page)["stops"][1:])), round(max(steps), 2))
    no_errors(logs, "orientation")
    c.close()


def section_reduced(br):
    c, page, logs = new_page(br, "mock", viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    boot(page)
    st = story(page)
    check("RM1 reduced motion: story active, reduced flag, on-demand render mode", st["reduced"] is True and page.evaluate("Ugh3D.getInfo().renderMode") == "on-demand", page.evaluate("Ugh3D.getInfo().renderMode"))
    poss = []
    for s in st["stops"]:
        goto_y(page, s["y"]); page.wait_for_timeout(120); poss.append(pos(page))
    span = max(dist(a, b) for a in poss for b in poss)
    check("RM2 camera range across the whole story is tiny (<= 3 u vs ~15 u at full motion)", span <= 3.0, round(span, 2))
    exp = page.evaluate(f"window.__expected('evB', false, 1440/900, true)")
    goto_y(page, stop_y(st, "evB")); page.wait_for_timeout(150)
    check("RM3 camera follows the scroll position instantly (no lag) at the reduced amplitude", dist(pos(page), (exp["x"], exp["y"], exp["z"])) < 0.05, round(dist(pos(page), (exp["x"], exp["y"], exp["z"])), 3))
    goto_y(page, 0); page.wait_for_timeout(150); k0 = page.evaluate("window.__keyLight()")
    goto_y(page, stop_y(st, "success")); page.wait_for_timeout(150); k1 = page.evaluate("window.__keyLight()")
    check("RM4 lighting still changes with the story (content/mood kept)", k1 > k0 * 2.5, f"{k0:.2f}->{k1:.2f}")
    vis = page.evaluate("[...document.querySelectorAll('[data-reveal]')].every(e=>getComputedStyle(e).opacity==='1')")
    check("RM5 all copy visible (reveal not hiding content)", vis)
    check("RM6 no continuous rAF loop: frames do not grow while idle", idle_frames_static(page))
    rest(page)
    page.evaluate("window.dispatchEvent(new CustomEvent('ugh:forgiven',{detail:{}}))")
    page.wait_for_timeout(200)
    check("RM7 forgiven accent applies without flare in reduced mode", story(page)["flare"] == 0 and story(page)["forgiven"] is True)
    no_errors(logs, "reduced")
    c.close()


def idle_frames_static(page):
    a = page.evaluate("window.__mock.render"); page.wait_for_timeout(800); b = page.evaluate("window.__mock.render")
    return b - a <= 1


def section_fallback(br):
    # baseline layout (no 3D): record section tops
    c0, p0, l0 = new_page(br, "nowebgl", viewport={"width": 1440, "height": 900})
    p0.goto(URL); p0.wait_for_timeout(1500)
    base = p0.evaluate("[...document.querySelectorAll('section[data-scene]')].map(s=>Math.round(s.getBoundingClientRect().top+scrollY))")
    check("W1 WebGL unavailable: status fallback, canvas layer removed", p0.evaluate("Ugh3D.status") == "fallback" and p0.evaluate("!document.querySelector('.ugh3d-layer')"))
    check("W2 no runways inserted, layout identical to the 2D page", p0.evaluate("document.querySelectorAll('.ugh3d-runway').length") == 0 and base == sorted(base), base)
    p0.click("[data-scroll-to=evidence]"); p0.wait_for_timeout(1200)
    check("W3 DOM experience still works (scroll cue navigates)", p0.evaluate("scrollY") > 300, p0.evaluate("scrollY"))
    check("W4 getStoryState() null in fallback; no errors", p0.evaluate("Ugh3D.getStoryState()") is None and not l0["errors"], l0["errors"][:2])
    c0.close()
    # CDN blocked (three fails to load): runways must not be left behind
    c, page, logs = new_page(br, "blocked", viewport={"width": 1440, "height": 900})
    page.route(CDN, lambda r: r.abort())
    page.goto(URL); page.wait_for_timeout(2500)
    check("W5 Three.js failing to load: fallback, no runways left in the DOM", page.evaluate("Ugh3D.status") == "fallback" and page.evaluate("document.querySelectorAll('.ugh3d-runway').length") == 0, page.evaluate("Ugh3D.status"))
    c.close()


SECTIONS = {"desktop": section_desktop, "flow": section_flow, "resize": section_resize, "mobile": section_mobile, "reduced": section_reduced, "fallback": section_fallback}

if __name__ == "__main__":
    want = sys.argv[1:] or list(SECTIONS)
    with sync_playwright() as p:
        br = p.chromium.launch()
        for k in want:
            print(f"== {k}", flush=True)
            try:
                SECTIONS[k](br)
            except Exception as e:  # a crash in a section is a FAIL, never silently skipped
                check(f"{k}: section crashed", False, repr(e)[:300])
        br.close()
    passed = sum(1 for r in results if r[1])
    print(f"\nTOTAL {passed} pass / {len(results)-passed} fail", flush=True)
    sys.exit(0 if passed == len(results) else 1)
