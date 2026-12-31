const float FAR = 1e9;
// Baked by bake.glsl
uniform highp samplerCube uPlanet;   // height (two halves), clouds, fine ridges
uniform highp sampler3D uVolume;     // nebula density, dust
uniform highp sampler2D uDisc;       // galaxy pattern, dust lanes, knots
uniform highp sampler2D uSky;        // nebula behind everything
uniform highp samplerCube uSkyCube;  // the same, in every direction
uniform highp sampler2D uStrip;      // land of a ring world, like uPlanet
uniform highp sampler3D uShell;      // threads of a remnant, unevenness
uniform vec3 uVolC; uniform float uVolH, uTexel;
float mapHeight(vec3 p) { vec2 h = texture(uPlanet, p).rg; return h.x + h.y; }
float gMin;       // grid pixels per unit of uv
vec2 gPix;        // integer grid pixel being drawn, counted from the corner of the picture frame
vec2 gShift;      // view shift applied to the background

vec3 loopDrift(vec3 p) { return p + animation_drift * vec3(cos(TAU * t), sin(TAU * t), 0.0) - animation_drift * vec3(1, 0, 0); }
vec3 rotY(vec3 p, float a) { p.xz = rot(a) * p.xz; return p; }
vec3 rotZ(vec3 p, float a) { p.xy = rot(a) * p.xy; return p; }
vec3 dirAE(float az, float el) { az = radians(az); el = radians(el); return vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)); }
vec2 sphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd), h = b * b - dot(ro, ro) + r * r;
  if (h < 0.0) return vec2(FAR);
  h = sqrt(h); return vec2(-b - h, -b + h);
}
vec3 ramp3(vec3 a, vec3 b, vec3 c, float x) { return x < 0.5 ? mix(a, b, x * 2.0) : mix(b, c, min(x * 2.0 - 1.0, 1.0)); }

// ---------------------------------------------------------------- background
vec3 starTint(float x) {
  vec3 c = x < 0.5 ? mix(vec3(1.0, 0.62, 0.42), vec3(1.0), x * 2.0) : mix(vec3(1.0), vec3(0.6, 0.75, 1.0), x * 2.0 - 1.0);
  return mix(vec3(0.93, 0.91, 0.88), c, stars_tint);
}
vec3 cubeUV(vec3 d) {
  vec3 a = abs(d);
  if (a.x >= a.y && a.x >= a.z) return vec3(d.yz / a.x, d.x > 0.0 ? 0.0 : 1.0);
  if (a.y >= a.z) return vec3(d.xz / a.y, d.y > 0.0 ? 2.0 : 3.0);
  return vec3(d.xy / a.z, d.z > 0.0 ? 4.0 : 5.0);
}
vec3 cubeDir(vec2 uv, float f) {
  if (f < 0.5) return vec3(1.0, uv); if (f < 1.5) return vec3(-1.0, uv);
  if (f < 2.5) return vec3(uv.x, 1.0, uv.y); if (f < 3.5) return vec3(uv.x, -1.0, uv.y);
  if (f < 4.5) return vec3(uv, 1.0); return vec3(uv, -1.0);
}
// Offset from this pixel to a direction in the sky, in grid pixels
vec2 toPix(vec3 d, float focal) {
  vec3 c = transpose(uCam) * d;
  if (c.z > -0.05) return vec2(FAR);
  return floor(uCenter + (c.xy / -c.z * focal + gShift) * gMin) - gPix;
}
vec3 starLayer(vec3 rd, float focal, float n, float layer, float chance, float glint) {
  vec3 q = cubeUV(rd); vec2 base = floor(q.xy * n); vec3 sum = vec3(0);
  float unit = max(1.0, gMin / 300.0) * stars_size;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 cell = base + vec2(x, y);
    vec3 id = vec3(cell, q.z + 10.0 * layer), h = hash3(id);
    if (h.z > chance) continue;
    vec3 h2 = hash3(id + vec3(0, 0, 500));
    vec2 suv = (cell + 0.1 + 0.8 * h.xy) / n;
    if (max(abs(suv.x), abs(suv.y)) > 1.0) continue;
    vec2 d = abs(toPix(normalize(cubeDir(suv, q.z)), focal));
    if (d.x > 40.0 * unit || d.y > 40.0 * unit) continue;
    float tw = 1.0 - animation_twinkle * (0.5 + 0.5 * sin(TAU * (t * (1.0 + floor(h2.z * 3.0)) + h2.x)));
    float b = mix(0.12, 0.7, h2.y * h2.y) + glint * 0.6;
    if (glint < 0.5) tw = mix(1.0, tw, 0.6);
    float core = unit <= 1.0 ? step(max(d.x, d.y), 0.5) : exp(-dot(d, d) / (unit * unit * 0.6));
    float len = glint * unit * (1.5 + 2.5 * h2.x) * mix(1.0, 0.6 + tw * 0.4, animation_twinkle);
    float arm = glint > 0.0 ? max(step(d.y, 0.5 * unit) * max(0.0, 1.0 - d.x / (len + 0.5)), step(d.x, 0.5 * unit) * max(0.0, 1.0 - d.y / (len + 0.5))) : 0.0;
    sum += starTint(h2.x) * tw * (core * b + arm * 0.8);
  }
  return sum;
}
vec3 miniGalaxy(vec2 p, vec3 h, vec3 col) {           // p in units of its radius
  p = rot(h.x * TAU) * p; p.y /= 0.25 + 0.75 * h.y;
  float r = length(p); if (r > 1.6) return vec3(0);
  float a = atan(p.y, p.x), arm = h.z > 0.35 ? spiral(r, a, 2.0, h.x > 0.5 ? 2.6 : -2.6, 1.5) : 0.7;
  return col * (0.9 * exp(-r * 3.2) * (0.35 + 1.3 * arm) * smoothstep(1.6, 0.7, r)) + vec3(1.0, 0.92, 0.82) * 0.9 * exp(-r * 9.0);
}
vec3 galaxyLayer(vec3 rd, float n, float layer, float chance, float size, vec3 warm, vec3 cool) {
  vec3 q = cubeUV(rd); vec2 base = floor(q.xy * n); vec3 sum = vec3(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 cell = base + vec2(x, y); vec3 id = vec3(cell, 100.0 + q.z + 10.0 * layer), h = hash3(id);
    if (h.z > chance) continue;
    vec3 h2 = hash3(id + vec3(0, 0, 500));
    vec2 suv = (cell + 0.2 + 0.6 * h.xy) / n;
    vec3 d = normalize(cubeDir(suv, q.z)) - rd;
    float s = size * mix(0.12, 0.6, h2.x * h2.x) / n;
    sum += miniGalaxy(vec2(dot(d, uCam[0]), dot(d, uCam[1])) / s, h2.yzx, mix(warm, cool, step(0.45, h2.y) * h2.z));
  }
  return sum;
}
vec3 stars(vec3 rd, float focal) {
  float k = stars_density; if (k <= 0.0) return vec3(0);
  vec3 s = starLayer(rd, focal, 26.0, 0.0, k * 0.7, 0.0) * 0.7 + starLayer(rd, focal, 14.0, 1.0, k * 0.5, 0.0);
  s += starLayer(rd, focal, 5.0, 2.0, k * stars_glints * 1.2, 1.0);
  return s * stars_brightness;
}
vec3 sky(vec3 rd, float focal, bool withNebula) {
  vec3 c = stars(rd, focal);
  if (stars_galaxies > 0.0) c += galaxyLayer(rd, 4.0, 5.0, stars_galaxies * 0.6, 0.55, mix(nebula_mid, nebula_core, 0.3), nebula_mid);
  if (withNebula && nebula_density > 0.0) { vec4 n = texture(uSky, gl_FragCoord.xy / uGrid); c = c * (1.0 - n.a * 0.7) + n.rgb; }
  return background(rd, c);
}

