// ---- constants & helpers available to user functions ----
const float PI = 3.14159265359;
const float TAU = 6.28318530718;

uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
// Integer hash: the same seed gives the same picture on every GPU.
vec3 hash3(vec3 cell) {
  uvec3 q = uvec3(ivec3(floor(cell))) + uint(seed) * uvec3(73u, 157u, 311u);
  return vec3(pcg(q) >> 8u) / 16777216.0;
}
float hash(vec3 cell) { return hash3(cell).x; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

float grad(vec3 i, vec3 f, vec3 o) { return dot(hash3(i + o) * 2.0 - 1.0, f - o); }
// Smooth noise, about -0.6..0.6
float snoise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(grad(i, f, vec3(0,0,0)), grad(i, f, vec3(1,0,0)), u.x),
        mix(grad(i, f, vec3(0,1,0)), grad(i, f, vec3(1,1,0)), u.x), u.y),
    mix(mix(grad(i, f, vec3(0,0,1)), grad(i, f, vec3(1,0,1)), u.x),
        mix(grad(i, f, vec3(0,1,1)), grad(i, f, vec3(1,1,1)), u.x), u.y), u.z);
}
float noise(vec3 p) { return clamp(0.5 + snoise(p) * 0.9, 0.0, 1.0); }
const mat3 OCT = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
float fbm(vec3 p, float octaves) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 10; i++) {
    if (float(i) >= octaves) break;
    s += a * snoise(p);
    p = OCT * p * 2.02 + 17.3; a *= 0.5;
  }
  return clamp(0.5 + s * 1.15, 0.0, 1.0);
}
float fbm(vec3 p) { return fbm(p, 5.0); }
float ridged(vec3 p, float octaves) {
  float a = 0.5, s = 0.0, w = 1.0;
  for (int i = 0; i < 10; i++) {
    if (float(i) >= octaves) break;
    float n = 1.0 - min(abs(snoise(p)) * 2.2, 1.0);
    n *= n * w; w = clamp(n * 1.8, 0.0, 1.0);
    s += a * n;
    p = OCT * p * 2.05 + 9.1; a *= 0.5;
  }
  return clamp(s * 1.25, 0.0, 1.0);
}
float ridged(vec3 p) { return ridged(p, 5.0); }
float billow(vec3 p, float octaves) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 10; i++) {
    if (float(i) >= octaves) break;
    s += a * min(abs(snoise(p)) * 2.2, 1.0);
    p = OCT * p * 2.03 + 5.7; a *= 0.5;
  }
  return clamp(s * 1.2, 0.0, 1.0);
}
float billow(vec3 p) { return billow(p, 5.0); }
// Distances to the nearest and second nearest random points
vec2 cells2(vec3 p) {
  vec3 i = floor(p); vec2 d = vec2(9.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 c = i + vec3(x, y, z);
    float l = length(c + hash3(c) - p);
    if (l < d.x) d = vec2(l, d.x); else if (l < d.y) d.y = l;
  }
  return d;
}
float cells(vec3 p) { return cells2(p).x; }
float cracks(vec3 p) { vec2 d = cells2(p); return clamp(d.y - d.x, 0.0, 1.0); }
// Impact craters: bowl, raised rim, ejecta. About -1..0.4, 0 = untouched ground
float craters(vec3 p) {
  vec3 i = floor(p); float h = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 c = i + vec3(x, y, z), r = hash3(c), q = hash3(c + 71.0);
    float size = 0.12 + 0.38 * q.x * q.x;
    float d = length(c + 0.2 + 0.6 * r - p) / size;
    if (d < 1.6) h += (d < 1.0 ? d * d * 1.35 - 1.0 : 0.35 * (1.6 - d) / 0.6) * (0.4 + 0.6 * q.y);
  }
  return h;
}
vec3 warp(vec3 p, float amount) {
  if (amount <= 0.0) return p;
  return p + 2.0 * amount * vec3(fbm(p + 3.1, 3.0) - 0.5, fbm(p + 47.2, 3.0) - 0.5, fbm(p + 91.7, 3.0) - 0.5);
}
float spiral(float r, float a, float arms, float twist, float sharpness) {
  return pow(0.5 + 0.5 * cos(arms * (a - twist * log(r + 0.06))), sharpness);
}
