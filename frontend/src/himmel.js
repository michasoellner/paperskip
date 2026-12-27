// Der Himmel im „Papierflug“: ziehende Wolken, auf der Grafikkarte gerechnet. Ohne sie bleibt der Farbverlauf aus flug.css stehen.
// Auf der Reise vergeht ein Tag: `hour` 0 ist Morgen, 1 Mittag, 2 goldener Nachmittag, 3 Abend. `lift` hebt die Ansicht über die Wolken.

const vertex = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'
const fragment = `precision highp float;
uniform vec2 size; uniform float time, night, hour, lift;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p) { float v = 0., a = .5; mat2 turn = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 6; i++) { v += a * noise(p); p = turn * p; a *= .5; } return v; }
float cloud(vec2 p) { vec2 q = vec2(fbm(p + time * .02), fbm(p + vec2(5.2, 1.3) - time * .014)); return fbm(p + q * 1.5 + vec2(time * .035, 0.)); }
vec3 day(vec3 dawn, vec3 noon, vec3 gold, vec3 dusk) { return mix(mix(mix(dawn, noon, clamp(hour, 0., 1.)), gold, clamp(hour - 1., 0., 1.)), dusk, clamp(hour - 2., 0., 1.)); }
void main() {
  vec2 uv = gl_FragCoord.xy / size, p = vec2(uv.x * size.x / size.y, uv.y * 1.9 + lift) * 1.7;
  float d = cloud(p), toward = cloud(p + vec2(.10, -.13));
  float light = clamp((d - toward) * 3.4 + .55, 0., 1.), cover = smoothstep(.44, .78, d) * mix(.75, 1., uv.y);
  vec3 low = mix(day(vec3(.965, .800, .705), vec3(.960, .930, .860), vec3(.985, .840, .640), vec3(.965, .745, .700)), vec3(.330, .245, .350), night),
    high = mix(day(vec3(.615, .690, .790), vec3(.560, .735, .850), vec3(.690, .720, .770), vec3(.690, .650, .800)), vec3(.085, .105, .180), night);
  vec3 sky = mix(low, high, smoothstep(-.05, .95, uv.y));
  float sun = exp(-distance(vec2(uv.x * size.x / size.y, uv.y), vec2((.74 - .16 * hour) * size.x / size.y, .16 + .5 * sin(hour * 1.047))) * 2.6);
  sky += sun * mix(vec3(.16, .11, .02), vec3(.17, .07, .05), night);
  vec3 shade = mix(day(vec3(.665, .640, .735), vec3(.690, .760, .830), vec3(.780, .690, .680), vec3(.720, .635, .740)), vec3(.150, .150, .240), night),
    bright = mix(day(vec3(1., .945, .900), vec3(1., .990, .965), vec3(1., .950, .850), vec3(1., .915, .890)), vec3(.400, .310, .385), night);
  vec3 color = mix(sky, mix(shade, bright, light), cover);
  gl_FragColor = vec4(color + (hash(gl_FragCoord.xy) - .5) / 128., 1.);
}`

/** Liefert eine Funktion, die den Himmel nach `t` Sekunden zeichnet, oder null, wenn die Grafikkarte nicht mitspielt. */
export function sky(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.bindAttribLocation(program, 0, 'p')
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0)
  const at = (name) => gl.getUniformLocation(program, name), size = at('size'), time = at('time'), night = at('night'), hour = at('hour'), lift = at('lift')
  return (t, dark, daytime = 0, up = 0) => {
    // Wolken sind weich: 640 Punkte Breite reichen, der Rest ist Vergrößern.
    const w = Math.min(640, canvas.clientWidth || 640), h = Math.round((w * canvas.clientHeight) / canvas.clientWidth) || 400
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h) }
    gl.uniform2f(size, w, h)
    gl.uniform1f(time, t)
    gl.uniform1f(night, dark ? 1 : 0)
    gl.uniform1f(hour, daytime)
    gl.uniform1f(lift, up)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
