// Third-party shader work this game adapts (all of it modified). Everything else is original code.
// Checked 2026-12-22 through search results that quote the pages; shadertoy.com blocks automated visits.
// - Auroras: licence line in the shader's own header. Heartfelt: same line quoted by several ports of it.
// - Very fast procedural ocean: the code header says MIT, the page metadata CC BY-NC-SA 4.0. This game meets both.
// - Tileable Water Caustic: no statement by the author found, so Shadertoy's default licence applies.
// Share-alike: src/gfx/env.js and src/gfx/post.js contain CC BY-NC-SA 3.0 code and may only be passed on under that licence.
export const CREDITS = [
  { name: 'Very fast procedural ocean', author: 'afl_ext', url: 'https://www.shadertoy.com/view/MdXyzX', license: 'MIT (code header)', use: 'Ocean detail waves' },
  { name: 'glsl-atmosphere', author: 'wwwtyro', url: 'https://github.com/wwwtyro/glsl-atmosphere', license: 'Unlicense', use: 'Sky scattering' },
  { name: 'Auroras', author: 'nimitz', url: 'https://www.shadertoy.com/view/XtGGRt', license: 'CC BY-NC-SA 3.0', use: 'Northern lights' },
  { name: 'Better Fog', author: 'Inigo Quilez', url: 'https://iquilezles.org/articles/fog/', license: 'Article, formula only', use: 'Height fog' },
  { name: 'Heartfelt', author: 'Martijn Steinrucken (BigWings)', url: 'https://www.shadertoy.com/view/ltffzl', license: 'CC BY-NC-SA 3.0', use: 'Water drops on the lens' },
  { name: 'Tileable Water Caustic', author: 'Dave Hoskins, after joltz0r', url: 'https://www.shadertoy.com/view/MdlXz8', license: 'CC BY-NC-SA 3.0 (Shadertoy default)', use: 'Underwater light' },
  { name: 'three.js', author: 'mrdoob and contributors', url: 'https://threejs.org', license: 'MIT', use: 'Rendering, ACES curve by Stephen Hill' },
];
