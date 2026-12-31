// ============================================================================
// WebGL2 物理水彩ポストプロセス・シェーダー
// ・和紙の凹凸法線ライティング（季節ごとの光色）
// ・顔料の粒状化（Watercolor Granulation）
// ・混色爆発・大波紋・ボス撃破時の水面屈折リップル（Shockwave）
// ・ボス撃破／極意昇華時の「水墨画モノクロ → 極彩フラッシュ」遷移
// （WebGL2非対応環境では自動でCanvas 2Dへフォールバック）
// ============================================================================

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision mediump float;

uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uTime;
uniform float uMonochrome;   // 0.0 = 極彩, 1.0 = 水墨画モノクロ
uniform vec3 uLightTint;     // 季節ごとの光色
uniform vec4 uRipples[4];    // xy = uv center, z = progress (0..1), w = strength

in vec2 vUv;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float paperNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(1.0, uRes.y);

  // 1. 水面屈折リップル（混色爆発・大波紋・ボス撃破時の衝撃波）
  for (int i = 0; i < 4; i++) {
    vec4 rp = uRipples[i];
    if (rp.w > 0.001) {
      vec2 diff = uv - rp.xy;
      diff.x *= aspect;
      float dist = length(diff);
      float ringPos = rp.z * 0.55;
      float band = exp(-pow((dist - ringPos) * 18.0, 2.0));
      float wave = sin((dist - ringPos) * 52.0) * band * rp.w * (1.0 - rp.z);
      vec2 dir = dist > 0.0001 ? normalize(diff) : vec2(0.0);
      dir.x /= aspect;
      uv += dir * wave * 0.012;
    }
  }

  vec3 col = texture(uTex, clamp(uv, 0.001, 0.999)).rgb;

  // 2. 和紙の凹凸法線ライティング & 顔料の粒状化（Granulation）
  vec2 paperCoord = uv * uRes * 0.065;
  float n0 = paperNoise(paperCoord);
  float nx = paperNoise(paperCoord + vec2(1.3, 0.0)) - n0;
  float ny = paperNoise(paperCoord + vec2(0.0, 1.3)) - n0;
  vec3 normal = normalize(vec3(nx * 1.4, ny * 1.4, 1.0));
  vec3 lightDir = normalize(vec3(-0.45, -0.55, 0.72));
  float diffLight = clamp(dot(normal, lightDir), 0.75, 1.15);

  // 顔料が濃い場所ほど和紙の谷間に粒状化が微かに現れる
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float pigmentDensity = clamp(1.0 - lum, 0.0, 1.0);
  float gran = (n0 - 0.5) * 0.09 * pigmentDensity;
  col = col * (0.94 + 0.08 * diffLight) - gran;

  // 季節の柔らかな斜光ティント
  float sunMask = clamp(1.0 - length(uv - vec2(0.18, 0.12)) * 0.9, 0.0, 1.0);
  col = mix(col, col * uLightTint, sunMask * 0.16);

  // 3. 水墨画モノクロ遷移（ボス撃破・極意昇華のカタルシス演出）
  if (uMonochrome > 0.001) {
    float ink = dot(col, vec3(0.299, 0.587, 0.114));
    ink = smoothstep(0.14, 0.88, ink);
    vec3 sumi = mix(vec3(0.10, 0.12, 0.16), vec3(0.97, 0.95, 0.90), ink);
    col = mix(col, sumi, uMonochrome);
  }

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class WatercolorPostGL {
  constructor(displayCanvas) {
    this.displayCanvas = displayCanvas;
    this.gl = null;
    this.enabled = false;
    this.ripples = [];
    this.monochrome = 0;
    this.lightTint = [1.05, 1.02, 0.96];

    this._init();
  }

  _init() {
    try {
      const gl = this.displayCanvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
      });
      if (!gl) return;
      this.gl = gl;

      const vs = this._compile(gl.VERTEX_SHADER, VERT_SRC);
      const fs = this._compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return;

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

      this.program = prog;
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      const loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      this.uRes = gl.getUniformLocation(prog, 'uRes');
      this.uTime = gl.getUniformLocation(prog, 'uTime');
      this.uMonochrome = gl.getUniformLocation(prog, 'uMonochrome');
      this.uLightTint = gl.getUniformLocation(prog, 'uLightTint');
      this.uRipples = gl.getUniformLocation(prog, 'uRipples');

      this.enabled = true;
    } catch {
      this.enabled = false;
    }
  }

  _compile(type, src) {
    const gl = this.gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  setSeasonTint(stageId) {
    const map = {
      spring: [1.06, 1.02, 0.98],
      summer: [0.95, 1.05, 1.04],
      autumn: [1.08, 0.99, 0.91],
      winter: [0.95, 1.0, 1.08],
    };
    this.lightTint = map[stageId] || map.spring;
  }

  addRipple(uvX, uvY, strength = 1.0) {
    this.ripples.push({ x: uvX, y: uvY, progress: 0, strength });
    if (this.ripples.length > 4) this.ripples.shift();
  }

  triggerMonochromeFlash(amount = 1.0) {
    this.monochrome = Math.max(this.monochrome, amount);
  }

  update(dt) {
    if (this.monochrome > 0) {
      this.monochrome = Math.max(0, this.monochrome - dt * 1.9);
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i].progress += dt * 1.35;
      if (this.ripples[i].progress >= 1) {
        this.ripples.splice(i, 1);
      }
    }
  }

  resize(pixelW, pixelH) {
    if (!this.enabled) return;
    this.displayCanvas.width = pixelW;
    this.displayCanvas.height = pixelH;
    this.gl.viewport(0, 0, pixelW, pixelH);
  }

  present(sourceCanvas, elapsed) {
    if (!this.enabled) return false;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);

    gl.uniform2f(this.uRes, this.displayCanvas.width, this.displayCanvas.height);
    gl.uniform1f(this.uTime, elapsed);
    gl.uniform1f(this.uMonochrome, this.monochrome);
    gl.uniform3fv(this.uLightTint, this.lightTint);

    const flat = new Float32Array(16);
    for (let i = 0; i < Math.min(4, this.ripples.length); i++) {
      const r = this.ripples[i];
      flat[i * 4] = r.x;
      flat[i * 4 + 1] = r.y;
      flat[i * 4 + 2] = r.progress;
      flat[i * 4 + 3] = r.strength;
    }
    gl.uniform4fv(this.uRipples, flat);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
}
