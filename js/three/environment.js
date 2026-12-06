/**
 * environment.js — static depth set: a faint warm gradient backdrop and a few
 * translucent panels with hairline frames. Nothing here animates; the panels
 * only catch the key/rim light. The canvas is transparent, so the CSS
 * `.ambient` gradient (mood-driven by the DOM layer) still shows through.
 *
 * Phase 02: a few hairline "prop" frames at different depths (parallax cues) and
 * `setPose({spread, glow})`, which the camera director calls while a scene
 * transition runs. Nothing animates on its own.
 */
import * as THREE from "./three-import.js";

function makeGradientTexture(cfg, colors) {
  const size = cfg.textureSize;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const top = ctx.createRadialGradient(size * 0.5, 0, 0, size * 0.5, 0, size * 0.9);
  top.addColorStop(0, "rgba(" + colors.goldRgb + ",0.38)");
  top.addColorStop(1, "rgba(" + colors.goldRgb + ",0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, size, size);

  const ember = ctx.createRadialGradient(size * 0.1, size, 0, size * 0.1, size, size * 0.8);
  ember.addColorStop(0, "rgba(" + colors.emberRgb + ",0.16)");
  ember.addColorStop(1, "rgba(" + colors.emberRgb + ",0)");
  ctx.fillStyle = ember;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEnvironment(cfg, colors) {
  const group = new THREE.Group();
  group.name = "ugh3d-environment";

  /* Backdrop ---------------------------------------------------------- */
  let backdrop = null;
  const tex = makeGradientTexture(cfg.backdrop, colors);
  if (tex) {
    backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: cfg.backdrop.opacity,
        depthWrite: false,
        fog: false
      })
    );
    backdrop.position.z = cfg.backdrop.z;
    backdrop.renderOrder = -1;
    group.add(backdrop);
  }

  /* Panels ------------------------------------------------------------ */
  const panels = cfg.panels.map((p) => {
    const geo = new THREE.PlaneGeometry(p.w, p.h);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: colors.gold,
        metalness: cfg.panelMaterial.metalness,
        roughness: cfg.panelMaterial.roughness,
        transparent: true,
        opacity: p.opacity,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = p.ry;

    const frame = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({
        color: colors.goldSoft,
        transparent: true,
        opacity: cfg.frameOpacity,
        depthWrite: false
      })
    );
    mesh.add(frame);
    group.add(mesh);
    return { mesh, frame, baseX: p.x, baseOpacity: p.opacity, baseFrame: cfg.frameOpacity };
  });

  /* Props (Phase 02): hairline frames only, laid out per viewport ----------- */
  const propCfg = cfg.props && cfg.props.enabled ? cfg.props.items : [];
  const unitPlane = propCfg.length ? new THREE.PlaneGeometry(1, 1) : null;
  const unitEdges = unitPlane ? new THREE.EdgesGeometry(unitPlane) : null;
  if (unitPlane) unitPlane.dispose(); // EdgesGeometry holds its own copy of the data
  const props = propCfg.map((p) => {
    const line = new THREE.LineSegments(
      unitEdges,
      new THREE.LineBasicMaterial({
        color: colors.goldSoft,
        transparent: true,
        opacity: p.opacity,
        depthWrite: false
      })
    );
    line.position.set(0, p.y, p.z);
    line.rotation.y = p.ry;
    line.scale.set(1, p.h, 1);
    group.add(line);
    return { line, cfg: p, halfW: 1 };
  });

  let layoutScale = 1;
  let pose = { spread: 1, glow: 1 };

  function placePanels() {
    panels.forEach((p) => { p.mesh.position.x = p.baseX * layoutScale * pose.spread; });
  }

  function placeProps() {
    props.forEach((pr) => {
      const fx = Math.max(-1.05, Math.min(1.05, pr.cfg.fx * pose.spread));
      pr.line.position.x = fx * pr.halfW;
      pr.line.scale.x = Math.max(0.01, pr.cfg.fw * 2 * pr.halfW);
    });
  }

  /**
   * Depth-set emphasis for the current scene (called by the camera director while
   * it moves). spread scales the sideways layout, glow scales opacity.
   * @param {{spread:number, glow:number}} next
   */
  function setPose(next) {
    if (!next) return;
    pose = { spread: next.spread, glow: next.glow };
    placePanels();
    placeProps();
    const g = pose.glow;
    panels.forEach((p) => {
      p.mesh.material.opacity = Math.min(1, p.baseOpacity * g);
      p.frame.material.opacity = Math.min(1, p.baseFrame * g);
    });
    props.forEach((pr) => { pr.line.material.opacity = Math.min(1, pr.cfg.opacity * g); });
  }

  /**
   * Fit to the current camera/viewport. Called by the world on resize.
   * @param {{aspect:number, fov:number, cameraZ:number, homeDistance?:number}} view
   *   cameraZ sizes the backdrop (use the farthest camera z); homeDistance is the
   *   camera distance used to turn prop fractions into world units.
   */
  function setView(view) {
    const layout = cfg.layout;
    layoutScale = Math.min(1, Math.max(layout.minScale, view.aspect / layout.referenceAspect));
    placePanels();

    const tanHalf = Math.tan((view.fov * Math.PI) / 360);
    const home = view.homeDistance || view.cameraZ;
    props.forEach((pr) => { pr.halfW = tanHalf * Math.max(0.5, home - pr.cfg.z) * view.aspect; });
    placeProps();

    if (backdrop) {
      const dist = view.cameraZ - cfg.backdrop.z;
      const h = 2 * Math.tan((view.fov * Math.PI) / 360) * dist * cfg.backdrop.viewMargin;
      backdrop.scale.set(h * view.aspect, h, 1);
    }
  }

  return { group, setView, setPose };
}