// ------------------------------------------------------------------- planets
#if SCALE <= 2
vec3 surfaceColor(vec3 p, float h, out float water) {
#if BODY == 1
  water = 0.0;
  float turb = (fbm(vec3(p.x * 2.5, p.y * 5.0, p.z * 2.5), 5.0) - 0.5) * body_storms;
  float y = p.y * body_bands + turb * 2.2 + (h - 0.5) * body_storms * 2.0;
  float b = noise(vec3(3.7, y, 1.3)), b2 = noise(vec3(9.1, y * 2.7, 4.2));
  vec3 col = mix(body_ocean, body_low, smoothstep(0.25, 0.5, b));
  col = mix(col, body_mid, smoothstep(0.45, 0.65, b));
  col = mix(col, body_high, smoothstep(0.55, 0.8, b2));
  vec3 sp = normalize(vec3(0.35, -0.32, 0.88)); vec3 dv = p - sp; dv.y *= 1.9;
  float spot = smoothstep(0.34, 0.2, length(dv) + turb * 0.12) * step(0.01, body_storms);
  col = mix(col, mix(body_mid, body_high, 0.5 + 0.5 * sin(length(dv) * 45.0 + turb * 6.0)), spot);
  col = mix(col, body_ice, smoothstep(1.02 - body_iceCaps, 1.12 - body_iceCaps, abs(p.y) + turb * 0.1) * 0.7);
#else
  float sea = body_seaLevel;
  water = smoothstep(sea + 0.004, sea - 0.004, h);
  float k = clamp((h - sea) / max(0.42 * (1.0 - sea) + 0.05, 0.05), 0.0, 1.0);
  vec3 land = mix(body_low, body_mid, smoothstep(0.12, 0.45, k));
  land = mix(land, body_high, smoothstep(0.5, 0.85, k));
  vec3 deep = body_ocean * mix(1.35, 0.7, clamp((sea - h) * 5.0, 0.0, 1.0));
  vec3 col = mix(land, deep, water);
  float ice = body_iceCaps <= 0.0 ? 0.0 : smoothstep(1.0 - body_iceCaps, 1.04 - body_iceCaps, abs(p.y) + (h - 0.5) * 0.5);
  col = mix(col, body_ice, ice); water *= 1.0 - ice;
#endif
  return surface(p, h, col);
}
// How built-up a place is: people like coasts, lowlands and warm latitudes
float settled(vec3 p, float h) {
  float want = 0.7 * fbm(p * 6.0 + 5.0, 3.0) + 0.22 * (1.0 - smoothstep(0.0, 0.1, h - body_seaLevel)) + 0.15 * (1.0 - abs(p.y));
  float edge = mix(0.78, 0.1, body_civilization);
  return smoothstep(edge, edge + 0.18, want);
}
float cityLights(vec3 p, float dens, float freq) {
  float civ = body_civilization;
  float v = step(1.0 - dens * (0.2 + 0.65 * civ), hash(p * freq)) * (0.45 + 0.55 * hash(p * freq + 300.0));
  v += step(0.96 - 0.12 * civ, hash(p * freq * 0.4 + 90.0)) * dens * 0.7;
  if (civ > 0.35) { vec2 c = cells2(p * 6.0); v += smoothstep(0.06, 0.02, c.y - c.x) * dens * (civ - 0.35); } // roads
  return min(v, 1.4) * body_cities;
}
float cloudAt(vec3 p) {
  if (clouds_cover <= 0.0) return 0.0;
  float edge = mix(0.82, 0.22, clouds_cover);
  return smoothstep(edge - clouds_softness, edge + clouds_softness, texture(uPlanet, rotY(p, TAU * turn * animation_clouds)).b);
}
float bodyHeight(vec3 p) {
#if BODY == 1
  return mapHeight(p);
#else
  return max(mapHeight(p), body_seaLevel);
#endif
}
// p, v, l in the planet's own rotating frame; p on the unit sphere
vec3 shadePlanet(vec3 p, vec3 v, vec3 l, float shadow, float detail) {
#if BODY == 2
  float g = height(loopDrift(p * 1.0)), gran = cracks(loopDrift(p * 9.0));
  float mu = max(dot(p, v), 0.0);
  vec3 c = mix(body_mid, body_high, smoothstep(0.35, 0.75, g + gran * 0.25));
  c = mix(c, body_low, smoothstep(body_seaLevel - 0.08, body_seaLevel - 0.16, g));
  c = surface(p, g, c);
  return c * (0.35 + 0.85 * pow(mu, 0.55)) * light_intensity;
#else
  float h = mapHeight(p), water; vec3 col = surfaceColor(p, h, water), n = p;
#if BODY == 0
  if (body_relief > 0.0 && detail > 0.0) {
    vec3 a = normalize(cross(p, abs(p.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), b = cross(p, a);
    float e = max(0.006, uTexel), h0 = max(h, body_seaLevel);
    float da = bodyHeight(normalize(p + a * e)) - h0, db = bodyHeight(normalize(p + b * e)) - h0;
    n = normalize(p - body_relief * (a * da + b * db) / e * 0.6);
  }
#endif
  float day = smoothstep(-0.08, 0.15, dot(p, l));
  float diff = max(dot(n, l), 0.0) * day * shadow;
  float cl = cloudAt(p);
  float sh = clouds_shadow > 0.0 ? cloudAt(normalize(p + l * 0.045)) * clouds_shadow : 0.0;
  vec3 lc = light_color * light_intensity;
  float urban = body_cities > 0.0 ? settled(p, h) * (1.0 - water) : 0.0;
  col = mix(col, vec3(0.42, 0.41, 0.4), urban * body_civilization * body_civilization * 0.7);
  vec3 c = col * (lc * diff * (1.0 - sh) + light_ambient);
  c += lc * water * day * shadow * pow(max(dot(reflect(-l, p), v), 0.0), 40.0) * 0.6;
  if (body_cities > 0.0) {
    c += body_cityColor * cityLights(p, urban, 70.0) * (1.0 - day);
  }
  float cd = max(dot(p, l) * 0.9 + 0.1, 0.0) * day * shadow;
  c = mix(c, clouds_color * (lc * cd + light_ambient), cl);
  float rim = pow(1.0 - max(dot(p, v), 0.0), 3.0);
  c += atmosphere_color * rim * atmosphere_density * lc * smoothstep(-0.35, 0.4, dot(p, l)) * shadow;
  return c;
#endif
}
vec3 halo(vec3 ro, vec3 rd, float R, vec3 l) {
  float b = -dot(ro, rd); if (b < 0.0) return vec3(0);
  vec3 q = ro + rd * b; float d = length(q) - R;
#if BODY == 2
  float a = atan(dot(q, uCam[1]), dot(q, uCam[0])), x = max(d, 0.0) / R;
  float fl = fbm(loopDrift(vec3(cos(a) * 2.2, sin(a) * 2.2, x * 1.5)), 5.0);
  float k = exp(-x * 9.0) * 0.9 + exp(-x * mix(9.0, 1.6, fl)) * 0.55 * fl;
  return mix(body_low, body_mid, exp(-x * 5.0)) * k * (0.4 + atmosphere_density) * light_intensity;
#else
  if (atmosphere_density <= 0.0) return vec3(0);
  float g = exp(-max(d, 0.0) / (0.045 * R * (0.4 + atmosphere_density)));
  return atmosphere_color * g * atmosphere_density * 0.75 * light_color * light_intensity * smoothstep(-0.45, 0.6, dot(normalize(q), l));
#endif
}
vec3 shadeMoon(vec3 n, vec3 l) {
  float e = 0.03, k = craters(n * 3.2);
  vec3 a = normalize(cross(n, vec3(0.1, 1, 0.2))), b = cross(n, a);
  vec3 m = normalize(n - 0.18 * (a * (craters((n + a * e) * 3.2) - k) + b * (craters((n + b * e) * 3.2) - k)) / e);
  float d = max(dot(m, l), 0.0) * smoothstep(-0.05, 0.15, dot(n, l));
  return moon_color * (0.8 + 0.25 * k) * (d * light_color * light_intensity + light_ambient);
}
// The first moon follows the knobs exactly; the others are varied, further out and slower
void moonOrbit(int i, out float az, out float el, out float dist, out float size) {
  float fi = float(i), spin = turn * animation_orbit * (moon_count - fi); vec3 h = i == 0 ? vec3(0, 0.5, 0) : hash3(vec3(fi, 41, 3));
  az = moon_angle + 360.0 * (h.x + spin);
  el = moon_inclination * cos(TAU * (h.x + spin)) + (h.y - 0.5) * 24.0;
  dist = moon_distance * (1.0 + 0.32 * fi); size = i == 0 ? moon_size : moon_size * (0.4 + 0.75 * h.z);
}
#if SCALE <= 1
// Small sprites on circular orbits, drawn on the pixel grid
vec3 drawSatellites(vec3 col, vec3 ro, vec3 rd, float focal, vec2 shift, float R, vec3 l, float best) {
  for (int i = 0; i < int(satellites_count); i++) {
    vec3 h = hash3(vec3(i, 31, 7)), g = hash3(vec3(i, 32, 7));
    float A = R * (satellites_altitude + h.x * satellites_spread * 0.6);
    float inc = radians(satellites_inclination) + (h.y - 0.5) * satellites_spread * PI, node = h.z * TAU * satellites_spread;
#if SCALE == 0
    inc += PI * 0.5;                                     // cross the sky instead of circling the horizon
#endif
    vec3 X = vec3(cos(node), 0, sin(node)), n = vec3(sin(inc) * sin(node), cos(inc), -sin(inc) * cos(node)), Y = cross(n, X);
    float ang = TAU * (h.x + g.x + turn * animation_satellites * (g.y < 0.5 ? 1.0 : 2.0));
    if (satellites_trails > 0.0) {
      float dn = dot(rd, n), k = -dot(ro, n) / dn;
      if (k > 0.0 && k < best) {
        vec3 q = ro + rd * k;
        if (abs(length(q) - A) < 0.7 * k / (focal * gMin) / max(abs(dn), 0.12)) {
          float da = mod((ang - atan(dot(q, Y), dot(q, X))) * sign(animation_satellites + 1e-4), TAU);
          col += satellites_color * 0.6 * satellites_trails * max(0.0, 1.0 - da / (0.3 + 2.2 * satellites_trails));
        }
      }
    }
    vec3 P = A * (X * cos(ang) + Y * sin(ang)), c = transpose(uCam) * (P - ro);
    if (c.z > -0.02 || length(P - ro) > best) continue;
    vec2 d = floor((c.xy / -c.z * focal + shift) * gMin + uCenter) - gPix;
    float s = gMin * focal * 0.02 * satellites_size * R / -c.z; vec2 u = abs(d) / max(s, 1.0);
    if (u.x > 3.0 || u.y > 1.0) continue;
    vec2 sh = sphere(P, l, R); float lit = sh.x < FAR && sh.y > 0.0 ? 0.12 : 1.0;
    vec3 sun = light_color * light_intensity;
    bool hull = s < 1.5 ? max(u.x, u.y) < 0.5 : u.x < 0.75 && u.y < 0.95, panel = !hull && u.x > 0.95 && u.y < 0.55;
    if (hull) col = satellites_color * sun * lit;
    else if (panel && s >= 1.0) col = vec3(0.22, 0.36, 0.75) * sun * lit * (mod(d.x, max(2.0, floor(s))) < 1.0 ? 0.6 : 1.1) + 0.02;
    if (max(abs(d.x), abs(d.y)) < max(0.5, s * 0.3)) col += vec3(1.6, 0.15, 0.1) * satellites_blink * step(0.6, sin(TAU * (t * 6.0 + g.z)));
  }
  return col;
}
#endif
float ringDensity(float r) {
  float R = body_size, x = (r / R - rings_inner) / max(rings_outer - rings_inner, 0.01);
  if (x < 0.0 || x > 1.0) return 0.0;
  float d = 0.35 + 0.9 * noise(vec3(x * rings_detail, 0.5, 8.5)) * (0.5 + noise(vec3(x * rings_detail * 3.7, 2.5, 3.5)));
  d *= smoothstep(0.0, 0.04, x) * smoothstep(1.0, 0.94, x) * (1.0 - 0.9 * smoothstep(0.025, 0.012, abs(x - 0.68)));
  return clamp(d, 0.0, 1.0) * rings_opacity;
}
#endif

// --------------------------------------------------------------------- orbit
#if SCALE == 1
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 2.0;
  vec3 ro = uCam[2] * camera_distance, l = dirAE(light_azimuth, light_elevation);
  vec3 rd = normalize(uCam * vec3(uv - vec2(body_x, body_y), -focal));
  vec3 bg = sky(normalize(uCam * vec3(bgUV, -focal)), focal, true);
  float R = body_size, tilt = radians(body_tilt), spin = radians(body_spin) + TAU * turn * animation_spin;
  vec3 axis = rotZ(vec3(0, 1, 0), -tilt), col = bg; float best = FAR;

  vec2 hit = sphere(ro, rd, R);
  if (hit.x < FAR && hit.x > 0.0) {
    vec3 n = (ro + rd * hit.x) / R; float sh = 1.0;
    if (rings_opacity > 0.0) {
      float k = -dot(n * R, axis) / dot(l, axis);
      if (k > 0.0) sh = 1.0 - 0.75 * ringDensity(length(n * R + l * k));
    }
    col = shadePlanet(rotY(rotZ(n, tilt), spin), rotY(rotZ(-rd, tilt), spin), rotY(rotZ(l, tilt), spin), sh, 1.0);
    best = hit.x;
  } else col += halo(ro, rd, R, l);

  if (moon_size > 0.0) {
    vec3 n = vec3(0);
    for (int i = 0; i < int(moon_count); i++) {
      float az, el, ds, sz; moonOrbit(i, az, el, ds, sz);
      vec3 mp = ds * R * dirAE(az, el); vec2 m = sphere(ro - mp, rd, sz * R);
      if (m.x < best && m.x > 0.0) { best = m.x; n = (ro - mp + rd * m.x) / (sz * R); }
    }
    if (n != vec3(0)) col = shadeMoon(n, l);
  }
  if (rings_opacity > 0.0) {
    float k = -dot(ro, axis) / dot(rd, axis);
    if (k > 0.0 && k < best) {
      vec3 q = ro + rd * k; float d = ringDensity(length(q));
      if (d > 0.0) {
        vec2 s = sphere(q, l, R); float lit = s.x < FAR && s.y > 0.0 ? 0.06 : 1.0;
        float side = dot(l, axis) * dot(ro, axis) > 0.0 ? 1.0 : 0.55;
        col = mix(col, rings_color * (light_color * light_intensity * lit * side + light_ambient) * (0.55 + 0.6 * d), d);
      }
    }
  }
  return drawSatellites(col, ro, rd, focal, vec2(camera_x + body_x, camera_y + body_y), R, l, best);
}
#endif

// -------------------------------------------------------------------- ground
#if SCALE == 0
// The camera floats over the north pole of a local frame; `gMap` turns local
// positions into planet coordinates, so orbit and ground share one planet.
mat3 gMap;
// Following the sky, the land rolls by at `uSpin`. Following the land, `uSkyTurn` wheels the sky
// around the pole instead, and uCam is the camera as the sky sees it.
uniform float uSpin; uniform mat3 uSkyTurn;
vec3 toPlanet(vec3 n) { n.yz = rot(uSpin) * n.yz; return gMap * n; }
float terrain(vec3 n) {
#if BODY == 0
  vec4 m = texture(uPlanet, toPlanet(n)); float h = m.r + m.g;
  if (h > body_seaLevel) h += ground_detail * 0.16 * (m.a - 0.25) * smoothstep(0.0, 0.08, h - body_seaLevel);
  return max(h, body_seaLevel);
#else
  return body_seaLevel;
#endif
}
float radius(vec3 n) { return 1.0 + ground_relief * (terrain(n) - body_seaLevel); }

vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = mix(2.2, 0.8, ground_wide), la = radians(90.0 - ground_lat), lo = radians(ground_lon + body_spin);
  gMap = mat3(cos(lo), 0, -sin(lo), 0, 1, 0, sin(lo), 0, cos(lo)) * mat3(1, 0, 0, 0, cos(la), sin(la), 0, -sin(la), cos(la));
  // uCam already holds heading and look; altitude is measured from the terrain below
  vec3 up = vec3(0, 1, 0), ro = up * (radius(up) + ground_altitude);
  vec3 sl = dirAE(180.0 - light_azimuth, light_elevation), rd = uSkyTurn * normalize(uCam * vec3(uv, -focal)), l = uSkyTurn * sl;
  float dens = atmosphere_density, sunUp = smoothstep(-0.25, 0.25, l.y);
  vec3 lc = light_color * light_intensity;

  float top = 1.0 + ground_relief * max(1.15 - body_seaLevel, 0.05);
  float tHit = -1.0; vec2 shell = sphere(ro, rd, top);
#if BODY == 0
  if (shell.x < FAR && shell.y > 0.0) {
    float k = max(shell.x, 0.0) + 0.0005;
    for (int i = 0; i < 180; i++) {
      vec3 p = ro + rd * k; float r = length(p);
      if (r > top + 0.001 && dot(p, rd) > 0.0) break;
      float d = r - radius(p / r);
      if (d < 0.0006 * k + 0.00005) { tHit = k; break; }
      k += clamp(d * 0.5, 0.0015 * k + 0.0003, 0.15);
    }
  }
#else
  { vec2 s = sphere(ro, rd, 1.0); if (s.x < FAR && s.x > 0.0) tHit = s.x; }
#endif

  float b = -dot(ro, rd); vec3 near = b > 0.0 ? ro + rd * b : ro;
  float graze = max(length(near) - 1.0, 0.0), thick = 0.05 + 0.06 * dens;
  float mu = max(dot(rd, l), 0.0);
  float dayside = smoothstep(-0.3, 0.35, dot(normalize(near), l));
  vec3 sunset = mix(vec3(1.0, 0.45, 0.25), vec3(1.0), smoothstep(0.0, 0.35, l.y));
  vec3 air = mix(atmosphere_color, atmosphere_color * sunset + light_color * 0.25 * (1.0 - smoothstep(0.0, 0.35, l.y)), pow(mu, 6.0)) * lc * mix(0.35, 1.0, sunUp);
  vec3 col;
  if (tHit > 0.0) {
    vec3 q = ro + rd * tHit, n = normalize(q), p = toPlanet(n);
    float h = terrain(n), water; vec3 base = surfaceColor(p, h, water), nn = n;
    vec3 a = normalize(cross(n, vec3(0.3, 0.1, 1.0))), c = cross(n, a);
#if BODY == 0
    water = step(h, body_seaLevel + 0.0005) * water;
    float e = max(uTexel, tHit * 0.003);
    nn = normalize(n - ((radius(normalize(n + a * e)) - radius(n)) * a + (radius(normalize(n + c * e)) - radius(n)) * c) / e);
#endif
    float sh = 1.0;
#if BODY == 0
    for (int i = 1; i <= 24; i++) {
      vec3 s = q + n * 0.002 + l * 0.0022 * float(i * i) * 0.5; float r = length(s);
      if (r > top) break;
      sh = min(sh, smoothstep(-0.004, 0.002, r - radius(s / r)));
    }
#endif
    float day = smoothstep(-0.12, 0.12, dot(n, l));
    float cs = cloudAt(toPlanet(normalize(q + l * clouds_altitude / max(l.y, 0.25)))) * clouds_shadow;
    col = base * (lc * max(dot(nn, l), 0.0) * sh * day * (1.0 - cs) + light_ambient + atmosphere_color * 0.12 * dens * day * (0.5 + 0.5 * nn.y));
    vec3 wn = normalize(n + 0.02 * (vec3(noise(p * 90.0), noise(p * 90.0 + 9.0), noise(p * 90.0 + 19.0)) - 0.5));
    col += lc * water * day * pow(max(dot(reflect(rd, wn), l), 0.0), 60.0) * 1.2;
#if BODY == 2
    float g = height(loopDrift(p)); col = mix(body_low, mix(body_mid, body_high, cracks(loopDrift(p * 22.0))), g) * light_intensity;
#endif
    if (body_cities > 0.0) col += body_cityColor * cityLights(p, settled(p, h) * (1.0 - water), 160.0) * (1.0 - day);
    float fog = 1.0 - exp(-tHit * tHit * dens * 0.6);
    col = mix(col, air * 0.85, fog * day * 0.9);
  } else {
    vec3 bg = sky(normalize(uCam * vec3(bgUV, -focal)), focal, true);
    vec3 axis = transpose(gMap) * vec3(0, 1, 0);
    if (rings_opacity > 0.0) {
      float k = -dot(ro, axis) / dot(rd, axis);
      if (k > 0.0) { float d = ringDensity(length(ro + rd * k) * body_size); bg = mix(bg, rings_color * lc * (0.4 + 0.6 * d), d); }
    }
    if (moon_size > 0.0) {
      vec3 n = vec3(0); float mb = FAR;
      for (int i = 0; i < int(moon_count); i++) {
        float az, el, ds, sz; moonOrbit(i, az, el, ds, sz);
        vec3 mp = uSkyTurn * (ds * dirAE(180.0 - az, el)); vec2 m = sphere(-mp, rd, sz * 0.6);
        if (m.x < mb && m.x > 0.0) { mb = m.x; n = (rd * m.x - mp) / (sz * 0.6); }
      }
      if (n != vec3(0)) bg = shadeMoon(n, l);
    }
    float sun = smoothstep(0.9988, 0.9994, mu) * 3.0 + pow(mu, 700.0) + 0.35 * pow(mu, 60.0) * min(dens, 1.0);
    bg += lc * sun * (b > 0.0 ? smoothstep(0.0, 0.004, graze) : 1.0);
    float haze = clamp(dens * 1.25 * exp(-graze / thick), 0.0, 1.0) * dayside;
    col = mix(bg, air, haze * 0.9) + air * haze * 0.15;
  }
  // Clouds: a few stacked shells, so they read as thick from the side
  if (clouds_cover > 0.0) {
    bool below = length(ro) < 1.0 + clouds_altitude; vec4 acc = vec4(0);
    for (int i = 0; i < 4; i++) {
      float R = 1.0 + clouds_altitude + 0.006 * float(below ? i : 3 - i);
      vec2 s = sphere(ro, rd, R); if (s.x >= FAR) continue;
      float k = s.x > 0.0 ? s.x : s.y; if (k <= 0.0 || (tHit > 0.0 && k > tHit)) continue;
      vec3 n = (ro + rd * k) / R; float c = cloudAt(toPlanet(n)) * (below ? 0.4 : 0.55);
      float day = smoothstep(-0.15, 0.2, dot(n, l)), tone = below ? 0.95 : 0.6 + 0.13 * float(3 - i);
      vec3 cc = clouds_color * (lc * day * tone * (0.35 + 0.65 * max(dot(n, l), 0.0)) + light_ambient);
      cc = mix(cc, air * 0.9, (1.0 - exp(-k * k * dens * 0.7)) * day);
      acc.rgb += (1.0 - acc.a) * c * cc; acc.a += (1.0 - acc.a) * c;
    }
    col = col * (1.0 - acc.a) + acc.rgb;
  }
  col = drawSatellites(col, ro * uSkyTurn, rd * uSkyTurn, focal, vec2(0), 1.0, sl, tHit > 0.0 ? tHit : FAR); // v * m turns the other way
  return col;
}
#endif

