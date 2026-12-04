// Draw-call breakdown of the live scene (headless Chrome over a pipe).
import { launch, boot, report, sleep } from './lib.mjs';
const t = await launch({ w: 1000, h: 460 });
await boot(t, { wait: 2500 });
const S = (code) => t.ev(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
await S(`g.startPlay(true); g.life.setAge(27); g.player.refreshLook(); g.weather.force('sunny'); g.clock.setTime(11); g.player.teleport(-3, 2, 0); g.cam.snap(-3, 0.5, 2);`);
await sleep(3000);
const r = await S(`
  const out = { meshes: 0, instanced: 0, casters: 0, points: 0, groupsHidden: 0, byLayer: {} };
  const seen = (o) => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
  g.scene.traverse((o) => {
    if (!o.isMesh && !o.isPoints && !o.isLine) return;
    if (!seen(o)) return;
    if (o.isPoints) out.points++;
    else if (o.isInstancedMesh) { out.instanced++; if (o.castShadow) out.casters++; }
    else { out.meshes++; if (o.castShadow) out.casters++; }
    let p = o; while (p && !p.name) p = p.parent;
    const key = p ? p.name : 'scene'; out.byLayer[key] = (out.byLayer[key] || 0) + 1;
  });
  const R = g.renderer; R.info.autoReset = false; R.info.reset();
  g.post.render(g.scene, g.camera);
  out.calls = R.info.render.calls; out.tris = R.info.render.triangles; R.info.autoReset = true;
  // render the scene alone (no post, no shadows) to split the cost
  R.info.autoReset = false; R.info.reset(); R.shadowMap.autoUpdate = false; g.post.broken = true; g.post.render(g.scene, g.camera); out.sceneOnlyCalls = R.info.render.calls; out.sceneOnlyTris = R.info.render.triangles; g.post.broken = false; R.shadowMap.autoUpdate = true; R.info.autoReset = true;
  out.lights = g.scene.children.filter(c => c.isLight).length;
  out.npcMeshes = g.world.npcs.list.length;
  return out;`);
console.log(JSON.stringify(r, null, 1));
report(t);
await t.browser.close();
