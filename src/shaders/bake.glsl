// Runs the slow noise once and stores it in textures. scene.glsl only looks them up.
// BAKE 0: planet, one cube face. 1: nebula, one slice. 2: galaxy disc.
// 3: sky nebula as seen by the camera. 4: sky nebula in every direction, one cube face.
// 5: threads of a supernova remnant, one slice. 6: the land of a ring world, unrolled.
// The offset turns the sky, in world directions: clouds keep their shape wherever the camera looks.
vec3 turnSky(vec3 d) {
  vec2 a = vec2(nebula_x, nebula_y) * 0.3, c = cos(a), s = sin(a);
  d = vec3(c.x * d.x + s.x * d.z, d.y, c.x * d.z - s.x * d.x);
  return vec3(d.x, c.y * d.y + s.y * d.z, c.y * d.z - s.y * d.y);
}
vec4 skyNebula(vec3 rd) {
  vec3 q = turnSky(rd);
  float blob = noise(q * 2.1 + 31.0) * 0.75 + noise(q * 4.3 + 11.0) * 0.25;
  float mask = smoothstep(0.78 - 0.6 * nebula_coverage, 1.02 - 0.55 * nebula_coverage, blob);
  if (mask <= 0.0) return vec4(0);
  vec3 p = q * nebula_scale * 1.6 + animation_drift * vec3(cos(TAU * t) - 1.0, sin(TAU * t), 0);
  float d = smoothstep(0.22, 0.85, nebula(p) * (0.45 + 0.75 * mask)) * mask;
  d *= 1.0 + 0.7 * smoothstep(0.35, 0.9, ridged(p * 1.3 + 7.0, 4.0)) * mask;
  float dk = smoothstep(0.5, 0.72, fbm(p * 1.4 + 61.0, 4.0)) * nebula_dust;
  float x = clamp(d * 1.5 * nebula_density, 0.0, 1.2);
  vec3 col = x < 0.5 ? mix(nebula_outer, nebula_mid, x * 2.0) : mix(nebula_mid, nebula_core, min(x * 2.0 - 1.0, 1.0));
  return vec4(col * smoothstep(0.0, 0.3, x) * (1.0 - 0.85 * dk), clamp(x * 0.8, 0.0, 0.85));
}
uniform int uFace;
vec3 faceDir() {
  vec2 q = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  return normalize(uFace == 0 ? vec3(1, -q.y, -q.x) : uFace == 1 ? vec3(-1, -q.y, q.x) : uFace == 2 ? vec3(q.x, 1, q.y)
    : uFace == 3 ? vec3(q.x, -1, -q.y) : uFace == 4 ? vec3(q.x, -q.y, 1) : vec3(-q.x, -q.y, -1));
}
#if BAKE == 0
void main() {
  vec3 p = faceDir();
  // Height is split in two halves, because one half-float is too coarse for slopes
  float h = height(p), hi = floor(h * 64.0) / 64.0;
  outColor = vec4(hi, h - hi, clouds(p), ridged(p * 13.0, 5.0));
}
#elif BAKE == 1
uniform float uSlice; uniform vec3 uVolC; uniform float uVolH;
void main() {
  vec3 x = vec3(gl_FragCoord.xy / uSize, uSlice) * 2.0 - 1.0;
  if (dot(x, x) > 1.08) { outColor = vec4(0); return; }
  vec3 np = uVolC + x * uVolH;
  outColor = vec4(nebula(np), noise(np * 1.7 + 40.0), 0, 1);
}
#elif BAKE == 2
void main() {
  vec2 q = (gl_FragCoord.xy / uSize * 2.0 - 1.0) * 1.75;
  vec3 p = vec3(q.x, 0, q.y); float r = length(q), a = atan(p.z, p.x);
  float lane = spiral(r, a + 0.32 * sign(galaxy_twist), galaxy_arms, galaxy_twist, 3.0) * smoothstep(0.4, 0.62, fbm(p * 6.0 + 20.0, 4.0));
  outColor = vec4(galaxy(p, r, a), lane, smoothstep(0.6, 0.75, noise(p * 15.0)), 1);
}
#elif BAKE == 3
uniform mat3 uCam; uniform float uFocal; uniform vec2 uShift;
void main() {
  vec2 uv = (gl_FragCoord.xy / uSize * uGrid - uOrigin - uCenter) / uHalf;
  outColor = skyNebula(normalize(uCam * vec3(uv - uShift, -uFocal)));
}
#elif BAKE == 4
void main() { outColor = skyNebula(faceDir()); }
#elif BAKE == 5
uniform float uSlice;
void main() {
  vec3 x = vec3(gl_FragCoord.xy / uSize, uSlice) * 2.0 - 1.0;
  if (dot(x, x) > 1.08) { outColor = vec4(0); return; }
  outColor = vec4(shell(x * 2.6), noise(x * 3.4 + 40.0), 0, 1);
}
#elif BAKE == 6
void main() {
  // The ring unrolled: once around from left to right, and from rim to rim
  vec2 q = gl_FragCoord.xy / uSize; float a = TAU * q.x;
  vec3 p = vec3(cos(a), sin(a), (q.y - 0.5) * ringworld_width);
  float h = land(p), hi = floor(h * 64.0) / 64.0;
  outColor = vec4(hi, h - hi, fbm(warp(p * vec3(4.0, 4.0, 7.0) + 30.0, 0.5), 5.0), ridged(p * 24.0, 5.0));
}
#endif