// -------------------------------------------------------------------- system
#if SCALE == 2
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 2.0, sr = system_starSize;
  vec3 ro = uCam[2] * camera_distance * 2.0, rd = normalize(uCam * vec3(uv, -focal));
  vec3 col = sky(normalize(uCam * vec3(bgUV, -focal)), focal, true) * 0.8; float best = FAR;
  int n = int(system_planets), home = min(2, n - 1);
  float plane = -ro.y / rd.y; vec3 q = ro + rd * plane; float qr = length(q.xz);
  float px = plane / (focal * gMin) / max(abs(rd.y), 0.15), first = sr + 0.35, line = 0.0;

  vec2 s = sphere(ro, rd, sr);
  if (s.x < FAR && s.x > 0.0) {
    vec3 m = (ro + rd * s.x) / sr; best = s.x;
    float g = fbm(loopDrift(m * 5.0), 4.0);
    col = mix(system_starColor, vec3(1), smoothstep(0.3, 0.7, g)) * (0.55 + 0.7 * dot(m, -rd));
  }
  float kc = -dot(ro, rd); float d = length(ro + rd * kc) - sr;
  if (best == FAR) col += system_starColor * (exp(-max(d, 0.0) * 9.0 / (sr + 0.1)) * 0.9 + 0.12 * exp(-max(d, 0.0) * 2.0));

  int beltAt = max(1, n / 2);
  for (int i = 0; i < n; i++) {
    float fi = float(i), gap = system_belt > 0.0 && i >= beltAt ? 1.0 : 0.0;
    float orb = first + (fi + gap) * system_spacing; vec3 h = hash3(vec3(fi, 77, 5));
    if (plane > 0.0) line = max(line, step(abs(qr - orb), px * 0.75));
    float a = TAU * (h.x + turn * animation_spin * float(max(1, n - i)));
    vec3 c = orb * vec3(cos(a), 0, sin(a));
    float r = (i == home ? 0.11 : mix(0.045, i >= beltAt ? 0.17 : 0.09, h.y)) * system_planetSize * min(1.0, system_spacing * 2.4);
    vec2 m = sphere(ro - c, rd, r);
    if (m.x < best && m.x > 0.0) {
      best = m.x; vec3 nn = (ro - c + rd * m.x) / r, l = normalize(-c);
#if BODY != 2
      if (i == home) { float tilt = radians(body_tilt); col = shadePlanet(rotZ(nn, tilt), rotZ(-rd, tilt), rotZ(l, tilt), 1.0, 0.0); continue; }
#endif
      vec3 A = h.z < 0.25 ? body_ocean : h.z < 0.5 ? body_low : h.z < 0.75 ? body_mid : body_high;
      vec3 B = h.y < 0.5 ? body_mid : body_high;
      float band = i >= beltAt ? noise(vec3(fi * 9.0, nn.y * 7.0, 1)) : fbm(nn * 2.5 + fi * 13.0, 4.0);
      col = mix(A, B, smoothstep(0.35, 0.65, band)) * (max(dot(nn, l), 0.0) * 1.2 * system_starColor + 0.05);
    }
    if (h.z > 0.6 && i >= beltAt && plane > 0.0) {   // some giants get rings
      vec3 ax = normalize(vec3(h.x - 0.5, 1.2, h.y - 0.5)); float k = dot(c - ro, ax) / dot(rd, ax);
      float rr = length(ro + rd * k - c) / r;
      if (k > 0.0 && k < best && rr > 1.35 && rr < 2.1) { col = mix(col, body_high * system_starColor, 0.7); best = k; }
    }
  }
  if (plane > 0.0 && plane < best) {
    col += mix(system_starColor, vec3(1), 0.3) * line * system_orbits * 0.6;
    float br = first + float(beltAt) * system_spacing, w = system_spacing * 0.28, x = abs(qr - br) / w;
    if (system_belt > 0.0 && x < 1.0) {
      vec2 cell = floor(rot(TAU * turn * animation_spin) * q.xz * 34.0); vec3 h = hash3(vec3(cell, 9));
      col += body_high * step(h.x, system_belt * 0.5 * (1.0 - x * x)) * (0.25 + 0.5 * h.y);
    }
  }
  return col;
}
#endif

