// Owner: Sai Pranay Gundu
// WebGL aurora background. Renders a fullscreen quad with a fragment
// shader: three layered FBM noise fields drift across the screen and
// blend into a navy/blue/violet/cyan palette. Mouse position adds a
// soft parallax.
//
// Want it louder? Bump the three `smoothstep` weights near the bottom
// of the frag shader. Want a different mood? Change the four vec3
// colours.
//
// Raw WebGL, no Three.js. Respects prefers-reduced-motion and falls
// back to a CSS gradient if WebGL isn't available.

(function () {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const canvas = document.getElementById('bg-aurora');
  if (!canvas) return;

  const gl = canvas.getContext('webgl', {alpha: true, antialias: false})
          || canvas.getContext('experimental-webgl');

  if (!gl) {
    // CSS gradient fallback for ancient browsers.
    canvas.style.background =
      'radial-gradient(ellipse at 30% 30%, rgba(99,102,241,0.25), transparent 60%),' +
      'radial-gradient(ellipse at 70% 70%, rgba(236,72,153,0.18), transparent 60%),' +
      '#06060a';
    return;
  }

  const vertSrc = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  // 2D simplex noise after Inigo Quilez, standard 4-octave FBM.
  const fragSrc = `
    precision highp float;
    varying vec2 v_uv;
    uniform float u_time;
    uniform vec2  u_res;
    uniform vec2  u_mouse;

    vec2 hash2(vec2 p) {
      p = vec2(dot(p, vec2(127.1, 311.7)),
               dot(p, vec2(269.5, 183.3)));
      return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
    }

    float snoise(vec2 p) {
      const float K1 = 0.366025404;
      const float K2 = 0.211324865;
      vec2 i = floor(p + (p.x + p.y) * K1);
      vec2 a = p - i + (i.x + i.y) * K2;
      float m = step(a.y, a.x);
      vec2 o = vec2(m, 1.0 - m);
      vec2 b = a - o + K2;
      vec2 c = a - 1.0 + 2.0 * K2;
      vec3 h = max(0.5 - vec3(dot(a,a), dot(b,b), dot(c,c)), 0.0);
      vec3 n = h*h*h*h * vec3(
        dot(a, hash2(i + 0.0)),
        dot(b, hash2(i + o)),
        dot(c, hash2(i + 1.0))
      );
      return dot(n, vec3(70.0));
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * snoise(p);
        p *= 2.0;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = v_uv;
      // aspect-correct coords for the noise sampling
      vec2 pos = (uv * 2.0 - 1.0);
      pos.x *= u_res.x / u_res.y;

      float t = u_time * 0.08;
      vec2 m = (u_mouse - 0.5) * 0.35;
      pos += m;

      float n1 = fbm(pos * 1.2 + vec2( t,        t * 0.3));
      float n2 = fbm(pos * 1.6 + vec2(-t * 0.6,  t * 0.5));
      float n3 = fbm(pos * 0.8 + vec2( t * 0.2, -t * 0.7));

      // Must match --bg in autolens.css so edges fade smoothly into the page.
      vec3 dark   = vec3(0.038, 0.066, 0.135);  // deep navy
      vec3 blue   = vec3(0.231, 0.510, 0.965);  // blue-500
      vec3 violet = vec3(0.545, 0.361, 0.965);  // violet-500
      vec3 cyan   = vec3(0.024, 0.714, 0.831);  // cyan-500

      vec3 col = dark;
      col += blue   * smoothstep(-0.20, 0.70, n1) * 0.42;
      col += violet * smoothstep( 0.00, 0.70, n2) * 0.32;
      col += cyan   * smoothstep( 0.20, 0.80, n3) * 0.22;

      // radial fade toward the edges
      float r = length(uv - 0.5 - m * 0.2) * 1.4;
      col *= smoothstep(1.3, 0.25, r);

      // a touch of film grain to hide banding
      float g = fract(sin(dot(uv * (u_time + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
      col += (g - 0.5) * 0.012;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('[bg] shader compile error:', gl.getShaderInfoLog(s));
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  const v = compile(gl.VERTEX_SHADER, vertSrc);
  const f = compile(gl.FRAGMENT_SHADER, fragSrc);
  if (!v || !f) return;

  const prog = gl.createProgram();
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('[bg] program link error:', gl.getProgramInfoLog(prog));
    return;
  }
  gl.useProgram(prog);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1,-1,  1,-1,  -1,1,  1,1]),
    gl.STATIC_DRAW
  );
  const aPos = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uTime  = gl.getUniformLocation(prog, 'u_time');
  const uRes   = gl.getUniformLocation(prog, 'u_res');
  const uMouse = gl.getUniformLocation(prog, 'u_mouse');

  function resize() {
    // Cap DPR at 1.5 — the shader is cheap but we don't need 4K on a retina.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.floor(window.innerWidth  * dpr);
    const h = Math.floor(window.innerHeight * dpr);
    canvas.width  = w;
    canvas.height = h;
    canvas.style.width  = window.innerWidth  + 'px';
    canvas.style.height = window.innerHeight + 'px';
    gl.viewport(0, 0, w, h);
  }
  resize();
  window.addEventListener('resize', resize);

  let mx = 0.5, my = 0.5;
  let smX = 0.5, smY = 0.5;
  window.addEventListener('mousemove', (e) => {
    mx = e.clientX / window.innerWidth;
    my = 1 - e.clientY / window.innerHeight;
  }, {passive: true});

  const t0 = performance.now();
  function frame() {
    smX += (mx - smX) * 0.04;
    smY += (my - smY) * 0.04;

    gl.uniform1f(uTime,  (performance.now() - t0) / 1000);
    gl.uniform2f(uRes,   canvas.width, canvas.height);
    gl.uniform2f(uMouse, smX, smY);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(frame);
  }
  frame();
})();
