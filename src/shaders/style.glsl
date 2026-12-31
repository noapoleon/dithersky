// Colour pass: tone, then palette + dither. Works on the pixel grid.
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  ivec2 q = ivec2(gl_FragCoord.xy);
  // Counted from the frame corner, so dithering matches between the live view and the saved file
  vec2 g = vec2(q) - uOrigin, uv = (g + 0.5 - uFrame * 0.5) / (0.5 * min(uFrame.x, uFrame.y));
  vec3 c = max(post(texelFetch(uScene, q, 0).rgb, uv), 0.0) * style_exposure;
  c *= 1.0 - style_vignette * smoothstep(0.5, 1.5, length(uv));
  c = mix(vec3(lum(c)), c, style_saturation);
  c = pow(max(c, 0.0), vec3(style_contrast));
  float peak = max(c.r, max(c.g, c.b));                  // roll highlights off to white, keeping hue
  if (peak > 1.0) c = mix(c / peak, vec3(1), 0.7 * (1.0 - 1.0 / peak));
  c += (hash(vec3(g, 5)) - 0.5) * style_grain;

  float d = 0.5;
  if (uDither == 1) d = mod(g.x + g.y, 2.0) * 0.5 + 0.25;
  else if (uDither == 2) d = bayer4(g) + 0.03125;
  else if (uDither == 3) d = bayer8(g) + 0.0078125;
  else if (uDither == 4) d = hash(vec3(g, 8));
  d = 0.5 + (d - 0.5) * style_ditherStrength;

  if (uMode == 1) {
    float n = style_levels - 1.0; c = floor(clamp(c, 0.0, 1.0) * n + d) / n;
  } else if (uMode == 2) {                               // by brightness, between neighbouring colours
    float l = lum(c); int i = 0;
    for (int k = 0; k < uPalSize - 1; k++) if (l >= lum(uPal[k])) i = k;
    float a = lum(uPal[i]), b = lum(uPal[i + 1]);
    c = (l - a) / max(b - a, 1e-4) + d >= 1.0 ? uPal[i + 1] : uPal[i];
  } else if (uMode == 3) {                               // by hue: the two closest colours, dithered
    float d1 = 1e9, d2 = 1e9; vec3 a = c, b = c;
    for (int k = 0; k < uPalSize; k++) {
      vec3 e = (uPal[k] - c) * vec3(0.55, 0.77, 0.34); float m = dot(e, e);
      if (m < d1) { d2 = d1; b = a; d1 = m; a = uPal[k]; } else if (m < d2) { d2 = m; b = uPal[k]; }
    }
    vec3 ab = b - a; float f = clamp(dot(c - a, ab) / max(dot(ab, ab), 1e-5), 0.0, 1.0);
    // Only mix when the blend really is closer, so flat areas stay flat
    c = f + d > 1.0 ? b : a;
  }
  outColor = vec4(c, 1.0);
}