// -------------------------------------------------------------------- nebula
#if SCALE == 3
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 1.6; vec3 ro = uCam[2] * camera_distance, rd = normalize(uCam * vec3(uv, -focal));
  vec3 bg = sky(normalize(uCam * vec3(bgUV, -focal)), focal, false), acc = vec3(0); float tr = 1.0;
  const float RB = 2.6; const int N = 44;
  vec2 s = sphere(ro, rd, RB);
  if (s.x < FAR && s.y > 0.0) {
    float a = max(s.x, 0.0), dt = (s.y - a) / float(N), k = a + dt * hash(vec3(gPix, 3));
    vec3 off = vec3(nebula_x, nebula_y, 0);
    float th = mix(0.66, 0.36, nebula_coverage);
    for (int i = 0; i < N; i++, k += dt) {
      vec3 p = ro + rd * k; float r = length(p), fall = smoothstep(RB, 0.5, r);
      vec3 np = loopDrift((p + off) * nebula_scale * 0.6);
      vec2 m = texture(uVolume, (np - uVolC) / uVolH * 0.5 + 0.5).rg;
      float n = m.x - (1.0 - fall) * 0.22, d = smoothstep(th, th + 0.24, n);
      if (d <= 0.001) continue;
      float lum = exp(-r * 1.15) * 2.4, dk = nebula_dust * smoothstep(0.5, 0.68, m.y) * 3.0;
      float x = clamp(lum * 0.75 + (1.0 - d) * 0.25 - 0.08, 0.0, 1.0);
      vec3 e = ramp3(nebula_outer, nebula_mid, nebula_core, x) * (0.35 + lum) / (1.0 + dk);
      float o = d * nebula_density * dt * 3.2 * (1.0 + dk), al = 1.0 - exp(-o);
      acc += tr * al * e; tr *= 1.0 - al;
      if (tr < 0.02) break;
    }
  }
  return bg * tr + acc * 1.15;
}
#endif

