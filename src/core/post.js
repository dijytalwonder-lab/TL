// Tilt-shift post pipeline: scene -> RT (MSAA) -> half-res separable blur -> composite (focus band, sky, sun/moon, stars, grade).
import * as THREE from 'three';

const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BLUR = `
uniform sampler2D tSrc;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tSrc, vUv) * 0.2270270270;
  c += texture2D(tSrc, vUv + uDir * 1.3846153846) * 0.3162162162;
  c += texture2D(tSrc, vUv - uDir * 1.3846153846) * 0.3162162162;
  c += texture2D(tSrc, vUv + uDir * 3.2307692308) * 0.0702702703;
  c += texture2D(tSrc, vUv - uDir * 3.2307692308) * 0.0702702703;
  gl_FragColor = c;
}`;

const FINAL = `
uniform sampler2D tScene;
uniform sampler2D tBlur;
uniform vec2 uRes;
uniform float uFocusY, uFocusW, uStrength, uSat, uVig, uExposure, uFlash, uStars, uTime, uFog;
uniform vec3 uBgTop, uBgBot, uTint, uFogCol;
uniform vec4 uSun, uMoon;
uniform vec3 uSunCol, uMoonCol;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 aces(vec3 x) {
  const float a = 2.51; const float b = 0.03; const float c = 2.43; const float d = 0.59; const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
void main() {
  vec4 sharp = texture2D(tScene, vUv);
  vec4 soft = texture2D(tBlur, vUv);
  float d = abs(vUv.y - uFocusY);
  float t = smoothstep(uFocusW, uFocusW + 0.30, d) * uStrength;
  vec4 s = mix(sharp, soft, t);

  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  vec3 bg = mix(uBgBot, uBgTop, smoothstep(0.0, 1.0, vUv.y));
  if (uStars > 0.01) {
    vec2 g = vUv * asp * 70.0;
    vec2 id = floor(g);
    float h1 = hash(id);
    float st = step(0.975, h1) * smoothstep(0.5, 0.05, length(fract(g) - 0.5));
    st *= 0.55 + 0.45 * sin(uTime * 2.2 + h1 * 60.0);
    bg += vec3(st) * uStars * smoothstep(0.3, 0.8, vUv.y);
  }
  vec2 dv = (vUv - uSun.xy) * asp;
  float ds = length(dv);
  bg += uSunCol * (smoothstep(uSun.z, uSun.z * 0.8, ds) * 1.5 + 0.4 * exp(-ds * 5.0)) * uSun.w;
  vec2 dm = (vUv - uMoon.xy) * asp;
  float dmn = length(dm);
  bg += uMoonCol * (smoothstep(uMoon.z, uMoon.z * 0.8, dmn) * 1.2 + 0.25 * exp(-dmn * 6.0)) * uMoon.w;

  vec3 col = s.rgb + bg * (1.0 - s.a);
  // atmospheric haze (fog weather): lifts the far (top) part of the picture toward the fog colour
  col = mix(col, uFogCol, uFog * (0.25 + 0.6 * vUv.y));
  col *= uTint * uExposure;
  col = aces(col);
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSat);
  vec2 q = vUv - 0.5;
  col *= 1.0 - uVig * smoothstep(0.12, 0.62, dot(q * vec2(1.15, 1.0), q * vec2(1.15, 1.0)) * 2.0);
  col += uFlash * vec3(0.55, 0.6, 0.8);
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  col += (hash(vUv * uRes + fract(uTime)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.broken = false;
    this.scale = 1;
    this.samples = 4;
    this.w = 2; this.h = 2;
    this.type = THREE.UnsignedByteType;
    const ext = renderer.extensions;
    if (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float')) this.type = THREE.HalfFloatType;
    // fullscreen triangle
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g, null);
    this.quad.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scn = new THREE.Scene();
    this.scn.add(this.quad);
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: BLUR, uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    this.u = {
      tScene: { value: null }, tBlur: { value: null }, uRes: { value: new THREE.Vector2(2, 2) },
      uFocusY: { value: 0.5 }, uFocusW: { value: 0.2 }, uStrength: { value: 1 }, uSat: { value: 1.2 }, uVig: { value: 0.3 },
      uExposure: { value: 1.35 }, uFlash: { value: 0 }, uStars: { value: 0 }, uTime: { value: 0 }, uFog: { value: 0 },
      uBgTop: { value: new THREE.Color(0.5, 0.7, 0.9) }, uBgBot: { value: new THREE.Color(0.8, 0.9, 1) }, uTint: { value: new THREE.Color(1, 1, 1) },
      uFogCol: { value: new THREE.Color(0.8, 0.85, 0.9) },
      uSun: { value: new THREE.Vector4(0.2, 0.8, 0.04, 0) }, uMoon: { value: new THREE.Vector4(0.8, 0.8, 0.03, 0) },
      uSunCol: { value: new THREE.Color(1, 0.9, 0.6) }, uMoonCol: { value: new THREE.Color(0.8, 0.88, 1) }
    };
    this.finalMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FINAL, uniforms: this.u, depthTest: false, depthWrite: false });
    renderer.debug.onShaderError = () => { this.broken = true; console.error('[post] shader error -> falling back to direct rendering'); };
    this.rtScene = null; this.rtA = null; this.rtB = null;
  }
  setQuality(q) {
    this.samples = q === 'high' ? 4 : q === 'med' ? 2 : 0;
    if (this.w > 2) this.resize(this.w, this.h, this.pr);
  }
  setScale(s) { this.scale = s; if (this.w > 2) this.resize(this.w, this.h, this.pr); }
  resize(w, h, pr) {
    this.w = w; this.h = h; this.pr = pr;
    const r = this.r;
    r.setPixelRatio(pr);
    r.setSize(w, h, false);
    const W = Math.max(2, Math.floor(w * pr * this.scale)), H = Math.max(2, Math.floor(h * pr * this.scale));
    const hw = Math.max(2, W >> 1), hh = Math.max(2, H >> 1);
    for (const t of [this.rtScene, this.rtA, this.rtB]) if (t) t.dispose();
    const opts = { type: this.type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false };
    this.rtScene = new THREE.WebGLRenderTarget(W, H, Object.assign({}, opts, { depthBuffer: true, samples: this.samples }));
    this.rtA = new THREE.WebGLRenderTarget(hw, hh, opts);
    this.rtB = new THREE.WebGLRenderTarget(hw, hh, opts);
    this.u.uRes.value.set(W, H);
    this.texel = new THREE.Vector2(1 / W, 1 / H);
    this.hTexel = new THREE.Vector2(1 / hw, 1 / hh);
    this.blurK = Math.max(1.0, Math.min(3.0, 1.9 * (H / 720)));
  }
  render(scene, camera) {
    const r = this.r;
    if (this.broken || !this.rtScene) {
      r.setRenderTarget(null);
      r.setClearColor(0xcfe9f5, 1);
      r.render(scene, camera);
      return;
    }
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.rtScene);
    r.clear();
    r.render(scene, camera);
    const strong = this.u.uStrength.value > 0.02;
    if (strong) {
      this.quad.material = this.blurMat;
      this.blurMat.uniforms.tSrc.value = this.rtScene.texture;
      this.blurMat.uniforms.uDir.value.set(this.texel.x * this.blurK, 0);
      r.setRenderTarget(this.rtA); r.render(this.scn, this.cam);
      this.blurMat.uniforms.tSrc.value = this.rtA.texture;
      this.blurMat.uniforms.uDir.value.set(0, this.hTexel.y * this.blurK);
      r.setRenderTarget(this.rtB); r.render(this.scn, this.cam);
    }
    this.u.tScene.value = this.rtScene.texture;
    this.u.tBlur.value = strong ? this.rtB.texture : this.rtScene.texture;
    this.quad.material = this.finalMat;
    r.setRenderTarget(null);
    r.render(this.scn, this.cam);
  }
}
