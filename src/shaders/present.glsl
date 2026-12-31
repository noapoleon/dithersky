// Nearest-neighbour upscale from the grid to the final image
void main() {
  vec2 o = vec2(gl_FragCoord.x, uOut.y - gl_FragCoord.y);
  ivec2 q = ivec2(floor(o / uPixel)); ivec2 size = textureSize(uScene, 0);
  vec3 c = texelFetch(uScene, ivec2(min(q.x, size.x - 1), size.y - 1 - min(q.y, size.y - 1)), 0).rgb;
  c *= 1.0 - style_scanlines * 0.6 * step(mod(floor((o.y - uTop) / uScan), 4.0), 0.5);
  outColor = vec4(c, 1.0);
}