// -------------------------------------------------------------------- galaxy
#if SCALE == 4 || SCALE == 11
float spinOf() { return TAU * turn * animation_spin * (galaxy_twist < 0.0 ? -1.0 : 1.0); } // the arms always trail behind
// One galaxy around the origin. `tr` is how much light its dust lets through
vec3 oneGalaxy(vec3 ro, vec3 rd, float turned, out float tr) {
  float H = galaxy_thickness * 3.0, ry = abs(rd.y) < 1e-4 ? 1e-4 : rd.y;
  float t0 = (-H - ro.y) / ry, t1 = (H - ro.y) / ry; if (t0 > t1) { float z = t0; t0 = t1; t1 = z; }
  vec2 s = sphere(ro, rd, 1.75);
  vec3 acc = vec3(0); tr = 1.0;
  if (s.x < FAR) {
    t0 = max(max(t0, s.x), 0.0); t1 = min(t1, s.y);
    if (t1 > t0) {
      const int N = 28; float dt = (t1 - t0) / float(N), k = t0 + dt * hash(vec3(gPix, 3));
      for (int i = 0; i < N; i++, k += dt) {
        vec3 p = rotY(ro + rd * k, turned); float r = length(p.xz);
        float disc = exp(-r * 2.1) * smoothstep(1.7, 1.0, r) * exp(-abs(p.y) / (galaxy_thickness * (0.6 + 0.5 * exp(-r * 4.0))));
        if (disc < 0.002) continue;
        vec3 m = texture(uDisc, p.xz / 3.5 + 0.5).rgb; float g = m.x, inner = smoothstep(0.12, 0.4, r);
        g = mix(0.55, g, inner);
        float barD = galaxy_bar * exp(-abs(p.z) * 16.0) * smoothstep(0.55, 0.35, abs(p.x)) * 2.2;
        float lane = galaxy_dust * m.y * inner * exp(-abs(p.y) / (galaxy_thickness * 0.35));
        float kn = galaxy_knots * m.z * smoothstep(0.3, 0.8, g) * inner;
        vec3 c = mix(galaxy_arm, galaxy_core, exp(-r * 3.4) + barD * 0.4) * (g + barD) + galaxy_knot * kn * 1.6;
        float w = disc * dt / galaxy_thickness;
        acc += tr * c * w * 1.6; tr *= exp(-lane * w * 5.0);
      }
    }
  }
  float b = length(cross(ro, rd));
  acc += galaxy_core * galaxy_bulge * (1.6 * exp(-b * 12.0 / (0.3 + galaxy_bulge)) + 0.25 * exp(-b * 4.0)) * mix(tr, 1.0, 0.35);
  float pl = -ro.y / ry;
  if (pl > 0.0) {                                       // resolved stars
    vec3 p = rotY(ro + rd * pl, turned); float r = length(p.xz);
    vec3 h = hash3(vec3(floor(p.xz * 70.0), 21));
    if (r < 1.6) acc += mix(galaxy_arm, vec3(1), 0.6) * step(h.x, 0.16 * texture(uDisc, p.xz / 3.5 + 0.5).x * exp(-r)) * (0.15 + 0.45 * h.y);
  }
  return acc;
}
#endif
#if SCALE == 4
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 2.0, tr; vec3 ro = uCam[2] * camera_distance, rd = normalize(uCam * vec3(uv, -focal));
  vec3 col = sky(normalize(uCam * vec3(bgUV, -focal)), focal, true) * 0.8, acc = oneGalaxy(ro, rd, spinOf(), tr);
  return col * mix(tr, 1.0, 0.2) + acc;
}
#endif

// ------------------------------------------------------------------- cluster
#if SCALE == 5
// The cosmic web: matter gathers in strings between empty bubbles, and in knots where strings meet.
// Bubbles are Voronoi cells, bent by noise. x: strings, y: knots, z: loose haze
vec3 cosmicWeb(vec3 rd) {
  vec3 sum = vec3(0), bend = vec3(snoise(rd * 2.3), snoise(rd * 2.3 + 31.0), snoise(rd * 2.3 + 77.0)) * 0.5
    + vec3(snoise(rd * 7.0 + 5.0), snoise(rd * 7.0 + 43.0), snoise(rd * 7.0 + 91.0)) * 0.16;
  for (int l = 0; l < 3; l++) {
    float k = float(l), near = 1.0 - k * 0.27;
    vec3 p = (rd * (2.3 + k * 1.7) + bend * (1.0 + k * 0.5)) / cluster_scale + k * 19.0, c = floor(p), d = vec3(9.0);
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec3 q = c + vec3(x, y, z); float e = length(q + hash3(q) - p);
      if (e < d.x) d = vec3(e, d.xy); else if (e < d.y) d = vec3(d.x, e, d.y); else if (e < d.z) d.z = e;
    }
    float wall = d.y - d.x, knot = d.z - d.x, thin = smoothstep(0.25, 0.75, noise(p * 1.7 + 8.0));
    sum.x += near * (exp(-wall * 26.0) * (0.25 + thin) + 0.35 * exp(-wall * 8.0) * thin);
    sum.y += near * exp(-knot * 13.0) * (0.5 + thin);
    sum.z += near * exp(-wall * 3.2) * thin;
  }
  return sum;
}
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 1.5 * (4.0 / camera_distance);
  float r2 = dot(uv, uv), L = cluster_lens;
  vec2 lens = uv * (1.0 - L * L / (r2 + 0.02 * L + 1e-4));
  vec3 rd = normalize(uCam * vec3(lens, -focal)), flat_ = normalize(uCam * vec3(uv, -focal));
  vec3 col = background(rd, starLayer(flat_, focal, 9.0, 1.0, stars_density * 0.25, 0.0) * stars_brightness);
  float k = cluster_density, z = cluster_size, crowd = 1.0;
  if (cluster_web > 0.0 || cluster_haze > 0.0) {
    vec3 w = cosmicWeb(rd); float fine = fbm(rd * 16.0, 4.0);
    vec3 tint = mix(cluster_cool, cluster_warm, clamp(w.y * 0.9 + noise(rd * 2.0) * 0.4 - 0.1, 0.0, 1.0));
    col += cluster_cool * w.z * (0.35 + fine) * cluster_haze * 0.3;
    col += (tint * w.x * (0.35 + 1.1 * fine) * 0.55 + cluster_warm * w.y * w.y * 0.55) * cluster_web;
    // Galaxies live on the strings: tiny ones as a grain, larger ones as shapes
    float on = clamp(w.x * 0.9 + w.y * 0.6, 0.0, 1.0);
    for (int i = 0; i < 2; i++) {
      vec3 q = cubeUV(rd); vec2 g = q.xy * (i == 0 ? 130.0 : 62.0); vec3 h = hash3(vec3(floor(g), 300.0 + q.z + 10.0 * float(i)));
      col += step(h.z, k * on * 0.5) * smoothstep(0.42, 0.1, length(fract(g) - 0.3 - 0.4 * h.xy)) * mix(tint, vec3(1), 0.45) * (0.35 + 0.9 * h.x * h.x) * cluster_web;
    }
    crowd = mix(1.0, 0.12 + 1.3 * on, min(cluster_web * 1.4, 1.0));
  }
  col += galaxyLayer(rd, 24.0, 0.0, k * 0.8, z, cluster_warm, cluster_cool) * 0.45 * crowd;
  col += galaxyLayer(rd, 11.0, 1.0, k * 0.8, z, cluster_warm, cluster_cool) * 0.75 * crowd;
  col += galaxyLayer(rd, 5.0, 2.0, k * 0.65, z, cluster_warm, cluster_cool) * crowd * mix(1.0, 0.4, cluster_web);
  if (L > 0.0) col *= smoothstep(0.25 * L, 0.75 * L, length(uv) + 1e-4);   // the squashed central image is lost in the glare
  // Members of a rich cluster sit in front, crowding towards the middle
  if (cluster_giant > 0.0) {
    col += galaxyLayer(flat_, 13.0, 3.0, k * min(cluster_giant * 2.0, 1.0) * exp(-length(uv) * 1.6), z * 1.1, cluster_warm, cluster_warm);
    vec2 e = rot(0.5) * uv * vec2(1.0, 1.45); float r = length(e) / max(cluster_giant * z, 0.01);
    col += cluster_warm * (1.1 * exp(-r * 13.0) + 0.45 * exp(-r * 4.5)) + vec3(0.6) * exp(-r * 40.0);
  }
  return col;
}
#endif

// ---------------------------------------------------------------- black hole
#if SCALE == 6 || SCALE == 12
// Stars compared by angle, so bent light smears them into arcs
vec3 lensedStars(vec3 rd, float focal, float n, float layer, float chance) {
  vec3 q = cubeUV(rd), sum = vec3(0); vec2 base = floor(q.xy * n);
  float px = max(1.0, gMin / 300.0) * stars_size / (focal * gMin);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 cell = base + vec2(x, y); vec3 id = vec3(cell, q.z + 10.0 * layer), h = hash3(id);
    if (h.z > chance) continue;
    vec3 h2 = hash3(id + vec3(0, 0, 500));
    float d = length(normalize(cubeDir((cell + 0.1 + 0.8 * h.xy) / n, q.z)) - rd) / px;
    float tw = 1.0 - animation_twinkle * 0.5 * (0.5 + 0.5 * sin(TAU * (t * (1.0 + floor(h2.z * 3.0)) + h2.x)));
    sum += starTint(h2.x) * tw * mix(0.25, 1.1, h2.y * h2.y) * smoothstep(1.0, 0.5, d);
  }
  return sum * stars_brightness;
}
#endif
#if SCALE == 6
// Lengths are in black hole radii. Each ray is stepped along its curved path.
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 2.0; vec3 p = uCam[2] * camera_distance / blackhole_size + vec3(0, 1e-3, 0), v = normalize(uCam * vec3(uv, -focal));
  vec3 L = cross(p, v), acc = vec3(0); float h2 = dot(L, L), far = max(length(p), blackhole_outer) + 2.0, tr = 1.0; bool fell = false;
  for (int i = 0; i < 200; i++) {
    float r = length(p);
    if (r < 1.0) { fell = true; break; }
    if ((r > far && dot(p, v) > 0.0) || tr < 0.01) break;
    float dt = r * 0.08;
    // Do not step over a jet
    if (blackhole_jets > 0.0) { float s = length(p.xz); if (s < 3.0 + 0.2 * r) dt = min(dt, 0.12 + 0.3 * s); }
    v -= 1.5 * h2 * p / (r * r * r * r * r) * dt;
    vec3 np = p + v * dt;
    if (p.y * np.y < 0.0) {
      vec3 q = mix(p, np, p.y / (p.y - np.y)); float R = length(q.xz), x = (R - blackhole_inner) / max(blackhole_outer - blackhole_inner, 0.1);
      if (x > 0.0 && x < 1.0) {
        float a = atan(q.z, q.x) + TAU * turn * animation_spin + blackhole_swirl * 2.0 / sqrt(R);
        float k = max(disc(R, a), 0.0), fall = smoothstep(0.0, 0.05, x) * pow(1.0 - x, 1.3);
        // The side turning towards us looks brighter and hotter
        float beta = blackhole_doppler * sqrt(0.5 / max(R - 1.0, 0.6));
        float g = 1.0 / (1.0 - beta * dot(normalize(vec3(q.z, 0, -q.x)), -normalize(v)));
        vec3 c = ramp3(blackhole_cool, blackhole_mid, blackhole_hot, clamp(pow(1.0 - x, 1.6) * g * (0.55 + 0.5 * k), 0.0, 1.0));
        acc += tr * c * k * fall * g * g * g * blackhole_brightness * 1.5;
        tr *= 1.0 - blackhole_opacity * clamp(fall * (0.5 + k), 0.0, 1.0);
      }
    }
    if (blackhole_jets > 0.0) {
      vec3 mid = 0.5 * (p + np); float y = abs(mid.y), w = 0.3 + 0.1 * y;
      acc += tr * blackhole_jet * blackhole_jets * 0.75 * dt * exp(-dot(mid.xz, mid.xz) / (w * w)) * exp(-y * 0.14) * smoothstep(0.9, 2.2, y) * (0.85 + 0.15 * sin(y * 1.1 - TAU * t * 2.0));
    }
    p = np;
  }
  if (fell) return acc;
  vec3 d = normalize(v), bg = lensedStars(d, focal, 26.0, 0.0, stars_density * 0.6) * 0.7 + lensedStars(d, focal, 12.0, 1.0, stars_density * 0.6);
  if (stars_galaxies > 0.0) bg += galaxyLayer(d, 5.0, 5.0, stars_galaxies * 0.6, 0.6, mix(nebula_mid, nebula_core, 0.3), nebula_mid);
  if (nebula_density > 0.0) { vec4 n = texture(uSkyCube, d); bg = bg * (1.0 - n.a * 0.7) + n.rgb; }
  return acc + tr * background(d, bg);
}
#endif

