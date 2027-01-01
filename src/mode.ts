/** Demo: an interface made only of light, see light.ts. `?console` in the address brings the metal console back, to compare. */
export const LIGHT = !new URLSearchParams(location.search).has('console');
if (LIGHT) document.body.classList.add('light');