// ------------------------------------------------------------------- comet
#if SCALE == 7
// Noise that streams along x and closes with the loop: two copies, each hidden while it jumps back
float stream(vec3 p, float far) {
  float a = fract(t), b = fract(t + 0.5);
  return mix(noise(p - vec3(a * far, 0, 0)), noise(p - vec3(b * far - 9.0, 0, 0)), abs(a * 2.0 - 1.0));
}
// In here the head is at the origin and the tails point along +x, away from the sun
float dustAt(vec3 p, float len, out float across) {
  float x = max(p.x, 0.0), wide = 0.05 + 0.3 * comet_spread * x, thin = 0.05 + 0.07 * x;
  across = (p.y - comet_curve * 0.2 * x * x) / wide;
  return exp(-across * across - p.z * p.z / (thin * thin)) * smoothstep(-0.12, 0.12, p.x) * exp(-2.4 * x / len) * (0.13 / wide + 0.3);
}
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 2.0, len = 3.0 * comet_length, across; vec3 ro = uCam[2] * camera_distance, rd = normalize(uCam * vec3(uv, -focal));
  vec3 col = sky(normalize(uCam * vec3(bgUV, -focal)), focal, true) * 0.85, acc = vec3(0), l = normalize(vec3(-1, 0.45, 0.5));
  ro = rotZ(ro, -0.5) + vec3(min(1.35, 0.45 * len), 0, 0); rd = rotZ(rd, -0.5);
  float near = -dot(ro, rd), b = length(ro + rd * near), hit = FAR;
  // The nucleus: a lumpy, tumbling rock
  vec2 s = sphere(ro, rd, comet_size * 1.5);
  if (s.x < FAR && s.y > 0.0) {
    float k = max(s.x, 0.0), turned = TAU * turn * animation_spin;
    for (int i = 0; i < 20 && k < s.y; i++) {
      vec3 p = rotY(ro + rd * k, turned), n = normalize(p);
      float d = length(p * vec3(0.8, 1.15, 1.0)) - comet_size * (0.72 + 0.55 * noise(n * 1.8 + 3.0));
      if (d < comet_size * 0.02) {
        vec3 q = n + 0.5 * (vec3(noise(n * 4.0), noise(n * 4.0 + 20.0), noise(n * 4.0 + 50.0)) - 0.5) * 1.6;
        hit = k; col = comet_rock * (0.05 + 1.5 * max(dot(rotY(normalize(q), -turned), l), 0.0)) * (0.6 + 0.8 * noise(p / comet_size * 5.0)); break;
      }
      k += max(d * 0.7, comet_size * 0.02);
    }
  }
  // Both tails, in a box around them
  vec3 lo = vec3(-0.3, -2.4, -0.7), hi = vec3(len * 1.5, 2.4, 0.7), a = (lo - ro) / rd, z = (hi - ro) / rd, mn = min(a, z), mx = max(a, z);
  float k0 = max(max(mn.x, max(mn.y, mn.z)), 0.0), k1 = min(min(mx.x, min(mx.y, mx.z)), hit);
  if (k1 > k0) {
    const int N = 40; float dt = (k1 - k0) / float(N), k = k0 + dt * hash(vec3(gPix, 3));
    for (int i = 0; i < N; i++, k += dt) {
      vec3 p = ro + rd * k; float x = max(p.x, 0.0), w = 0.035 + 0.3 * comet_size + 0.05 * x;
      float g = exp(-dot(p.yz, p.yz) / (w * w)) * smoothstep(-0.05, 0.15, p.x) * exp(-1.5 * x / len);
      if (g > 0.004) acc += comet_gasColor * comet_gas * g * dt * 4.5 * mix(1.0, 2.2 * smoothstep(0.3, 0.75, stream(vec3(x * 1.3, p.yz / w * 1.6), 2.0)), comet_streaks);
      float d = dustAt(p, len, across);
      if (d > 0.004) acc += comet_dustColor * comet_dust * d * dt * 8.0 * mix(1.0, 1.9 * smoothstep(0.25, 0.75, stream(vec3(x * 0.7, across * 3.2, 5.0), 0.7)), comet_streaks);
    }
  }
  float plane = -ro.z / rd.z;                             // single grains, on the sheet of dust
  if (comet_grains > 0.0 && plane > 0.0 && plane < hit) {
    vec3 p = ro + rd * plane; float d = dustAt(p, len, across); vec3 h = hash3(vec3(floor(p.xy * 46.0), 21));
    float tw = 1.0 - animation_twinkle * (0.5 + 0.5 * sin(TAU * (t * (1.0 + floor(h.z * 3.0)) + h.y)));
    acc += mix(comet_dustColor, vec3(1), 0.5) * step(h.x, comet_grains * comet_dust * min(d * 0.9, 0.4)) * (0.25 + 0.75 * h.y) * tw;
  }
  float c = comet_size + 0.05, halo = comet_coma * (1.5 * exp(-b * b / (c * c * 2.2)) + 0.7 * exp(-b / (c * 2.4)));
  return col + acc + comet_head * halo * (hit < FAR ? mix(1.0, 0.35, smoothstep(0.1, 0.22, comet_size)) : 1.0);
}
#endif

// ------------------------------------------------------------------ pulsar
#if SCALE == 8
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 2.0, turned = TAU * turn * animation_spin, lean = radians(pulsar_tilt), sz = pulsar_size;
  vec3 ro = uCam[2] * camera_distance, rd = normalize(uCam * vec3(uv, -focal));
  vec3 col = sky(normalize(uCam * vec3(bgUV, -focal)), focal, true) * 0.8, acc = vec3(0);
  // The same ray as seen by the magnet, whose poles are at +y and -y
  vec3 mo = rotZ(rotY(ro, turned), lean), md = rotZ(rotY(rd, turned), lean);
  vec2 s = sphere(ro, rd, sz); float hit = s.x < FAR && s.x > 0.0 ? s.x : FAR, near = -dot(ro, rd), b = length(ro + rd * near);
  float flash = pulsar_flash * pulsar_beam * pow(abs(normalize(mo).y), 3.0 / (0.02 + pulsar_width * pulsar_width));
  // Rings of hot wind, moving out from the equator
  float plane = -ro.y / rd.y;
  if (pulsar_wind > 0.0 && plane > 0.0 && plane < hit) {
    vec3 q = ro + rd * plane; float r = length(q.xz), n = fbm(rotY(q, turned) * 2.6, 4.0);
    float ring = 0.18 + pow(0.5 + 0.5 * cos(TAU * (r * 1.7 - t * 2.0 + n * 0.5)), 3.0);
    acc += pulsar_windColor * pulsar_wind * ring * (0.25 + 1.3 * n) * smoothstep(sz * 1.3, sz * 1.3 + 0.35, r) * exp(-r * 0.75) * smoothstep(2.6, 1.6, r) * 1.5;
  }
  // Loops of the magnetic field, on four planes through the poles
  if (pulsar_field > 0.0) for (int i = 0; i < 4; i++) {
    float a = PI * (float(i) + 0.5) / 4.0; vec3 n = vec3(cos(a), 0, sin(a)); float f = dot(md, n), k = -dot(mo, n) / f;
    if (k < 0.0 || k > hit) continue;
    vec3 q = mo + md * k; float r = length(q), px = k / (focal * gMin) / max(abs(f), 0.2), sn = dot(q.xz, q.xz) / (r * r);
    for (int j = 0; j < 3; j++) { float R = (0.55 + 0.55 * float(j) + 0.15 * float(j * j)) * (0.5 + 2.5 * sz); acc += pulsar_fieldColor * pulsar_field * step(abs(r - R * sn), px * (0.6 + sqrt(1.0 - sn))) * step(sz, r) * (1.0 - 0.22 * float(j)); }
  }
  // Two beams from the poles
  vec2 e = sphere(mo, md, 3.4);
  if (pulsar_beam > 0.0 && e.x < FAR) {
    const int N = 64; float k = max(e.x, 0.0), dt = (min(e.y, hit) - k) / float(N); k += dt * hash(vec3(gPix, 3));
    for (int i = 0; i < N; i++, k += dt) {
      vec3 q = mo + md * k; float y = abs(q.y), w = sz * 0.3 + pulsar_width * 0.55 * y, g = exp(-dot(q.xz, q.xz) / (w * w));
      if (g > 0.01) acc += mix(pulsar_beamColor, vec3(1), 0.45 * g * exp(-y)) * pulsar_beam * g * dt * smoothstep(sz * 0.5, sz * 1.2, y) * exp(-y * 0.8) * smoothstep(3.4, 2.0, y) * (0.8 + 0.2 * sin(y * 8.0 - TAU * t * 3.0)) * 0.75 / (w + 0.07);
    }
  }
  if (hit < FAR) {
    vec3 m = (ro + rd * hit) / sz, q = (mo + md * hit) / sz;
    float hot = smoothstep(0.82, 0.95, abs(q.y)), g = fbm(q * 4.0, 4.0);
    col = pulsar_star * (0.35 + 0.5 * g + 0.55 * max(dot(m, -rd), 0.0)) + pulsar_beamColor * hot;
  } else acc += pulsar_star * (0.9 * exp(-(b - sz) * 7.0 / (sz + 0.12)) + 0.1 * exp(-(b - sz) * 1.6));
  return col + acc + mix(pulsar_beamColor, vec3(1), 0.5) * flash * (1.6 * exp(-b * 2.4) + step(abs(uv.y), 0.75 / gMin) * exp(-abs(uv.x) * 2.5));
}
#endif

// ----------------------------------------------------------------- remnant
#if SCALE == 9
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 2.0, turned = TAU * turn * animation_spin, tr = 1.0; vec3 ro = uCam[2] * camera_distance, rd = normalize(uCam * vec3(uv, -focal)), acc = vec3(0);
  vec3 bg = sky(normalize(uCam * vec3(bgUV, -focal)), focal, true);
  const float RB = 2.6; vec2 s = sphere(ro, rd, RB);
  float R0 = remnant_radius * (1.0 + 0.12 * animation_drift * sin(TAU * t)), wide = 0.45 * remnant_thickness;
  if (s.x < FAR && s.y > 0.0) {
    const int N = 56; float a = max(s.x, 0.0), dt = (s.y - a) / float(N), k = a + dt * hash(vec3(gPix, 3));
    for (int i = 0; i < N; i++, k += dt) {
      vec3 p = rotY(ro + rd * k, turned); float r = length(p);
      vec2 m = texture(uShell, p / RB * 0.5 + 0.5).rg;
      float R = R0 * (1.0 + 0.8 * remnant_lumps * (m.y - 0.5)), x = (r - R) / wide;
      float thread = mix(0.4, 3.0 * pow(smoothstep(0.3, 1.0, m.x), 1.6), remnant_filaments);
      float d = exp(-x * x) * thread * remnant_brightness, front = (r - R - wide * 1.1) / 0.07;
      vec3 c = ramp3(remnant_inner, remnant_mid, remnant_outer, clamp(0.5 + 0.55 * x, 0.0, 1.0)) * d * 1.7;
      c += remnant_rimColor * remnant_rim * exp(-front * front) * 0.75 + mix(remnant_inner, remnant_outer, 0.5) * remnant_glow * exp(-r * 1.4) * (0.2 + m.x) * step(r, R) * 0.6;
      acc += tr * c * dt * smoothstep(RB, RB * 0.9, r); tr *= exp(-d * dt * 0.8);
      if (tr < 0.02) break;
    }
  }
  float b = length(cross(ro, rd));
  acc += remnant_star * (vec3(1.3) * exp(-b * b * 2200.0) + remnant_inner * 0.5 * exp(-b * 14.0));
  return bg * tr + acc;
}
#endif

// -------------------------------------------------------------- ring world
#if SCALE == 10
// We stand on the inside of a ring of radius 1. Its axis is z, and up is towards the sun in the middle.
uniform mat3 uSkyTurn;
vec4 stripAt(vec3 p) { return texture(uStrip, vec2(atan(p.y, p.x) / TAU, p.z / ringworld_width + 0.5)); }
float landOf(vec4 m) { float h = m.r + m.g; return h + ringworld_detail * 0.14 * (m.a - 0.25) * smoothstep(0.0, 0.08, h - ringworld_seaLevel); }
float groundAt(vec3 p) { return ringworld_relief * (max(landOf(stripAt(p)), ringworld_seaLevel) - ringworld_seaLevel); }
// Panels near the sun throw nights onto the land. They move along the ring
float dayAt(vec3 p) {
  if (ringworld_nights < 0.5) return 1.0;
  return 0.1 + 0.9 * smoothstep(-0.7, -0.1, cos(ringworld_nights * (atan(p.y, p.x) + PI * 0.5) - TAU * turn * animation_spin));
}
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 0.9; vec3 c = uSkyTurn * normalize(uCam * vec3(uv, -focal)), rd = vec3(-c.z, c.y, c.x), col, foot = vec3(0, -1, 0);
  vec3 ro = foot * (1.0 - groundAt(foot) - 0.02 * camera_distance);
  float edge = ringworld_width * 0.5, k = 0.0005, fog = 0.0, lit = 0.0, hit = -1.0, tall = ringworld_walls * 0.2, side = edge / max(abs(rd.z), 1e-5); bool wall = false;
  for (int i = 0; i < 170; i++) {
    vec3 p = ro + rd * k;
    if (k > side) { p = ro + rd * side; wall = 1.0 - length(p.xy) < tall; if (wall) hit = side; break; } // out over the edge, or into the wall along it
    float up = 1.0 - length(p.xy), d = up - groundAt(p);
    if (d < 0.0008 * k + 0.00005) { hit = k; break; }
    float dt = clamp(d * 0.5, 0.0004 + 0.0008 * k, 0.14), air = exp(-max(up, 0.0) / 0.045) * dt;
    fog += air; lit += air * dayAt(p); k += dt;
  }
  float f = 1.0 - exp(-fog * ringworld_haze * 2.6); lit /= max(fog, 1e-5);
  if (hit > 0.0) {
    vec3 p = ro + rd * hit, up = vec3(-normalize(p.xy), 0), along = vec3(up.y, -up.x, 0), across = vec3(0, 0, 1);
    float e = max(0.0016, 0.0025 * hit), day = dayAt(p); vec4 m = stripAt(p);
    vec3 n = normalize(up - along * (groundAt(p + along * e) - groundAt(p - along * e)) / (2.0 * e) - across * (groundAt(p + across * e) - groundAt(p - across * e)) / (2.0 * e));
    float h = landOf(m), sea = ringworld_seaLevel, water = 1.0 - step(sea, h), x = clamp((h - sea) / max(0.42 * (1.0 - sea) + 0.05, 0.05), 0.0, 1.0);
    vec3 A = mix(mix(ringworld_low, ringworld_mid, smoothstep(0.12, 0.45, x)), ringworld_high, smoothstep(0.5, 0.85, x));
    A = mix(A, ringworld_ocean * mix(1.35, 0.7, clamp((sea - h) * 5.0, 0.0, 1.0)), water);
    // The sun stands straight overhead, so the light is leaned a little to bring out the mountains
    vec3 l = normalize(up + across * 0.55 + along * 0.6);
    float bright = max(dot(n, l), 0.0) * 1.25;
    col = A * ringworld_sunColor * (bright * day + 0.035);
    vec3 wave = normalize(up + 0.35 * (noise(p * 150.0) - 0.5) * along + 0.35 * (noise(p * 150.0 + 40.0) - 0.5) * across);
    col += ringworld_sunColor * water * day * pow(max(dot(reflect(rd, wave), l), 0.0), 70.0) * 0.45;
    if (ringworld_cities > 0.0) {
      vec3 g = floor(vec3(atan(p.y, p.x), p.z, 0) * (hit < 0.12 ? 1600.0 : hit < 0.4 ? 560.0 : 170.0)); // smaller blocks close by
      float busy = smoothstep(0.45, 0.62, noise(p * 9.0 + 5.0)) * (1.0 - water) * (1.0 - x);
      col += ringworld_cityColor * step(1.0 - 0.5 * busy, hash(g)) * (0.5 + 0.7 * hash(g + 300.0)) * ringworld_cities * (1.0 - day);
    }
    float over = mix(0.82, 0.3, ringworld_clouds), cl = ringworld_clouds > 0.0 ? smoothstep(over - 0.08, over + 0.08, m.b) * smoothstep(0.1, 0.5, hit) : 0.0;
    col = mix(col, ringworld_sunColor * (0.95 * day + 0.03), cl * 0.9);
    if (wall) {
      // Plates with seams between them, a bright rail on top, and dirt near the ground
      float y = (1.0 - length(p.xy)) / tall, u = atan(p.y, p.x) * 14.0, px = hit / (focal * gMin);
      float seam = max(step(abs(fract(u) - 0.5) / 14.0, px * 0.7), step(abs(fract(y * 3.0) - 0.5) * tall / 3.0, px * 0.7));
      col = ringworld_wall * ringworld_sunColor * day * (0.3 + 0.35 * y + 0.16 * hash(floor(vec3(u + 0.5, y * 3.0 + 0.5, 2.0)))) * (1.0 - 0.45 * seam * smoothstep(1.6, 0.3, hit)) * (y > 0.93 ? 1.7 : 1.0);
    }
  } else col = sky(normalize(uCam * vec3(bgUV, -focal)), focal, true) * (1.0 - 0.8 * f * lit);
  col = mix(col, ringworld_hazeColor * (0.85 * lit + 0.02), f);
  float near = -dot(ro, rd), b = length(ro + rd * near), size = 0.07 * ringworld_sun;
  if (ringworld_sun > 0.0 && near > 0.0 && (hit < 0.0 || hit > near)) col = mix(col + ringworld_sunColor * (0.8 * exp(-(b - size) * 16.0) + 0.15 * exp(-b * 3.5)), ringworld_sunColor * 1.6, step(b, size));
  return col;
}
#endif

// ------------------------------------------------------------------ merger
#if SCALE == 11
// A tail of stars, thrown off along a widening curve. `q` is relative to its galaxy, with +x pointing away from the other one
float tailAt(vec2 q, float size) {
  float a = mod(atan(q.y, q.x) + 0.7, TAU), end = 0.8 + 3.0 * merger_reach, x = a / end;
  if (x > 1.0) return 0.0;
  float w = size * (0.09 + 0.12 * x), d = (length(q) - size * (0.62 + 0.42 * a)) / w;
  return exp(-d * d) * smoothstep(0.0, 0.25, x) * pow(1.0 - x, 0.8);
}
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 2.0; vec3 ro = uCam[2] * camera_distance, rd = normalize(uCam * vec3(uv, -focal));
  vec3 col = sky(normalize(uCam * vec3(bgUV, -focal)), focal, true) * 0.8;
  float D = merger_distance, sA = 0.72, sB = 0.72 * merger_size, lean = radians(merger_tilt), trA, trB, share = sA / (sA + sB);
  vec3 cA = vec3(-D * (1.0 - share), 0, 0), cB = vec3(D * share, 0, 0), a = (ro - cA) / sA, b = (ro - cB) / sB, da = rd, db = rd;
  a.yz = rot(lean * 0.4) * a.yz; da.yz = rot(lean * 0.4) * da.yz;
  b = rotZ(b, -lean * 0.5); db = rotZ(db, -lean * 0.5); b.yz = rot(-lean) * b.yz; db.yz = rot(-lean) * db.yz;
  // The second one is a mirror image, turned to a different start
  vec3 ga = oneGalaxy(a, da, spinOf(), trA), gb = oneGalaxy(rotY(b * vec3(1, 1, -1), 2.0), rotY(db * vec3(1, 1, -1), 2.0), spinOf(), trB);
  gb = mix(gb, dot(gb, vec3(0.4, 0.4, 0.2)) * merger_second * 1.3, 0.6);
  vec3 gas = vec3(0); float H = 0.16, ry = abs(rd.y) < 1e-3 ? 1e-3 : rd.y, k0 = (-H - ro.y) / ry, k1 = (H - ro.y) / ry;
  if (k0 > k1) { float z = k0; k0 = k1; k1 = z; }
  vec2 s = sphere(ro, rd, 2.6);
  if (s.x < FAR) {
    k0 = max(max(k0, s.x), 0.0); k1 = min(k1, s.y);
    const int N = 26; float dt = (k1 - k0) / float(N), k = k0 + dt * hash(vec3(gPix, 7));
    if (k1 > k0) for (int i = 0; i < N; i++, k += dt) {
      vec3 p = ro + rd * k; float thin = exp(-p.y * p.y / 0.0036), x = clamp((p.x - cA.x) / D, 0.0, 1.0);
      if (thin < 0.02) continue;
      float tail = (tailAt(-(p - cA).xz, sA) + tailAt((p - cB).xz, sB)) * merger_tails;
      float bend = (p.z - 0.16 * sin(x * PI)) / 0.13, bridge = exp(-bend * bend) * smoothstep(0.0, 0.2, x) * smoothstep(1.0, 0.8, x) * merger_bridge * 0.8;
      float d = (tail + bridge) * thin; if (d < 0.01) continue;
      float n = fbm(p * 5.0 + 3.0, 4.0), knot = smoothstep(0.62, 0.78, noise(p * 13.0)) * merger_burst;
      gas += (mix(merger_tail, galaxy_core, bridge * 0.4) * (0.15 + 1.5 * smoothstep(0.3, 0.75, n)) + galaxy_knot * knot * 1.6) * d * dt * 5.5;
    }
  }
  // Single stars in the tails
  float pl = -ro.y / ry; vec3 p = ro + rd * pl, h = hash3(vec3(floor(p.xz * 60.0), 33));
  if (pl > 0.0) gas += mix(merger_tail, vec3(1), 0.6) * step(h.x, 0.22 * merger_burst * (tailAt(-(p - cA).xz, sA) + tailAt((p - cB).xz, sB)) * merger_tails) * (0.2 + 0.7 * h.y);
  bool first = length(ro - cA) < length(ro - cB);
  vec3 both = first ? ga + gb * mix(trA, 1.0, 0.2) : gb + ga * mix(trB, 1.0, 0.2);
  return col * mix(trA * trB, 1.0, 0.2) + both + gas;
}
#endif

// ---------------------------------------------------------------- wormhole
#if SCALE == 12
// What is on the other side: its own gas, stars, a sun and a planet
vec3 farSky(vec3 d, float focal) {
  d = rotY(d, TAU * turn * animation_spin);
  float n = fbm(warp(d * 1.7 + 50.0, 0.7), 5.0), x = smoothstep(0.34, 0.8, n) * wormhole_gas;
  vec3 col = wormhole_deep * 0.35 + ramp3(wormhole_deep, wormhole_mid, wormhole_light, clamp(x, 0.0, 1.0)) * x * 1.1;
  col += (lensedStars(d.zxy, focal * 0.35, 13.0, 7.0, wormhole_stars * 0.6) * 0.8 + lensedStars(d.zxy, focal * 0.3, 7.0, 8.0, wormhole_stars * 0.5)) * (1.0 - 0.5 * min(x, 1.0));
  vec3 S = normalize(vec3(-0.34, 0.24, 1.0)), P = normalize(vec3(0.24, -0.12, 1.0)); float a = acos(clamp(dot(d, S), -1.0, 1.0));
  col += wormhole_sun * mix(wormhole_light, vec3(1), 0.5) * (2.5 * smoothstep(0.075, 0.06, a) + 0.7 * exp(-a * 8.0));
  float r = 0.36 * wormhole_planet, c = dot(d, P); vec3 q = (d - P * c) / max(sin(r), 1e-3);
  if (r > 0.01 && c > 0.0 && dot(q, q) < 1.0) {
    vec3 m = q - P * sqrt(1.0 - dot(q, q)); float band = noise(vec3(3.0, m.y * 7.0 + 1.5 * noise(m * 3.0), 1.0));
    col = wormhole_planetColor * mix(0.45, 1.25, band) * (1.2 * max(dot(m, normalize(S * 0.4 + vec3(-0.75, 0.45, -0.5))), 0.0) + 0.04);
  }
  return col;
}
// Rays follow the shape of an Ellis wormhole: `l` is the way through, zero in the middle, and never ends in a point
vec3 scene(vec2 uv, vec2 bgUV) {
  float focal = 2.0, b = wormhole_size, half_ = wormhole_tunnel * 0.5, l = camera_distance; vec3 er = uCam[2], rd = normalize(uCam * vec3(uv, -focal));
  float p = dot(rd, er), vt = length(rd - er * p), o = max(l - half_, 0.0), r = sqrt(b * b + o * o), h = r * vt, phi = 0.0; vec3 et = vt > 1e-5 ? (rd - er * p) / vt : uCam[1];
  float far = l + 1.0;
  for (int i = 0; i < 220; i++) {
    if (abs(l) > far && p * l > 0.0) break;
    float ds = 0.045 * r; o = sign(l) * max(abs(l) - half_, 0.0); r = sqrt(b * b + o * o);
    p += h * h * o / (r * r * r * r) * ds * 0.5; l += p * ds;
    o = sign(l) * max(abs(l) - half_, 0.0); r = sqrt(b * b + o * o);
    p += h * h * o / (r * r * r * r) * ds * 0.5; phi += h / (r * r) * ds;
  }
  vec3 e1 = er * cos(phi) + et * sin(phi), e2 = et * cos(phi) - er * sin(phi), d = normalize(e1 * p * sign(l) + e2 * h / r), col;
  // The mouth really shows all of the other sky at once, far too small to see. Here it shows a third of it
  if (l < 0.0) { float seen = (phi + atan(h / r, abs(p))) * 0.3; d = er * cos(seen) + et * sin(seen); }
  float off = h / b - 1.0, a = atan(dot(et, uCam[1]), dot(et, uCam[0]));
  float wave = 1.0 + wormhole_shimmer * (noise(vec3(cos(a) * 2.5, sin(a) * 2.5, 0) + vec3(0, 0, 4) + 0.8 * vec3(cos(TAU * t), sin(TAU * t), 0)) - 0.5) * 2.0;
  if (l < 0.0) {
    d = normalize(d + wormhole_shimmer * 0.12 * sin(vec3(d.yzx * 9.0) + TAU * t));
    col = background(d, farSky(d, focal));
  } else {
    col = lensedStars(d, focal, 26.0, 0.0, stars_density * 0.6) * 0.7 + lensedStars(d, focal, 12.0, 1.0, stars_density * 0.6);
    if (stars_galaxies > 0.0) col += galaxyLayer(d, 5.0, 5.0, stars_galaxies * 0.6, 0.6, mix(nebula_mid, nebula_core, 0.3), nebula_mid);
    if (nebula_density > 0.0) { vec4 n = texture(uSkyCube, d); col = col * (1.0 - n.a * 0.7) + n.rgb; }
    col = background(d, col);
  }
  return col + wormhole_rimColor * wormhole_rim * wave * (1.3 * exp(-abs(off) * 22.0) + 0.35 * exp(-abs(off) * 5.0));
}
#endif

void main() {
  gMin = uHalf;
  gPix = floor(gl_FragCoord.xy) - uOrigin;
#if SCALE == 0
  vec2 shift = vec2(0); gShift = vec2(0);
#else
  vec2 shift = vec2(camera_x, camera_y); gShift = shift * 0.15;
#endif
  vec3 sum = vec3(0);
  for (int j = 0; j < uAA; j++) for (int i = 0; i < uAA; i++) {
    vec2 uv = (gPix + (vec2(i, j) + 0.5) / float(uAA) - uCenter) / gMin;
    sum += clamp(scene(uv - shift, uv - gShift), 0.0, 16.0);
  }
  outColor = vec4(sum / float(uAA * uAA), 1.0);
}
