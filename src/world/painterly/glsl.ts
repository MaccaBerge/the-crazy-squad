// The shaders of the Painterly Twilight look, as Phases 5J, 5H and 5F describe it. The light of the hour falls on the ground and
// on all that stands on it. Lamps reach both. Sparks, smoke and signs keep their own colours.
// The very last step finds the nearest of the Squad 64 colours for every pixel, without a dither.

import { EVEN, TRACK } from './tracks';
import { LINE, PAINTED } from './cover';
import { RUNS } from './flow';
import { MAX_HEIGHT, STEP } from '../iso';
import { CELLS } from './lampMap';
import { LOOK, MARK, SHADE } from './ledges';
import { BUILT, LIT } from './slabs';
import { WET } from './land';
import { DEEPEST, DRY } from './shores';

export const ZONES = 24, RINGS = 12;

/** Pure water keeps its even colours when all else goes to the nearest Squad 64 colour. What it leaves over in these steps tells it apart: one other px in 128 has the same by chance, and looks nearly the same either way. */
const LEFT = 'vec3(1.0, 1.0, 3.0)';
export const SCENE_VERT = `
attribute vec2 aPos;
attribute vec4 aTex; // u, v, texture, kind
attribute vec3 aHigh; // height, lowest, highest. Of what stands: height, and where its foot is down and across
attribute vec3 aMove; // steps, phase, width of a step in u, or one px down when it was built (BUILT). Of what stands: below 0 when a lamp reaches it, and one px to the right and one down in its texture
attribute float aAlpha;
uniform vec4 uView; // x, y, width, height in level px
uniform float uTick;
varying vec2 vUv;
varying vec2 vAt;
varying vec3 vHigh;
varying vec3 vIs; // texture, kind, alpha
varying vec2 vPx;
varying vec2 vFoot; // where the foot is across, and whether any lamp reaches it
void main() {
  float step = aMove.x > 0.0 ? mod(uTick + aMove.y, aMove.x) : 0.0;
  vUv = vec2(aTex.x + step * aMove.z, aTex.y);
  vPx = aMove.yz;
  vFoot = vec2(aHigh.z, aMove.x < 0.0 ? 1.0 : 0.0);
  vAt = aPos;
  vHigh = aHigh;
  vIs = vec3(aTex.zw, aAlpha);
  vec2 p = (aPos - uView.xy) / uView.zw;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}`;

export const SCENE_FRAG = `
precision highp float;
uniform sampler2D uSheet0, uSheet1, uSheet2, uSheet3, uShade, uMirror, uLoose, uBasin;
uniform vec4 uView;
uniform vec2 uMirrorPart;
uniform vec2 uLevel; // how much of the level the map of puddles holds before it goes round, in px of the world
uniform vec4 uRain; // how hard it rains, where puddles begin, how full they are, how hard it blows
uniform vec3 uSkyDeep, uSkyPale; // what puddles show of the sky
uniform float uTime;
uniform vec4 uShadeAt; // x, y, width, height of the shadow map, in level px on the plane at height 0
uniform vec2 uSun; // how far a shadow falls, in px of the screen for each px of height
uniform vec3 uGain, uLift, uTint;
uniform vec4 uStand; // what is on the ground: gain, and how far dark colours open up, for the ground too
uniform vec4 uRaise; // what it is raised by, and how brightly windows and flames shine
uniform vec4 uSunlit; // the bright edge, and the side it is on
uniform float uDark; // how dark the night is
uniform float uCover; // how much of the sky clouds cover
uniform vec4 uAir; // shadow, rays, mist, how wet the ground is
uniform float uSlope;
uniform vec4 uZone[${ZONES}]; // x, y, radius, power
uniform vec2 uZoneIs[${ZONES}]; // kind, seed
uniform sampler2D uLamps; // lampMap.ts: which lamps reach each cell of the ground
uniform vec4 uLampsAt; // x, y of the first cell, and how many across and down
uniform float uLampRows;
uniform sampler2D uHigh; // how high each tile is: land.ts
uniform vec2 uGrid; // tiles of the level, across and down
uniform vec4 uRing[${RINGS}]; // x, y, radius, strength
uniform sampler2D uNoise; // noise, and the stones of a river bed: stage.ts
uniform sampler2D uFlow; // which way each tile of river runs, and below that what its water is like: flow.ts
uniform float uRuns; // whether there is any water
uniform vec2 uRiver; // how long the rivers have run, which is longer when they are high, and how far the rain has raised them
uniform sampler2D uSheet; // waves.ts: how clear water slopes
uniform vec4 uWaves; // whether lakes are clear water (1) or pure water (2), px across its sheet or 0, which way it blows, how bright the sun is
uniform vec4 uSnow; // the snow of the whole level: how much, more for each px of height, and where it starts (cover.ts). Then 0 for no snow at all, and 2 when some was painted
uniform float uIce; // 1 when some water was painted as ice, 2 when all of it is frozen that nobody painted: ice.ts
uniform float uDrift; // how high the wind piles snow up, below 0 to the left
uniform sampler2D uCrowns; // red: what trees keep off the ground, green: where snow drifts, blue: where lamps and fires melt it: stage.ts
uniform vec4 uCrownsAt; // x, y, and how much of it one px is
uniform sampler2D uTrod; // what feet pressed down, a px for each world px: tracks.ts
uniform float uWalked;
uniform sampler2D uCoat; // where snow settles on what stands: coat.ts
uniform float uWorn; // whether that goes for this picture
varying vec2 vUv;
varying vec2 vAt;
varying vec3 vHigh;
varying vec3 vIs;
varying vec2 vPx;
varying vec2 vFoot; // where the foot is across, and whether any lamp reaches it

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec4 lampTexel(float i) { return texture2D(uLamps, vec2(mod(i, ${CELLS.row}.0) + 0.5, floor(i / ${CELLS.row}.0) + 0.5) / vec2(${CELLS.row}.0, uLampRows)); }
/** Where the lamps that reach this spot of the ground begin, and how many there are. */
vec2 lampsBy(vec2 at) {
  vec2 c = floor((at - uLampsAt.xy) / vec2(${CELLS.w}.0, ${CELLS.h}.0));
  if (c.x < 0.0 || c.y < 0.0 || c.x >= uLampsAt.z || c.y >= uLampsAt.w) return vec2(0.0);
  return lampTexel(c.y * uLampsAt.z + c.x).xy;
}
/** How high the land is at a spot of the world, in px. Below 0 where there is none. */
float highAt(vec2 w) {
  vec2 t = floor(w / 16.0);
  if (t.x < 0.0 || t.y < 0.0 || t.x >= uGrid.x || t.y >= uGrid.y) return -16.0;
  return floor(texture2D(uHigh, (t + 0.5) / uGrid).r * 255.0 + 0.5) - 16.0;
}
/** Light on ground at height z near an edge that faces away (ledges.ts): shade behind it, and a rim on top. drop: how many steps higher the land before it is at most. */
vec3 atLedge(vec3 lit, vec2 at, float z, float drop) {
  vec2 w = vec2(at.y + z + at.x * 0.5, at.y + z - at.x * 0.5);
  if (drop > 0.5) {
    float fray = noise(at * vec2(0.2, 0.4)) - 0.5, most = drop * 16.0 + ${SHADE.far}.0 + 3.0, shade = 0.0;
    for (int i = 1; i <= ${Math.ceil((MAX_HEIGHT * STEP + SHADE.far + 3) / LOOK)}; i++) {
      float far = float(i) * ${LOOK}.0 + 1.5 * fray;
      if (far > most) break;
      float up = highAt(w + far) - z, past = far - up; // what the ledge hides ends where this is 0
      if (up < 0.5 || mod(up + 0.25, 16.0) > 0.75) continue; // a slope hides nothing
      if (past < ${SHADE.near}.0 + 7.0 * fray) { shade = 0.62; break; }
      if (past < ${SHADE.far}.0 + 6.0 * fray) shade = 0.34;
    }
    lit *= vec3(1.0 - shade, 1.0 - shade, 1.0 - 0.72 * shade);
  }
  float wide = 1.8 + 2.4 * noise(at * vec2(0.23, 0.4)), a = highAt(w - vec2(wide, 0.0)), b = highAt(w - vec2(0.0, wide));
  if ((a >= 0.0 && a < z - 1.5) || (b >= 0.0 && b < z - 1.5)) lit = lit * 1.34 + vec3(8.0, 22.0, 25.0);
  return lit;
}
vec4 sheet() {
  float s = vIs.x;
  if (s < 0.5) return texture2D(uSheet0, vUv);
  if (s < 1.5) return texture2D(uSheet1, vUv);
  if (s < 2.5) return texture2D(uSheet2, vUv);
  if (s < 3.5) return texture2D(uSheet3, vUv);
  return texture2D(uLoose, vUv);
}
/** Daylight opens up the dark colours of art that was painted at dusk. White stays white. */
vec3 opened(vec3 o) { return uStand.a > 0.001 ? 255.0 * (1.0 - pow(max(vec3(0.0), 1.0 - o / 255.0), vec3(1.0 + uStand.a))) : o; }
/** Lamplight on a px that has the light of the hour already. Close to a lamp its colour takes over from the sky's. */
vec3 lamplight(vec3 lit, vec3 o, vec3 colour, float much) {
  vec3 deep = colour * colour, pale = mix(o, vec3(dot(o, vec3(0.3, 0.59, 0.11))), 0.45);
  return lit * mix(vec3(1.0), deep, min(1.0, much)) + much * deep * (pale * 0.9 + 12.0);
}
/** The light of the hour on snow. It gives back all colours, so it is paler than all else, and takes only a little of the sky's tint. */
vec3 onSnow(vec3 gain) { return mix(vec3(1.0), gain / max(gain.r, max(gain.g, gain.b)), 0.25) * vec3(0.955, 0.985, 1.04) * min(1.0, 1.24 * dot(gain, vec3(0.35, 0.45, 0.2))); }
/** The light on a px of something that stands at height vHigh.x with its foot on row vHigh.y. */
vec3 standing(vec3 o, float kind, bool snow) {
  vec2 at = floor(vAt) + 0.5;
  float z = vHigh.x, foot = vHigh.y, up = max(0.0, foot - at.y);
  vec3 raw = o, gain = uStand.rgb;
  vec3 lit = snow ? o * onSnow(gain) : opened(o) * gain + uRaise.rgb * (0.35 + 0.65 * o / 255.0);
  // People and dogs stay easy to see. The game tints their sprites by the same sum: tintOn in moment.ts.
  bool lives = kind > 6.5;
  vec3 tint = min(vec3(1.0), mix(gain, vec3(max(gain.r, max(gain.g, gain.b))), 0.25) * 0.85 + 0.15);
  // The sun or the moon catches the edge that is turned to it.
  if (kind < 6.5 && !snow && vIs.x > 3.5 && uSunlit.r + uSunlit.g + uSunlit.b > 1.0) {
    float edge = 1.0 - max(texture2D(uLoose, vUv - vec2(0.0, vPx.y)).a, texture2D(uLoose, vUv + vec2(vPx.x * uSunlit.a, 0.0)).a);
    lit += uSunlit.rgb * step(0.5, edge) * (0.25 + 0.75 * max(raw.r, max(raw.g, raw.b)) / 255.0);
  }
  float ground = foot + z;
  vec2 lamps = vFoot.y < 0.5 ? vec2(0.0) : lampsBy(vec2(lives ? vFoot.x : at.x, ground));
  for (int i = 0; i < ${CELLS.most}; i++) {
    if (float(i) >= lamps.y) break;
    float k = lamps.x + float(i) * 2.0;
    vec4 a = lampTexel(k);
    if (abs((lives ? vFoot.x : at.x) - a.x) > a.z || abs(ground - a.y) * 2.0 > a.z) continue;
    vec4 b = lampTexel(k + 1.0);
    float near = 1.0 - length(vec3(at.x - a.x, 2.0 * (ground - a.y), 1.2 * max(0.0, abs(z + up - b.w) - 10.0))) / a.z;
    if (lives) { near = 1.0 - length(vec2(vFoot.x - a.x, 2.0 * (ground - a.y))) / a.z; if (near > 0.0) tint += a.w * near * near * (3.0 - 2.0 * near) * b.rgb * 0.95; }
    // A lamp behind it lights only what shows of its far side.
    else if (near > 0.0) lit = lamplight(lit, raw, b.rgb, a.w * near * near * (3.0 - 2.0 * near) * mix(0.3, 1.0, smoothstep(-16.0, 4.0, a.y - ground)));
  }
  if (lives) return raw * tint / max(1.0, max(tint.r, max(tint.g, tint.b)));
  // Lit windows, flames and lamps: the same colours as in glow.ts.
  if (kind > 5.5 && kind < 6.5 && raw.r > 247.0 && raw.g > 140.0 && raw.r - raw.b > 107.0) lit = mix(lit, raw * 1.04, uRaise.a);
  return lit;
}
/** Stars in still water, each with its own slow twinkle. */
float starAt(vec2 at) {
  if (uDark < 0.55) return 0.0;
  vec2 cell = floor(at / vec2(13.0, 7.0)), spot = floor(cell * vec2(13.0, 7.0) + vec2(hash(cell), hash(cell + 7.0)) * vec2(12.0, 6.0));
  if (hash(cell + 3.0) > 0.3 || abs(floor(at.x) - spot.x) + abs(floor(at.y) - spot.y) > 0.5) return 0.0;
  return smoothstep(0.55, 1.0, uDark) * smoothstep(-0.5, 0.6, sin(uTime * (0.5 + hash(cell + 5.0)) + hash(cell) * 40.0));
}
/** 1 where something between the sun and this spot stands higher than it. */
float shadeAt(vec2 at, float z) {
  vec2 q = (at + vec2(0.0, z) + uSun * z - uShadeAt.xy) / uShadeAt.zw;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0;
  return step(z + 1.5, texture2D(uShade, vec2(q.x, 1.0 - q.y)).r * 255.0);
}
/** How low the ground lies (puddles.ts), with a frayed edge. Ground too high for even a damp rim gets no fraying: most of it, and nobody sees it. */
float lowAt(vec2 at, float z) {
  vec2 p = vec2(at.y + z + at.x * 0.5, at.y + z - at.x * 0.5) / uLevel;
  float low = texture2D(uBasin, p).r;
  if (low < uRain.y - 0.126) return low;
  return low + (noise(at * vec2(0.21, 0.42)) - 0.5) * 0.07;
}
/** px of our own lakes and rivers from the shore (shores.ts), with a frayed edge. Below 0 on the bank. */
float deepAt(vec2 at, float z) {
  vec2 p = clamp(vec2(at.y + z + at.x * 0.5, at.y + z - at.x * 0.5), vec2(2.0), uGrid * 16.0 - 2.0) / uLevel;
  float deep = texture2D(uBasin, p).r * ${DEEPEST + DRY}.0 - ${DRY}.0 - 1.6;
  return abs(deep) > 8.0 ? deep : deep + (noise(at * vec2(0.21, 0.42)) - 0.5) * 2.0 * (1.0 - abs(deep) / 8.0);
}
/** Where raindrops land now. x: a ring that widens on water, y: the drop that leaps from the ground. Dry ground shows no rings, so there it stops as soon as the drop is gone. */
vec2 landing(vec2 at, bool water, float layers) {
  vec2 land = vec2(0.0);
  for (int j = 0; j < 2; j++) {
    float n = float(j);
    if (n >= layers) break;
    vec2 cell = vec2(15.0, 8.0) + n * vec2(6.0, 3.0), p = at + 4096.0;
    p.x += floor(hash(vec2(floor(p.y / cell.y), n + 2.0)) * 40.0); // every row starts elsewhere, or the rings would stand in a grid
    vec2 id = floor(p / cell);
    float own = hash(id + n * 17.0), t = uTime * (1.3 + own * 0.5) + own * 9.0, turn = mod(floor(t), 89.0), k = floor(fract(t) * 7.0) / 7.0;
    if (k > 0.4 && !water) continue;
    if (hash(id * 1.7 + vec2(turn, n * 5.0)) > uRain.x * 0.7) continue;
    vec2 spot = floor((id + 0.5) * cell + (vec2(hash(id + turn + 3.0), hash(id - turn + 8.0)) - 0.5) * (cell - vec2(9.0, 5.0))) + 0.5, d = p - spot, a = abs(d);
    land.x = max(land.x, step(abs(length(d * vec2(1.0, 2.0)) - 0.6 - k * 5.0), 0.75) * (1.0 - k));
    if (k < 0.1) land.y = max(land.y, step(a.x, 0.5) * step(abs(d.y + 0.5), 1.0));
    else if (k < 0.4) land.y = max(land.y, step(abs(a.x - floor(k * 7.0 + 0.5)), 0.4) * step(abs(d.y + (k < 0.2 ? 2.0 : k < 0.3 ? 2.0 : 0.0)), 0.4) * 0.75);
  }
  return land;
}
/** As noise(), from a texture: clear water asks for it many times. */
float soft(vec2 p) { vec2 i = floor(p), f = p - i; return texture2D(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0).r; }
float paintedAt(vec2 t, float own) {
  float s = floor(texture2D(uHigh, (clamp(t, vec2(0.0), uGrid - 1.0) + 0.5) / uGrid).a * 255.0 + 0.5);
  return s < 0.5 || s > ${WET - 0.5} ? own : s < 1.5 ? ${PAINTED[0].toFixed(2)} : s < 2.5 ? ${PAINTED[1].toFixed(2)} : s < 3.5 ? ${PAINTED[2].toFixed(2)} : ${PAINTED[3].toFixed(2)};
}
/** How deep snow lies at a spot of the world, as snowAt in cover.ts. Its line runs up and down a little. */
float snowBy(vec2 w, float z) {
  float own = uSnow.x + z * uSnow.y;
  if (uSnow.z > 0.0) own -= ${LINE.less.toFixed(1)} * (1.0 - smoothstep(uSnow.z - ${LINE.below}.0, uSnow.z + ${LINE.above}.0, z + 24.0 * (soft(w * 0.045) - 0.5)));
  if (uSnow.w < 1.5) return own;
  vec2 p = w / 16.0 - 0.5, i = floor(p), f = p - i;
  return mix(mix(paintedAt(i, own), paintedAt(i + vec2(1.0, 0.0), own), f.x), mix(paintedAt(i + vec2(0.0, 1.0), own), paintedAt(i + 1.0, own), f.x), f.y);
}
bool wetAt(vec2 t) { return texture2D(uHigh, (clamp(t, vec2(0.0), uGrid - 1.0) + 0.5) / uGrid).a * 255.0 > ${WET - 0.5}; }
/** What makes the edge of snow ragged, from -0.4 to 0.4: broad patches, and small ones in them. */
float raggedAt(vec2 at) { return 0.36 * soft(at * vec2(0.04, 0.08) + 5.0) + 0.3 * soft(at * vec2(0.13, 0.26) + 60.0) + 0.14 * soft(at * vec2(0.42, 0.84)) - 0.4; }
/** How far the snow is pressed down at a spot of the world, or below 0 how much more was laid there. */
float troddenAt(vec2 w) { return (texture2D(uTrod, (floor(w) + 0.5) / ${TRACK * 4}.0).r * 255.0 - ${EVEN}.0) / ${EVEN}.0; }
/** The colour of snow at a spot of the screen. deep: how much of it lies there. */
vec3 snowColour(vec2 at, float deep) {
  vec2 q = at * vec2(0.045, 0.09);
  float side = soft(q) - soft(q + vec2(0.3, 0.32)); // it lies in soft waves, and the side of one that faces the light is white
  return mix(vec3(188.0, 206.0, 233.0), vec3(250.0, 252.0, 255.0), clamp(0.74 + 1.5 * side * smoothstep(0.1, 0.7, deep), 0.0, 1.0));
}
const vec3 LIP = vec3(150.0, 174.0, 212.0); // the edge of snow that faces the viewer
/** What the things that stand near a spot of the screen do to the snow there. */
vec3 byThings(vec2 at) { vec2 c = (at - uCrownsAt.xy) * uCrownsAt.zw; return texture2D(uCrowns, vec2(c.x, 1.0 - c.y)).rgb; }
/** Ground of colour o with snow on it. z: its height. snow: whether it is covered. */
vec3 snowed(vec3 o, vec2 at, float z, out bool snow) {
  vec2 w = vec2(at.y + z + at.x * 0.5, at.y + z - at.x * 0.5);
  float slants = fract(vIs.y), lit = slants / ${LIT}, bright = dot(o, vec3(0.3, 0.6, 0.1)) / 255.0;
  float up = vHigh.y != vHigh.z && slants < 0.01 ? highAt(w - 1.5) - z : -1.0;
  snow = false;
  if (up < -0.5 && vHigh.y != vHigh.z && slants < 0.01) { // right at a corner
    up = max(highAt(w - vec2(1.5, 0.0)), highAt(w - vec2(0.0, 1.5))) - z;
    if (up < -0.5) return o;
  }
  if (up > -0.5) { // the side of a cliff: a cap that hangs over its edge, and a little on what sticks out of the rock
    float deep = snowBy(w - 3.0, z + up) + 0.5 * raggedAt(vec2(at.x, 9.0));
    if (deep <= 0.0) return o;
    float low = 1.0 + 6.0 * min(1.0, deep) * (0.35 + soft(vec2(at.x * 0.24, 7.0)));
    if (up < low) { snow = true; return up > low - 1.3 ? LIP : snowColour(at, 0.4); }
    if (up < low + 2.0) return o * 0.74;
    if (bright + 0.5 * soft(at * vec2(0.09, 0.2) + 33.0) + 0.3 * min(1.0, deep) > 0.98) return mix(o, vec3(206.0, 220.0, 241.0), 0.8);
    return o;
  }
  vec3 by = byThings(at);
  float base = snowBy(w, z);
  base -= 0.8 * by.r * (1.0 - 0.7 * smoothstep(0.3, 1.1, base)); // last under trees
  float pile = by.g * abs(uDrift) * smoothstep(-0.5, 0.1, base);
  base += 1.1 * pile - 2.2 * by.b;
  float press = uWalked > 0.5 ? troddenAt(w) : 0.0;
  if (press < 0.0) base = max(base, -1.0) - 1.4 * press, press = 0.0;
  if (lit > 0.45) base -= 1.3 * max(0.0, abs(1.0 - lit) - 0.12); // and on steep land
  if (base < -0.6) return o;
  float deep = base + raggedAt(at), over = deep + 0.4 * (bright - 0.25) * (1.0 - smoothstep(0.1, 0.6, deep)); // blades of grass catch it first
  if (over <= 0.0) return base + raggedAt(at - vec2(0.0, 1.0)) > 0.2 ? o * 0.74 : o;
  if (press > 0.05) {
    // Through thin snow a foot reaches the ground. In deeper snow it leaves a hollow: dark on the side of the light, and its near rim shines.
    if (over < 0.75 * press) return o * 0.8;
    snow = true;
    float behind = troddenAt(w - 2.0);
    return behind < 0.6 * press ? vec3(126.0, 150.0, 196.0) : mix(vec3(196.0, 211.0, 236.0), vec3(158.0, 180.0, 217.0), min(1.0, press * 1.4));
  }
  snow = true;
  vec3 white = snowColour(at, over);
  if (pile > 0.02) { // a drift stands up from the snow round it: white on top, and in shade where it ends towards the viewer
    float edge = 0.1 + 0.05 * soft(at * vec2(0.11, 0.3)), front = byThings(at + vec2(sign(uDrift), 3.0)).g * abs(uDrift);
    if (pile > edge) return front < edge ? vec3(142.0, 166.0, 208.0) : byThings(at + vec2(sign(uDrift) * 3.0, 6.0)).g * abs(uDrift) < edge ? vec3(200.0, 215.0, 239.0) : vec3(252.0, 254.0, 255.0);
  }
  if (over < 0.12) return mix(o, white, 0.6);
  return base + raggedAt(at + vec2(0.0, 1.0 + min(1.0, over))) <= 0.04 ? LIP : white;
}
/** Snow on what was built out of wood or steps, of colour o: a deck, stairs or a rail (BUILT in slabs.ts). They keep their lines, so one sees what it is. */
vec3 builtSnow(vec3 o, vec2 at, float z, float is, out bool snow) {
  vec2 w = vec2(at.y + z + at.x * 0.5, at.y + z - at.x * 0.5);
  float deep = snowBy(w, z) - 2.2 * byThings(at).b, bright = dot(o, vec3(0.3, 0.6, 0.1)) / 255.0;
  snow = false;
  if (deep < -0.6) return o;
  if (is < ${BUILT.stairs - 0.5}) { // a rail carries a line of it, where nothing is above
    vec2 px = vec2(0.0, vPx.y);
    float here = deep + 0.5 * raggedAt(vec2(at.x * 3.0, 9.0));
    if (here <= 0.0 || (texture2D(uSheet2, vUv - px).a > 0.5 && (here < 0.75 || texture2D(uSheet2, vUv - 2.0 * px).a > 0.5))) return o;
    snow = true;
    return texture2D(uSheet2, vUv - px).a > 0.5 ? LIP : vec3(250.0, 252.0, 255.0);
  }
  if (is < ${BUILT.deck - 0.5}) { // it lies on the treads, which are the light parts
    if (bright < 0.3 || deep + raggedAt(at) + 0.3 * (bright - 0.4) <= 0.0) return o;
    snow = true;
    return bright > 0.5 ? LIP : snowColour(at, 0.4);
  }
  // A deck ends in bare wood above the water, with the edge of the snow behind it.
  vec2 t = floor(w / 16.0), far = 16.0 * (t + 1.0) - w;
  float edge = min(wetAt(t + vec2(1.0, 0.0)) ? far.x : 9.0, wetAt(t + vec2(0.0, 1.0)) ? far.y : 9.0);
  if (edge < 1.6) return o;
  float press = uWalked > 0.5 ? max(0.0, troddenAt(w)) : 0.0, over = deep + raggedAt(at) + 0.5 * (bright - 0.3) - 0.9 * press;
  if (over <= 0.0) return o;
  snow = true;
  if (edge < 2.8) return LIP;
  // The gaps between the planks show as soft lines, less the deeper it lies.
  return bright < 0.24 ? mix(vec3(164.0, 185.0, 219.0), vec3(206.0, 220.0, 241.0), smoothstep(0.3, 1.2, over)) : snowColour(at, over);
}
/** Snow on something that stands, of colour o. Each has its own share, so a wood turns white tree by tree. */
vec3 coated(vec3 o, out bool snow) {
  snow = false;
  float early = texture2D(uCoat, vUv).r, z = vHigh.x, y = vHigh.y + z;
  if (early <= 0.0) return o;
  float deep = snowBy(vec2(y + vFoot.x * 0.5, y - vFoot.x * 0.5), z) + 0.25 * (hash(floor(vec2(vFoot.x, y))) - 0.5), on = early + 0.72 * min(deep, 0.85) - 1.0;
  on += 0.3 * abs(uDrift) * clamp((vFoot.x - vAt.x) * sign(uDrift) / 14.0, -1.0, 1.0); // the wind blows it onto one side
  if (deep <= 0.0 || on <= 0.0) return o;
  snow = true;
  return on < 0.07 ? vec3(160.0, 184.0, 219.0) : mix(vec3(208.0, 222.0, 242.0), vec3(250.0, 252.0, 255.0), smoothstep(0.08, 0.32, on));
}
/** How a tile of water is frozen, and 1 more: x 0 to 1, y how much it counts, as land has nothing to say. */
vec2 iceOn(vec2 t) {
  float s = floor(texture2D(uHigh, (clamp(t, vec2(0.0), uGrid - 1.0) + 0.5) / uGrid).a * 255.0 + 0.5) - ${WET}.0;
  return s < -0.5 ? vec2(0.0) : vec2(s < 0.5 ? step(1.5, uIce) : s < 1.5 ? 0.0 : s < 2.5 ? 0.5 : 1.0, 1.0);
}
/** The ice at a spot of the world: 0 open water, 0.5 thin and 1 firm. */
float iceBy(vec2 w) {
  vec2 p = w / 16.0 - 0.5, i = floor(p), f = p - i;
  vec2 a = mix(mix(iceOn(i), iceOn(i + vec2(1.0, 0.0)), f.x), mix(iceOn(i + vec2(0.0, 1.0)), iceOn(i + 1.0), f.x), f.y);
  return a.y > 0.0 ? a.x / a.y : 0.0;
}
/** What frozen water looks like. much: iceBy with a ragged edge. over: snow that blew onto it. */
vec3 iced(vec2 at, vec2 w, float z, float much, float depth, out bool over) {
  over = false;
  float rag = raggedAt(at), broad = soft(at * vec2(0.03, 0.07) + 40.0), firm = smoothstep(0.62, 0.78, much + 0.3 * rag);
  if (much < 0.3) return vec3(226.0, 240.0, 250.0); // the edge of it
  if (firm > 0.5 && uSnow.w > 0.5 && depth > 0.0) {
    float lies = min(0.5, snowBy(w, z)) * 0.4 + rag - 0.2 - 0.012 * min(12.0, depth);
    if (lies > 0.0) { over = true; return lies < 0.05 ? vec3(196.0, 214.0, 236.0) : snowColour(at, 0.4); }
  }
  // Thin ice shows the dark water below. Firm ice is pale, with paler bands where it froze over again.
  vec3 low = mix(vec3(46.0, 104.0, 146.0), vec3(76.0, 140.0, 176.0), step(0.5, broad)), high = broad > 0.62 ? vec3(178.0, 224.0, 245.0) : broad > 0.4 ? vec3(142.0, 201.0, 233.0) : vec3(112.0, 176.0, 218.0);
  vec3 o = mix(low, high, firm);
  vec2 stone = texture2D(uNoise, (w * mix(0.8, 0.34, step(0.5, firm)) + 3.0) / 256.0).gb;
  if (stone.x < mix(0.16, 0.09, firm) && soft(w * 0.06 + 11.0) > mix(0.3, 0.44, firm)) o = mix(o, vec3(236.0, 247.0, 253.0), mix(0.62, 0.75, firm));
  else if (hash(floor(w / 2.0) + 5.0) > 0.988) o = mix(o, vec3(236.0, 247.0, 253.0), 0.7); // air that froze in it
  return depth < 1.6 ? mix(o, vec3(232.0, 243.0, 251.0), 0.75) : o;
}
/** Small lights that drift in the water, one in so many places. */
vec3 lightsAt(vec2 at, float depth, float share) {
  vec2 q = at + 4096.0 + vec2(uTime * 1.3 * uWaves.z, 2.0 * sin(uTime * 0.21)), cell = floor(q / vec2(46.0, 27.0));
  float own = hash(cell + 21.0);
  if (own >= share) return vec3(0.0);
  vec2 d = q - (cell + 0.5) * vec2(46.0, 27.0) - (vec2(hash(cell + 2.0), hash(cell + 9.0)) - 0.5) * vec2(30.0, 16.0);
  float glow = (0.25 + 0.75 * uDark) * smoothstep(6.0, 16.0, depth) * smoothstep(0.1, 0.9, sin(uTime * (0.25 + own * 0.5) + own * 60.0)), r = length(d * vec2(1.0, 1.7));
  return vec3(46.0, 190.0, 186.0) * glow * (step(r, 1.1) + 0.32 * smoothstep(7.0, 1.5, r));
}
/** How clear water slopes at a spot of the world, along both its sides. x, y: all of it, z: how much of that is ripples. */
vec3 slopeAt(vec2 w, float depth, bool swell) {
  vec2 s = vec2(0.0);
  if (swell) {
  float t = uTime, wind = 0.2 + 0.6 * uRain.w;
  // A slow swell, and small waves that run before the wind. What bends them is noise, so that they never lie in rows.
  float bend = 7.0 * soft(w * 0.024 + t * 0.03), fine = 7.0 * soft(w * 0.05 - t * 0.07);
  vec2 way = vec2(0.42 * uWaves.z + 0.75, 0.75 - 0.42 * uWaves.z), side = vec2(-way.y, way.x);
  s = 0.05 * way * cos(dot(w, way) * 0.11 - t * 0.8 + bend) + 0.04 * normalize(way + side) * cos(dot(w, way + side) * 0.13 - t * 0.7 + bend * 1.3);
  s += wind * (0.075 * way * cos(dot(w, way) * 0.34 - t * 1.9 + fine + bend) + 0.055 * normalize(way - 0.7 * side) * cos(dot(w, way - 0.7 * side) * 0.47 - t * 2.3 + fine * 1.4));
  s *= 0.35 + 0.65 * smoothstep(0.0, 14.0, depth);
  }
  if (uWaves.y < 1.0) return vec3(s, 0.0);
  vec2 own = texture2D(uSheet, w / uWaves.y).ba;
  own *= 0.14 / (0.14 + length(own)); // however hard it is hit, a ring stays a faint line
  return vec3(s + own, length(own));
}
/** The bed of clear water at a spot of the screen: sand in soft waves, with stones in it where it isn't too deep to see them. In the colours of dusk, as all the art. */
vec3 bedAt(vec2 at, float depth) {
  float rough = soft(at * vec2(0.03, 0.06)), wave = sin(at.y * 0.75 + at.x * 0.12 + 7.0 * soft(at * vec2(0.035, 0.07) + 9.0));
  vec3 sand = mix(vec3(34.0, 92.0, 116.0), vec3(112.0, 164.0, 160.0), clamp(smoothstep(-0.3, 0.9, wave) * 0.45 + 1.1 * rough - 0.25, 0.0, 1.0));
  float plain = smoothstep(12.0, 38.0, depth);
  sand = mix(sand, vec3(58.0, 112.0, 132.0), 0.65 * plain);
  if (plain >= 1.0) return sand;
  vec3 open = sand;
  for (int j = 0; j < 2; j++) {
    float n = float(j);
    vec2 cell = vec2(9.0, 5.0) + n * vec2(8.0, 4.0), p = at + 4096.0 + n * 31.0;
    p.x += floor(hash(vec2(floor(p.y / cell.y), n + 4.0)) * 23.0);
    vec2 id = floor(p / cell);
    float own = hash(id + n * 13.0);
    if (own > 0.12 + 0.55 * smoothstep(0.45, 0.75, rough)) continue;
    float r = cell.y * (0.28 + 0.2 * hash(id + 5.0));
    vec2 d = (p - (id + 0.5) * cell - (vec2(hash(id + 1.0), hash(id + 2.0)) - 0.5) * (cell - 2.0 * vec2(r * 1.6, r))) / vec2(1.6, 1.0);
    if (length(d) < r) sand = mix(vec3(24.0, 40.0, 82.0), vec3(132.0, 150.0, 178.0), clamp(0.5 - d.y / r * 0.5 + 0.35 * (hash(id + 8.0) - 0.5), 0.0, 1.0));
    else if (length(d - vec2(0.3, 0.9)) < r) sand *= 0.55;
  }
  return mix(sand, open, plain);
}
/** A stone of the bed. x: how bright, 0 between them. y: which one. w: px of the world. */
vec2 stoneAt(vec2 w) { return texture2D(uNoise, w / 256.0).gb; }
/** The two halves of uFlow at a spot in tiles. How fast it runs has no in-between, or what is drawn on it would tear as time goes. The rest changes little by little where a river meets a lake. */
vec4 flowAt(vec2 tile) { return texture2D(uFlow, vec2(tile.x, clamp(tile.y, 0.5, uGrid.y - 0.5)) / uGrid * vec2(1.0, 0.5)); }
vec4 waterAt(vec2 tile) {
  tile = clamp(tile, vec2(0.5), uGrid - 0.5);
  return vec4(texture2D(uFlow, (floor(tile) + vec2(0.5, 0.5 + uGrid.y)) / uGrid * vec2(1.0, 0.5)).r, texture2D(uFlow, (tile + vec2(0.0, uGrid.y)) / uGrid * vec2(1.0, 0.5)).gba);
}
/** Water that runs one of sixteen ways, pace as fast as a lively river. x: white lines and sparks that ride on it. y: broad, soft bands of light and dark. z: white water, where it is steep or high. */
vec3 runs(vec2 at, vec2 w, float way, float bend, float pace, float high) {
  vec2 d = vec2(cos(way * 0.3926991), sin(way * 0.3926991)), s = vec2(d.x - d.y, (d.x + d.y) * 0.5);
  float along = dot(w, d), across = (at.x * s.y - at.y * s.x) / max(abs(s.x), abs(s.y)) + bend; // rows of px that lie along the river, bent a little
  float row = floor(across / 3.0), own = hash(vec2(row, way + 3.0)), went = uRiver.x * pace;
  float ride = along + own * 300.0 - went * (15.0 + 13.0 * own), cell = floor(ride / 30.0), f = ride / 30.0 - cell, h = hash(vec2(cell, row + way * 57.0)), size = 0.25 + 2.3 * h;
  float line = h < min(0.3, 0.08 + 0.24 * pace) + 0.16 * high ? step(f, min(1.0, size)) * f / size : h > 0.86 ? step(abs(f - 0.5), 0.035) : 0.0;
  float band = soft(vec2((along - went * 13.0) * 0.03, across * 0.14)), torn = high > 0.0 ? high * smoothstep(0.62, 0.86, 0.5 * band + 0.6 * soft(vec2((along - went * 21.0) * 0.11, across * 0.3 + 30.0))) : 0.0;
  return vec3(line * step(abs(floor(mod(across, 3.0)) - floor(own * 7.0 - 3.0 * floor(own * 7.0 / 3.0))), 0.5), band, torn);
}
/** Water that falls, drop px below the edge it went over. x: how white, y: how much light the folds of it catch. Whatever is on it grows longer as it gathers speed. */
vec2 falling(float along, float drop, float side) {
  float when = 11.0 * uRiver.x - 1.7 * sqrt(drop + 2.0), thread = soft(vec2(along * 0.85, 40.0 + side + when * 0.32)), bead = soft(vec2(along * 0.6, 80.0 + side + when * 0.8));
  float right = soft(vec2((along + 2.0) * 0.21, 3.0 + side + uTime * 0.25)), left = soft(vec2((along - 2.0) * 0.21, 3.0 + side + uTime * 0.25)), fold = 0.5 * (left + right);
  return vec2(0.42 * fold + 0.42 * thread + 0.3 * bead, 0.55 + 0.6 * fold + 1.1 * (right - left));
}
/** Foam on the water where a fall lands, at a spot of the world: most at its foot, then it breaks up as the current takes it. */
float foamAt(vec2 w) {
  w += 5.0 * soft(w.yx * 0.17); // always away from the cliff
  vec2 tile = floor(w / 16.0), far = w - tile * 16.0, own = floor(flowAt(tile + 0.5).a * 255.0 + 0.5) * vec2(1.0, 0.0625);
  own = vec2(mod(own.x, 16.0), floor(own.y));
  if (own.x < 0.5) own.x = mod(floor(flowAt(tile + vec2(0.5, -0.5)).a * 255.0 + 0.5), 16.0), far.y += 16.0;
  if (own.y < 0.5) own.y = floor(floor(flowAt(tile + vec2(-0.5, 0.5)).a * 255.0 + 0.5) / 16.0), far.x += 16.0;
  vec2 near = max(vec2(0.0), 1.0 - far.yx / min(vec2(24.0), 9.0 + 6.0 * own)) * step(0.5, own);
  float most = max(near.x, near.y);
  if (most <= 0.0) return 0.0;
  vec2 q = near.x > near.y ? vec2(w.x, far.y) : vec2(w.y, far.x);
  float curl = 0.6 * soft(vec2(q.x * 0.19, q.y * 0.24 - uRiver.x * 2.0)) + 0.4 * soft(vec2(q.x * 0.47 + 50.0, q.y * 0.5 - uRiver.x * 3.6));
  return 0.55 * smoothstep(0.78, 0.92, curl + most * (0.8 + 0.25 * uRiver.y)) + 0.45 * smoothstep(1.0, 1.2, curl + most * (0.8 + 0.25 * uRiver.y));
}
void main() {
  vec4 c = sheet();
  float kind = vIs.y;
  bool open = false, cascade = kind > 2.5 && kind < 3.5 && uWaves.x > 1.5; // pure water that falls
  if (cascade ? vHigh.x < vHigh.y - 1.3 || vHigh.x >= vHigh.z : c.a < 0.004) {
    // Between the ground and the side of a cliff the pictures leave single px open. Snow on the edge would show them as black dots.
    vec2 at = floor(vAt) + 0.5;
    if (cascade || uSnow.w < 0.5 || kind < 0.5 || kind > 1.5 || fract(kind) > 0.01 || vHigh.y == vHigh.z || abs(vHigh.x - vHigh.z) > 1.0 || highAt(vec2(at.y + vHigh.z + at.x * 0.5, at.y + vHigh.z - at.x * 0.5) - 1.5) < vHigh.z - 0.5) discard;
    open = true, c = vec4(0.0, 0.0, 0.0, 1.0);
  }
  bool river = false, bank = false, laid = vIs.x > 1.5 && vIs.x < 2.5 && kind > 0.5 && kind < 2.5 && vPx.x > 0.5; // laid: ground out of a tileset, on the corners that its phase tells
  if (laid) {
    vec2 at = floor(vAt) + 0.5;
    float z = clamp(vHigh.x, vHigh.y, vHigh.z), mask = floor(vPx.x + 0.5) - 1.0;
    if (kind > 1.5) { // beside our own water
      if (deepAt(at, z) > 0.0) discard;
      kind -= 1.0, bank = true;
    }
    if (mask < 14.5) {
      // How far over the tile it is. The middle of a px at its edge may lie on the next one, so the phase also tells which of every two tiles this is.
      vec2 odd = vec2(mod(floor((vPx.x - mask - 1.0) * 8.0 + 0.5), 2.0), step(1.5, (vPx.x - mask - 1.0) * 8.0));
      vec2 f = clamp(mod(vec2(at.y + z + at.x * 0.5, at.y + z - at.x * 0.5) / 16.0 - odd + 0.5, 2.0) - 0.5, 0.0, 1.0);
      vec4 on = mod(floor(mask / vec4(1.0, 2.0, 4.0, 8.0)), 2.0);
      if (mix(mix(on.x, on.y, f.x), mix(on.w, on.z, f.x), f.y) + 0.42 * (soft(at * vec2(0.25, 0.5)) - 0.5) + 0.2 * (soft(at + 0.5) - 0.5) <= 0.5) discard;
    }
  }
  bool lake = kind > 1.5 && kind < 2.5 && vIs.x < 1.5; // our own water: this is its bed, or its bank
  if (lake) kind -= 1.0;
  if (kind > 1.5 && kind < 2.5) { // its alpha says what a px is: art/packWater.mjs
    float is = floor(c.a * 255.0 + 0.5);
    river = is > 251.0;
    // Flecks come and go in slow patches. Every tile has the same ones, so all at once they would be a grid.
    if (river && is < 254.0 && noise(floor(vAt) * vec2(0.055, 0.11) + vec2(uTime * 0.05, uTime * 0.09)) < 0.56) c.rgb = is > 252.5 ? vec3(13.0, 16.0, 52.0) / 255.0 : vec3(19.0, 99.0, 141.0) / 255.0;
    c.a = 1.0;
  }
  if (kind > 4.5) {
    bool snow = false;
    vec3 o = c.rgb * 255.0;
    if (uWorn > 0.5 && !(kind > 5.5 && o.r > 247.0 && o.g > 140.0 && o.r - o.b > 107.0)) o = coated(o, snow);
    else if (uSnow.w > 0.5 && vIs.x > 1.5 && vIs.x < 2.5) o = builtSnow(o, floor(vAt) + 0.5, vHigh.x, ${BUILT.rail}.0, snow); // the rail in front
    c.rgb = clamp(standing(o, kind, snow) / 255.0, 0.0, 1.0);
  }
  else if (kind > 0.5) {
    vec2 at = floor(vAt) + 0.5;
    float z = cascade ? vHigh.x : clamp(vHigh.x, vHigh.y, vHigh.z);
    float white = 0.0, fold = 1.0;
    if (cascade) {
      float is = mod(vPx.x, 16.0), east = mod(is, 2.0), along = east > 0.5 ? at.y + z - at.x * 0.5 + 0.5 : at.y + z + at.x * 0.5, drop = floor(vPx.x / 16.0) * 16.0 + vHigh.z - z, up = z - vHigh.y, in16 = mod(along, 16.0);
      // Ragged sides, where the cliff shows.
      float side = min(mod(floor(is / 2.0), 2.0) > 0.5 ? in16 : 16.0, mod(floor(is / 4.0), 2.0) > 0.5 ? 16.0 - in16 : 16.0), fray = 0.6 + 3.6 * soft(vec2(z * 0.3, along > 0.0 ? floor(along / 16.0 + 0.5) * 7.0 : 0.0)) + 1.2 * soft(vec2(drop * 0.3 - uTime * 9.0, 5.0));
      if (side < fray) discard;
      vec2 now = falling(along, drop, east * 30.0);
      white = smoothstep(0.52, 0.86, now.x + min(0.05, drop * 0.002) + 0.12 * uRiver.y), fold = now.y;
      if (side < fray + 1.2) white = max(white, 0.45);
      // It rolls over the edge like glass, and breaks up in foam at its foot.
      if (drop < 4.0) white = mix(drop < 1.5 ? 0.62 : 0.12, white, smoothstep(1.0, 4.0, drop));
      if (is > 7.5) white = max(white, smoothstep(0.0, 0.35, 0.35 + 5.0 * soft(vec2(along * 0.33, uTime * 3.1 + east * 9.0)) / 8.0 + 0.45 * soft(vec2(along * 0.8, uTime * 5.0)) - up / 6.0));
      c = vec4(vec3(60.0, 150.0, 180.0) / 255.0, 1.0);
    }
    vec3 o = c.rgb * 255.0;
    // Puddles lie on level ground only: never on a cliff, stairs or a bridge.
    bool level = kind < 1.5 && vHigh.y == vHigh.z, clear = lake && uWaves.x > 0.5, pure = lake && uWaves.x > 1.5;
    vec3 slope = vec3(0.0);
    vec2 tilt = vec2(0.0); // how far the water moves what one sees in it, in px
    vec4 like = pure && uRuns > 0.5 ? waterAt(vec2(at.y + z + at.x * 0.5, at.y + z - at.x * 0.5) / 16.0) : vec4(0.5); // waters.ts: how fast it runs, how open it lies, how deep and how cold it is
    float ruffled = pure ? smoothstep(0.3, 0.85, uRain.w) * (0.1 + 0.9 * max(like.g, like.r)) : 0.0, under = -1.0, sway = 0.0, depth = 0.0, swell = 0.0;
    vec4 seen = vec4(0.0);
    if (lake) {
      depth = deepAt(at, z), under = depth * 0.02;
      if (clear) {
        if (depth > 0.0) slope = slopeAt(vec2(at.y + z + at.x * 0.5, at.y + z - at.x * 0.5), depth, !pure), tilt = clamp(vec2(slope.x - slope.y, slope.x + slope.y) * vec2(16.0, 12.0), -9.0, 9.0);
      } else if (depth > 0.0) swell = noise(at * vec2(0.045, 0.17) + vec2(uTime * 0.11, uTime * 0.2)) + 0.6 * noise(at * vec2(0.09, 0.31) - vec2(uTime * 0.16, uTime * 0.13)); // 0 to 1.6, slow
    } else if (bank) under = deepAt(at, z) * 0.02;
    else if (level && (vIs.x < 1.5 || laid) && uRain.z > 0.0) under = lowAt(at, z) - uRain.y;
    bool covered = false, frozen = false;
    if (uIce > 0.5 && ((lake && depth > 0.0) || river)) {
      vec2 w = vec2(at.y + z + at.x * 0.5, at.y + z - at.x * 0.5);
      float much = iceBy(w);
      if (much + 0.28 * raggedAt(at) > 0.25) {
        o = iced(at, w, z, much, lake ? depth : 9.0, covered), frozen = true;
        if (!covered) { // it shines a little
          vec2 m = (at - uView.xy) / uView.zw;
          vec4 r = texture2D(uMirror, vec2(m.x * uMirrorPart.x, 1.0 - m.y * uMirrorPart.y));
          if (r.a > 0.0 && abs(r.a * 255.0 - 1.0 - z) < 1.5) o = mix(o, r.rgb * 255.0 * vec3(0.8, 0.95, 1.05), 0.26);
        }
        covered = true, river = false, level = false, under = -1.0, depth = 0.0;
      }
    }
    if (!frozen && uSnow.w > 0.5 && kind < 1.5 && !cascade && (under <= 0.0 || !(lake || bank))) {
      if (vPx.x < -0.5) o = builtSnow(o, at, z, vPx.x, covered); else o = snowed(o, at, z, covered);
      if (covered) under = -1.0; else if (open) discard;
    }
    vec2 rain = vec2(0.0);
    if (uRain.x > 0.0 && (level || river)) rain = landing(at, under > 0.0 || kind > 1.5, clear && depth > 0.0 ? 1.0 : 2.0);
    if (under > 0.0) {
      sway = floor(sin(at.y * 1.1 + uTime * 2.1) * (0.35 + 1.5 * uRain.w) + sin(at.y * 0.43 - uTime * 1.3) * uRain.w + rain.x * 1.5 + (lake ? (swell - 0.8) * (4.0 + 5.0 * uRain.w) : 0.0) + 0.5);
      if (clear) sway = floor(tilt.x + (pure ? (0.3 + 0.7 * like.g) * sin(at.y * 0.55 + uTime * 1.1) + 1.6 * ruffled * sin(at.y * 0.9 - uTime * 2.4) : 0.0) + 0.5);
      vec2 m = (at + vec2(sway, clear ? floor(tilt.y * 0.6 + 0.5) : 0.0) - uView.xy) / uView.zw;
      seen = texture2D(uMirror, vec2(m.x * uMirrorPart.x, 1.0 - m.y * uMirrorPart.y));
      if (abs(seen.a * 255.0 - 1.0 - z) > 1.5) seen = vec4(0.0);
      if (pure && depth > 0.0) { // softened inside and at its edges: alpha is then how much of a reflection there is
        vec2 e = uMirrorPart.xy / uView.zw, p = vec2(m.x * uMirrorPart.x, 1.0 - m.y * uMirrorPart.y);
        float own = seen.a > 0.0 ? 1.0 : 0.0, n = own * 5.0;
        vec3 sum = seen.rgb * n;
        for (int i = 0; i < 8; i++) {
          if (i == 4 && n == 0.0) break; // open water, nothing near to mirror
          float turn = float(i) * 1.5708 + (i < 4 ? 1.185 : 0.4);
          vec4 more = texture2D(uMirror, p + vec2(cos(turn), sin(turn)) * e * (i < 4 ? 1.9 : 1.1));
          if (more.a > 0.0 && abs(more.a * 255.0 - 1.0 - z) < 1.5) sum += more.rgb * (i < 4 ? 0.5 : 1.0), n += i < 4 ? 0.5 : 1.0;
        }
        bool bright = own > 0.0 && seen.r > 0.968 && seen.g > 0.549 && seen.r - seen.b > 0.42; // windows, flames and fireflies stay sharp
        if (!bright && n > 0.0) seen = vec4(sum / n, n / 11.0);
      }
    }
    float rings = 0.0;
    if (under > 0.0 && !clear) for (int i = 0; i < ${RINGS}; i++) {
      vec4 g = uRing[i];
      if (g.w <= 0.0) break;
      if (abs(length((at - g.xy) * vec2(1.0, 2.0)) - g.z) < 1.0) rings = max(rings, g.w);
    }
    if (river) {
      float row = floor(at.y), wave = sin(row * 0.9 + uTime * 2.3) + sin(row * 0.37 - uTime * 1.6);
      vec2 m = (at + vec2(floor(wave * 1.2 + 0.5), 0.0) - uView.xy) / uView.zw;
      vec4 r = texture2D(uMirror, vec2(m.x * uMirrorPart.x, 1.0 - m.y * uMirrorPart.y));
      if (r.a > 0.0 && abs(r.a * 255.0 - 1.0 - z) < 1.5 && mod(row + floor(uTime * 3.0), 5.0) > 0.5) o = mix(o, opened(r.rgb * 255.0) / 255.0 * uStand.rgb * vec3(130.0, 165.0, 200.0), 0.5);
      for (int i = 0; i < ${RINGS}; i++) {
        vec4 g = uRing[i];
        if (g.w <= 0.0) break;
        vec2 d = (at - g.xy) * vec2(1.0, 2.0);
        if (abs(length(d) - g.z) < 1.1 && mod(floor(atan(d.y, d.x) * 5.0), 4.0) > 0.5) o = mix(o, vec3(111.0, 232.0, 243.0), g.w);
      }
      o = mix(o, vec3(111.0, 232.0, 243.0), rain.x * 0.6);
    }
    float shade = shadeAt(at, z), ray = 0.0, mist = 0.0, leaves = 0.0, moon = 0.0, deep = 0.0;
    for (int i = 0; i < ${ZONES}; i++) {
      vec4 a = uZone[i];
      if (a.w <= 0.0) break; // stage.ts puts those there are first
      float is = uZoneIs[i].x, seed = uZoneIs[i].y;
      vec2 d = at - a.xy;
      if (abs(d.x) > a.z * 3.0 || abs(d.y) > a.z * 2.2) continue;
      if (is < 0.5) { // a light shaft: a wide beam and a thin one beside it, along the light
        float s = a.z / 50.0, u = d.x - d.y * uSlope - 3.0 * sin(0.6 * uTime + seed);
        float broad = max(0.0, 1.0 - abs(u) / (19.0 * s)), thin = max(0.0, 1.0 - abs(u + 29.0 * s) / (8.0 * s));
        ray += a.w * max(0.0, 1.0 - abs(d.y) / (2.0 * a.z)) * (broad * broad + 0.5 * thin * thin);
      } else if (is < 1.5) { // moonlight, or a patch of sun: a pool on the ground
        float far = length(d * vec2(1.0, 2.0)) / a.z;
        moon += a.w * smoothstep(1.0, 0.25, far) * (0.8 + 0.2 * noise(at * vec2(0.09, 0.18) + seed));
      } else if (is < 2.5) { // the shade of leaves overhead, swaying
        float far = length(d * vec2(1.0, 2.0)) / a.z;
        vec2 q = (at + vec2(2.0 * sin(uTime * 0.7 + at.y * 0.03), sin(uTime * 0.5))) * vec2(0.075, 0.15) + seed;
        leaves = max(leaves, a.w * smoothstep(1.0, 0.7, far) * smoothstep(0.42, 0.56, 0.62 * noise(q) + 0.38 * noise(q * 2.3)));
      } else if (is < 3.5) { // mist close to the ground
        float u = d.x / a.z;
        if (abs(u) < 1.0) {
          float middle = -d.x * 0.38 + 4.0 * sin(d.x * 0.08 + uTime * 0.5 + seed) + 2.0 * cos(uTime * 0.7 + u * 5.0), v = d.y - middle;
          mist += a.w * (1.0 - u * u) * (1.0 - u * u) * (0.7 + 0.3 * sin(9.0 * u + uTime * 0.45 + seed)) * exp(-v * v / 55.0);
        }
      } else { // air so deep that the ground pales
        deep = max(deep, a.w * smoothstep(1.0, 0.1, length(d * vec2(1.0, 1.6)) / a.z));
      }
    }
    bool warm = o.r > o.b + 12.0;
    vec3 gain = uGain;
    if (warm) gain.rg = mix(vec2(0.91 + 0.09 * uGain.r, 0.8 + 0.2 * uGain.g), uGain.rg, smoothstep(0.5, 1.0, uDark) * 0.7); // wood and leaves stay warm until it is really dark
    vec3 lift = uLift;
    if (covered) gain = onSnow(gain), lift *= 0.3;
    float light = ray * uAir.y;
    float dim = 1.0 - min(0.92, max(shade * uAir.x, leaves * 0.62));
    vec3 lit = (covered ? o : opened(o)) * gain + lift + light * uTint * 0.74 + moon * uAir.y * (uTint * 0.42 + o * 0.35);
    lit = vec3(lit.rg * dim, lit.b * (0.22 + 0.78 * dim)) * (1.0 - 0.16 * uAir.w * (kind < 1.5 ? 1.0 : 0.0));
    float ledge = floor(fract(kind) / ${MARK.toFixed(2)} + 0.5);
    if (ledge > 0.5) lit = vHigh.y == vHigh.z ? mix(lit, atLedge(lit, at, z, ledge - 1.0), covered ? 0.5 : 1.0) : ledge > 4.5 ? lit * fract(kind) / ${LIT} : lit * mix(1.0, ledge < 1.5 ? 1.12 : ledge < 2.5 ? 0.88 : ledge < 3.5 ? 0.74 : 0.66, min(1.0, (vHigh.z - vHigh.y) / 16.0)); // a slope is as bright as it is turned to the sky on the left: SLOPING in slabs.ts
    vec4 glint = vec4(0.0); // lamps, as water shows them: a long smear below their foot
    vec2 lamps = lampsBy(vec2(at.x, at.y + z));
    for (int i = 0; i < ${CELLS.most}; i++) {
      if (float(i) >= lamps.y) break;
      float k = lamps.x + float(i) * 2.0;
      vec4 a = lampTexel(k), b = lampTexel(k + 1.0);
      float near = 1.0 - length(vec3(at.x - a.x, 2.0 * (at.y + z - a.y), 1.5 * (z - b.w))) / a.z;
      if (near > 0.0) lit = lamplight(lit, o, b.rgb, a.w * near * near * (3.0 - 2.0 * near));
      if (under > 0.0 || river) {
        vec2 d = vec2(at.x + sway - a.x, at.y - (a.y - z + b.w - z));
        glint += a.w * vec4(b.rgb, 1.0) * exp(-d.x * d.x / 16.0 - d.y * d.y / 500.0);
      }
    }
    if ((lake || bank || uRain.z > 0.0) && under > -0.09 && under <= 0.0) lit *= 1.0 - 0.24 * step(-0.045, under) - 0.12; // the damp rim, in two steps
    vec3 day = vec3(1.0), foam = vec3(0.0);
    if (cascade || (pure && depth > 0.0)) {
      day = (opened(vec3(110.0)) * gain + uLift) / 110.0;
      day = mix(day, vec3(dot(day, vec3(0.25, 0.4, 0.35))), 0.7) * mix(1.0, dim, 0.25) + 0.1 * uDark; // the light of the hour, but hardly its tint: that would muddy the blue
      foam = uSkyPale * 0.6 + day * vec3(84.0, 100.0, 104.0);
      foam = mix(foam, vec3(0.94, 1.02, 1.08) * dot(foam, vec3(0.3, 0.5, 0.2)), 0.45); // a low sun would make cream of it
    }
    if (cascade) {
      vec3 shone = 1.0 + max(vec3(0.0), lit - (opened(o) * gain + uLift)) / 170.0;
      vec3 pool = mix(vec3(14.0, 66.0, 108.0), vec3(48.0, 142.0, 176.0), clamp(fold - 0.35, 0.0, 1.0)) * day;
      pool = mix(pool, uSkyDeep, 0.22);
      lit = mix(pool, foam, 0.92 * white) * shone;
    } else if (pure && depth > 0.0) {
      // Pure water: a deep, clean blue that lightens to the shore, long soft reflections, a pale sheen of sky and a few thin lines of light.
      // A deep one darkens close to its banks and a shallow one shows its bed. High up it is a clear blue, down in the woods a dark tarn.
      float down = depth * (0.7 + 1.3 * like.b), pace = like.r * 1.5;
      vec3 pool = mix(mix(vec3(24.0, 104.0, 158.0), vec3(58.0, 154.0, 178.0), like.a), mix(vec3(6.0, 48.0, 104.0), vec3(18.0, 88.0, 150.0), like.a), pow(smoothstep(0.0, 42.0, down), 0.7)) * day;
      // The bed below it: round stones, lit by the sun that the surface gathers. The water swallows red first and blue last.
      vec2 world = vec2(at.y + z + at.x * 0.5, at.y + z - at.x * 0.5);
      vec4 flow = uRuns > 0.5 ? flowAt(world / 16.0) : vec4(0.0);
      float run = min(1.0, flow.b * ${(1 / RUNS).toFixed(4)}), tight = max(0.0, flow.b - ${RUNS}) * ${(1 / (1 - RUNS)).toFixed(1)}; // how much of a river it is, and how much a narrow place squeezes it
      float high = clamp(uRiver.y * (1.15 - 0.4 * like.g) + 1.6 * (pace - 0.95) + 0.7 * tight, 0.0, 1.2); // a small stream swells more than a broad river, and a steep or narrow one is always white
      vec3 through = mix(0.5, 0.78, run) * exp(-down * (1.0 + 1.8 * uRiver.y * run) / mix(vec3(7.0, 14.0, 18.0) * (0.7 + 0.6 * like.a), vec3(14.0, 44.0, 56.0), run));
      if (through.b > 0.03) {
        vec2 stone = stoneAt(world + tilt * 0.4);
        vec3 bed = mix(vec3(10.0, 62.0, 96.0), mix(vec3(62.0, 164.0, 182.0), vec3(108.0, 158.0, 178.0), step(0.85, stone.y)), stone.x) * (0.82 + 0.36 * stone.y);
        float net = (1.0 - smoothstep(0.0, 0.3, stoneAt(world * 0.7 + vec2(uTime * 2.1, uTime * 1.2)).x)) * (1.0 - smoothstep(0.0, 0.3, stoneAt(world * 0.83 + vec2(90.0 - uTime * 1.7, uTime * 1.9)).x));
        pool = mix(pool, bed * mix(vec3(0.45, 0.82, 1.06), vec3(1.0), like.a) * day * (1.0 + (0.35 + 0.65 * uWaves.w * (1.0 - shade)) * net), through);
      }
      vec3 shone = 1.0 + max(vec3(0.0), lit - (opened(o) * gain + uLift)) / 170.0; // lamps and moonlight here
      pool *= shone;
      // The sky in it, as the puddles show it: the colour of the hour overhead, and clouds that drift by. The more of them, the paler the light and the less of the hour's own colour.
      vec2 up = at + vec2(uTime * 2.0 * uWaves.z + 1.3 * at.y, 0.0); // slanted, or the grid of the noise shows
      float cloud = 0.0;
      if (run < 1.0) { // running water breaks the clouds up, and the stars and long lines below
        up.y += 14.0 * soft(up * 0.018);
        cloud = smoothstep(0.5 - 0.2 * uCover, 0.85, 0.68 * soft(up * vec2(0.007, 0.03)) + 0.32 * soft(up * vec2(0.021, 0.08) + 9.0));
      }
      float glow = smoothstep(20.0, 130.0, uSkyPale.r - uSkyPale.b); // a low sun: rose overhead and gold in the clouds
      vec3 rose = vec3(-14.0, -6.0, 40.0) * glow;
      vec3 grey = vec3(0.45, 0.95, 1.3) * dot(uSkyPale, vec3(0.3, 0.45, 0.25)), over = mix(uSkyDeep + rose, 0.62 * grey, 0.35 * uCover * (1.0 - glow)), pale = mix(uSkyPale + rose, grey, 0.6 * uCover * (1.0 - glow));
      pool = mix(pool, over * mix(1.0, dim, 0.25) * shone, (0.4 + 0.35 * uCover + 0.22 * glow) * (1.0 - 0.4 * run));
      pool += pale * (1.0 - min(vec3(1.0), pool / 255.0)) * cloud * (0.5 + 0.2 * glow - 0.2 * uCover) * (1.0 - run);
      pool *= mix(vec3(0.72, 0.88, 1.0), vec3(1.0, 1.13, 1.16), like.a) * (0.78 + uCover * (0.2 * uDark - 0.06)) * mix(vec3(1.0), vec3(0.7, 1.05, 1.13), uCover * (1.0 - glow)); // a mirror gives back less than it gets: brighter than the land, it would turn what it mirrors into shadows
      if (seen.a > 0.0) {
        vec3 s = seen.rgb * 255.0;
        bool shining = s.r > 247.0 && s.g > 140.0 && s.r - s.b > 107.0;
        if (shining) pool = mix(pool, mix(s * uStand.rgb, s, uRaise.a), 0.85);
        else pool = mix(pool, pool * vec3(0.12, 0.18, 0.24) + (opened(s) / 255.0 * min(uStand.rgb, vec3(1.2)) * vec3(232.0, 222.0, 232.0) + uRaise.rgb * 0.3) * shone, 0.9 * seen.a * (1.0 - 0.25 * uRain.x) * (1.0 - 0.35 * run));
      }
      else if (run < 1.0) pool = mix(pool, vec3(226.0, 240.0, 255.0), 0.7 * (1.0 - run) * (1.0 - uCover) * (1.0 - 0.7 * cloud) * smoothstep(4.0, 14.0, depth) * starAt(at));
      if (glint.a > 0.0) pool = mix(pool, glint.rgb / glint.a * 250.0, min(0.7, glint.a));
      if (run > 0.02) { // the current: which of sixteen ways it runs, or two where it bends
        float turn = atan(flow.g * 2.0 - 1.004, flow.r * 2.0 - 1.004) / 0.3926991 + 16.0, way = floor(turn), to = smoothstep(0.3, 0.7, turn - way), bend = 9.0 * soft(world * 0.04);
        vec3 now = vec3(0.0);
        if (to < 1.0) now += runs(at, world, mod(way, 16.0), bend, pace, high) * (1.0 - to);
        if (to > 0.0) now += runs(at, world, mod(way + 1.0, 16.0), bend, pace, high) * to;
        pool *= 1.0 + (0.35 + 0.35 * min(1.0, pace) + 0.3 * uRiver.y) * (now.y - 0.5) * run;
        pool = mix(pool, foam, run * min(0.75, 0.26 * smoothstep(10.0, 1.0, depth) + (0.8 * now.x + 0.6 * now.z) * smoothstep(0.5, 4.0, depth)));
      }
      if (ruffled > 0.0) { // a strong wind drives dark patches of small waves over the water
        float gust = ruffled * smoothstep(0.38, 0.68, soft(vec2(at.x - uWaves.z * uTime * 30.0, at.y * 2.0) * 0.013));
        float bow = at.y + 5.0 * soft(at * vec2(0.03, 0.02) + 70.0), wave = floor(bow / 5.0), one = hash(vec2(wave, 83.0));
        pool *= 1.0 - 0.22 * gust;
        if (gust > 0.0 && floor(mod(bow, 5.0)) == floor(one * 5.0)) pool = mix(pool, foam, 0.42 * gust * smoothstep(0.52, 0.8, soft(vec2((at.x - uWaves.z * uTime * (10.0 + 8.0 * one)) * 0.075 + one * 90.0, wave * 7.0 + 0.5))) * smoothstep(2.0, 6.0, depth));
      }
      // Long, thin lines of light, one in some of the rows. They bend a little, drift slowly, and come and go.
      float bent = at.y + 4.0 * soft(vec2(at.x * 0.04, floor(at.y / 40.0))), row = floor(bent / 13.0), own = hash(vec2(row, 47.0));
      if (run < 1.0 && floor(mod(bent, 13.0)) == floor(own * 13.0)) pool = mix(pool, uSkyPale * 0.7 + vec3(50.0, 78.0, 86.0), 0.4 * (0.25 + 0.75 * like.g) * (0.4 + min(0.6, 3.0 * uRain.w)) * smoothstep(0.6, 0.85, soft(vec2((at.x + uTime * (1.5 + 2.0 * own) * uWaves.z) * 0.032 + own * 90.0, row * 7.0 + uTime * 0.03))) * smoothstep(3.0, 9.0, depth) * (1.0 - run));
      pool += (vec3(20.0, 150.0, 150.0) * uDark * 0.12 + uSkyPale * 0.13) * smoothstep(0.04, 0.13, slope.z) + lightsAt(at - tilt * 0.3, depth, 0.14);
      if (depth < 3.0 && deepAt(at - vec2(0.0, 1.0), z) < 0.0) pool = lit * 0.45; // the far bank throws a line of shade
      else if (depth < 1.0) pool = mix(pool, uSkyPale, 0.42);
      if (flow.a > 0.0) pool = mix(pool, foam, 0.9 * foamAt(world));
      if (rain.x > 0.0) pool = mix(pool, uSkyPale * 0.5 + vec3(60.0, 110.0, 125.0), rain.x * 0.35);
      lit = pool;
    } else if (clear && depth > 0.0) {
      vec2 bed = floor(at + tilt * min(1.0, depth / 9.0)) + 0.5;
      float edge = smoothstep(5.0, 1.0, depth), sunny = uWaves.w * (1.0 - shade), still = 1.0 - 0.6 * uRain.x;
      vec3 sand = mix(bedAt(bed, depth), o, edge * 0.55), low = opened(sand) * gain + uLift;
      // Light that the waves gather on the bed: a slow net, and what the ripples throw.
      if (depth < 30.0) {
        float net = 1.0 - abs(soft(bed * vec2(0.075, 0.15) + vec2(uTime * 0.12, 0.0) + tilt * 0.05) - soft(bed * vec2(0.085, 0.17) - vec2(uTime * 0.1, 4.0))) * 5.5;
        low *= 1.0 + (0.3 + 0.6 * sunny) * still * smoothstep(30.0, 20.0, depth) * smoothstep(0.45, 0.95, net);
      }
      low *= dim;
      // Lamps shine down to the bed.
      low += max(vec3(0.0), lit - (opened(o) * gain + uLift)) * 0.6;
      vec3 through = exp(-depth / vec3(13.0, 28.0, 40.0));
      vec3 body = opened(mix(vec3(8.0, 82.0, 128.0), vec3(4.0, 14.0, 66.0), smoothstep(6.0, 42.0, depth))) * gain * vec3(0.7, 1.0, 1.05) + uLift * 0.4;
      vec3 pool = low * vec3(0.8, 0.98, 1.04) * through + body * (1.0 - through);
      vec2 up = at + tilt * vec2(3.0, 2.0);
      float cloud = soft((up + vec2(uTime * 2.0 * uWaves.z, 0.0)) * vec2(0.014, 0.036)) * 0.7 + 0.3 * soft((up + vec2(uTime * 2.4 * uWaves.z, 40.0)) * vec2(0.05, 0.13));
      vec3 sky = mix(uSkyDeep, uSkyPale, 0.6 * smoothstep(0.42, 0.8, cloud));
      pool = mix(pool, sky, (0.12 + 0.2 * smoothstep(4.0, 40.0, depth)) * (1.0 + 0.5 * uRain.x));
      if (seen.a > 0.0) {
        vec3 s = seen.rgb * 255.0;
        bool shining = s.r > 247.0 && s.g > 140.0 && s.r - s.b > 107.0; // windows, flames and fireflies
        pool = mix(pool, shining ? mix(s * uStand.rgb, s, uRaise.a) : opened(s) / 255.0 * uStand.rgb * vec3(150.0, 185.0, 215.0), (shining ? 0.85 : 0.62) * (1.0 - 0.3 * uRain.x));
      }
      if (glint.a > 0.0) pool = mix(pool, glint.rgb / glint.a * 250.0, min(0.85, glint.a * 1.2));
      if (seen.a <= 0.0 && uRain.x < 0.05) pool = mix(pool, vec3(226.0, 240.0, 255.0), 0.85 * smoothstep(2.0, 10.0, depth) * starAt(at + floor(tilt * 0.4)));
      // The side of a wave that is turned to the sky is pale, the other shows the deep.
      float side = slope.x * 0.35 + slope.y; 
      pool *= 1.0 + 1.3 * clamp(side, -0.12, 0.2);
      // Where a gust passes, it draws a few thin strokes on the water, one line in six at most.
      float row = floor(at.y / 6.0), line = hash(vec2(row, 31.0));
      if (floor(mod(at.y, 6.0)) == floor(line * 6.0) && soft(vec2((at.x - uWaves.z * uTime * (6.0 + 5.0 * line)) * 0.07 + line * 90.0, row * 7.0 + 0.5)) > 0.66) {
        float gust = uRain.w * smoothstep(0.45, 0.75, soft(vec2(at.x - uWaves.z * uTime * 16.0, at.y * 2.0) * 0.012));
        pool = mix(pool, uSkyPale, 0.5 * min(1.0, gust * 1.6) * smoothstep(4.0, 12.0, depth));
      }
      // At night the water glows where it is moved, and small lights drift in it at any hour.
      float moved = smoothstep(0.045, 0.1, slope.z);
      pool += (vec3(20.0, 150.0, 150.0) * uDark * 0.26 + uSkyPale * 0.16) * moved;
      pool += lightsAt(at - tilt * 0.3, depth, 0.4);
      // A thin wave runs up the shore and back.
      if (depth < 5.0 && abs(depth - 2.6 - 1.5 * sin(uTime * 0.6 + 6.0 * soft(at * vec2(0.02, 0.04)))) < 0.5) pool = mix(pool, uSkyPale, 0.3);
      if (depth < 3.0 && deepAt(at - vec2(0.0, 1.0), z) < 0.0) pool = lit * 0.45; // the far bank throws a line of shade
      else if (depth < 1.0) pool = mix(pool, uSkyPale, 0.42);
      if (rain.x > 0.0) pool = mix(pool, uSkyPale * 0.5 + vec3(40.0, 120.0, 130.0), rain.x * 0.4);
      lit = pool;
    } else if (under > 0.0) {
      float far = smoothstep(0.0, 0.1, under);
      vec3 sky = mix(uSkyDeep, uSkyPale, 0.42 * smoothstep(0.5, 0.6, noise((at + vec2(uTime * 2.0 + sway * 2.0, 0.0)) * vec2(0.022, 0.05))));
      vec3 pool = mix(lit * 0.55, sky, 0.6 + 0.32 * far);
      if (lake) { // the bed shows close to the shore, and red goes first
        vec3 body = opened(mix(vec3(14.0, 108.0, 150.0), vec3(10.0, 42.0, 112.0), smoothstep(2.0, 24.0, depth))) * uGain * vec3(0.5, 1.0, 1.06) + uLift * 0.4, through = exp(-depth / vec3(4.0, 8.0, 12.0));
        body *= 1.0 - 0.3 * smoothstep(20.0, 44.0, depth);
        pool = lit * vec3(0.55, 0.8, 0.95) * through + mix(body, sky, 0.3) * (1.0 - through);
        pool *= 0.86 + 0.34 * smoothstep(0.78, 0.98, swell);
      }
      if (seen.a > 0.0) pool = mix(pool, opened(seen.rgb * 255.0) / 255.0 * uStand.rgb * vec3(110.0, 145.0, 185.0), 0.8);
      if (glint.a > 0.0) pool = mix(pool, glint.rgb / glint.a * 250.0, min(0.9, glint.a * 1.3));
      // In dry weather a few thin lines of light grow and fade slowly, each on its own clock. In rain the rings are enough.
      float calm = 1.0 - smoothstep(0.0, 0.2, uRain.x);
      if (calm > 0.0 && !lake) {
        float row = floor(at.y / 3.0), wide = at.x + 4096.0 + floor(hash(vec2(row, 5.0)) * 48.0), spot = floor(wide / 48.0), own = hash(vec2(spot, row));
        float t = uTime * 0.13 + own * 9.0, turn = mod(floor(t), 89.0), bright = calm * sin(fract(t) * 3.14159) * step(hash(vec2(spot + turn, row + 11.0)), 0.16);
        if (mod(floor(at.y), 3.0) < 0.5 && abs(mod(wide, 48.0) - 24.0) < 11.0 * bright * (0.5 + own * 0.5)) pool = mix(pool, uSkyPale, 0.45 * bright * far);
      }
      pool = mix(pool, uSkyPale * 0.6 + vec3(80.0, 96.0, 102.0), max(rain.x * (lake ? 0.5 : 0.8), rings));
      if (seen.a <= 0.0 && uRain.x < 0.05) pool = mix(pool, vec3(226.0, 240.0, 255.0), 0.85 * far * starAt(at));
      if (lake) {
        // A small wave comes in and goes out.
        if (depth < 6.0 && abs(depth - 3.5 - 1.8 * sin(uTime * 0.55 + 6.0 * noise(at * vec2(0.02, 0.04)))) < 0.5) pool = mix(pool, uSkyPale, 0.28);
        if (depth < 3.0 && deepAt(at - vec2(0.0, 1.0), z) < 0.0) pool = lit * 0.45;
        else if (depth < 1.1) pool = mix(pool, uSkyPale, 0.45);
        pool *= mix(1.0, dim, 0.35);
      } else if (lowAt(at - vec2(0.0, 1.0), z) < uRain.y) pool = lit * 0.45; // the far bank throws a line of shade
      else if (lowAt(at + vec2(0.0, 1.0), z) < uRain.y) pool = mix(pool, uSkyPale, 0.4); // the near edge catches the sky
      lit = pool;
    } else if (kind > 1.5) { if (river && uRain.x < 0.05) lit = mix(lit, vec3(144.0, 218.0, 254.0), 0.7 * starAt(at)); if (glint.a > 0.0) lit = mix(lit, glint.rgb / glint.a * 230.0, min(0.6, glint.a * 0.8)); }
    else lit = mix(lit, uSkyPale, rain.y * 0.6);
    lit += mist * uAir.z * vec3(41.0, 48.0, 58.0);
    lit = mix(lit, uLift * 2.0 + uTint * 0.42 + vec3(20.0, 26.0, 44.0), min(0.7, deep * 0.6 * uAir.z));
    c.rgb = clamp(lit / 255.0, 0.0, 1.0);
    if (cascade || (pure && depth > 0.0)) { vec3 n = min(floor(c.rgb * 63.75), 62.0); n.b += mod(n.r + n.g + n.b, 2.0); c.rgb = (n * 4.0 + ${LEFT}) / 255.0; }
  }
  float a = c.a * vIs.z;
  gl_FragColor = vec4(c.rgb * a, a);
}`;

/** Draws who casts a shadow on the plane at height 0, as the sun sees them. Red is how high the light was stopped. */
export const CAST_VERT = `
attribute vec2 aPos;
attribute vec4 aTex; // u, v, height, 0
uniform vec4 uView;
varying vec2 vUv;
varying float vHigh;
void main() {
  vUv = aTex.xy;
  vHigh = aTex.z;
  vec2 p = (aPos - uView.xy) / uView.zw;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}`;
export const SHADE_FRAG = `
precision highp float;
uniform sampler2D uLoose;
varying vec2 vUv;
varying float vHigh;
void main() {
  if (texture2D(uLoose, vUv).a < 0.45) discard;
  gl_FragColor = vec4(vHigh / 255.0, 0.0, 0.0, 1.0);
}`;
/** A soft round spot, for what trees keep off the ground. */
export const CROWN_FRAG = `
precision highp float;
varying vec2 vUv;
void main() {
  float what = floor((vUv.x + 1.0) / 4.0), u = vUv.x - 4.0 * what;
  if (what < 0.5) gl_FragColor = vec4(smoothstep(1.0, 0.2, length(vec2(u, vUv.y))), 0.0, 0.0, 0.0);
  else if (what < 1.5) { // a drift: highest close to what stops the wind, with a tail that gets thinner
    float k = (u + 1.0) * 0.5, thin = 1.0 - 0.75 * k;
    gl_FragColor = vec4(0.0, smoothstep(0.0, 0.16, k) * (1.0 - k) * smoothstep(1.0, 0.0, abs(vUv.y) / thin), 0.0, 0.0);
  } else gl_FragColor = vec4(0.0, 0.0, smoothstep(1.0, 0.35, length(vec2(u, vUv.y))), 0.0);
}`;
/** A blizzard between the viewer and the level: gusts of white, thickest away from the middle, and flakes that race past. */
export const VEIL_FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec4 uView;
uniform vec4 uVeil; // how thick, time, which way it blows, how much thinner in the middle
uniform vec3 uWhite;
float veilHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float veilSoft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(veilHash(i), veilHash(i + vec2(1.0, 0.0)), f.x), mix(veilHash(i + vec2(0.0, 1.0)), veilHash(i + 1.0), f.x), f.y); }
void main() {
  vec2 px = floor(vec2(vUv.x, 1.0 - vUv.y) * uView.zw), at = px + floor(uView.xy), by = vec2(uVeil.z, 0.32) * uVeil.y;
  float far = length((vUv - 0.5) * vec2(2.0, 2.0)), gust = 0.65 * veilSoft((at - by * 190.0) * vec2(0.007, 0.022)) + 0.35 * veilSoft((at - by * 260.0) * vec2(0.021, 0.07));
  float a = clamp(0.95 * smoothstep(0.3, 1.25, far) * uVeil.w + 1.5 * (gust - 0.42) + 0.12, 0.0, 0.86);
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    vec2 q = at - by * (230.0 + 90.0 * n) - vec2(0.0, 40.0 * uVeil.y), size = vec2(34.0, 19.0) + 9.0 * n, cell = floor(q / size), spot = q - cell * size;
    vec2 on = floor(vec2(veilHash(cell + n * 31.0), veilHash(cell + 57.0 + n * 31.0)) * (size - 5.0));
    if (spot.x >= on.x && spot.x < on.x + 2.0 + n && spot.y >= on.y && spot.y < on.y + 1.0 + step(1.5, n)) a = max(a, 0.9);
  }
  a *= uVeil.x;
  gl_FragColor = vec4(uWhite * a, a);
}`;
/** Everything upside down below its own feet, for the water. Alpha is the height it stands on, and one. */
export const MIRROR_FRAG = `
precision highp float;
uniform sampler2D uLoose;
varying vec2 vUv;
varying float vHigh;
void main() {
  vec4 c = texture2D(uLoose, vUv);
  if (c.a < 0.45) discard;
  gl_FragColor = vec4(c.rgb / c.a, (vHigh + 1.0) / 255.0);
}`;

/**
 * How opaque the finished picture is where someone shows, so that the last step leaves people and dogs the colours they are drawn in.
 * What is drawn over them makes it opaque again as far as it covers them: mist changes nothing, and a tree in front of them is scenery.
 */
export const ALIVE = 0.94;
/**
 * vec3 squad64(vec3 colour, float alpha, vec2 at): the nearest Squad 64 colour. `at`: whole level px. Never a dither: as the light moves,
 * its mesh comes and goes all over the ground. Broad, ragged patches that lie still in the level lean a little to the light or
 * the dark side instead, so a ground of one colour changes patch by patch and not all at once.
 */
export const SQUAD64 = `
float squadHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float squadNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(squadHash(i), squadHash(i + vec2(1.0, 0.0)), f.x), mix(squadHash(i + vec2(0.0, 1.0)), squadHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 squadNear(vec3 c) {
  vec3 bin = clamp(floor(c * 255.0 / 8.0), 0.0, 31.0);
  return texture2D(uSquad, vec2((bin.b * 32.0 + bin.r + 0.5) / 1024.0, (bin.g + 0.5) / 32.0)).rgb;
}
vec3 squadStep(vec3 c, vec2 at) {
  vec3 n = floor(c * 63.75 + 0.125), mark = abs(floor(c * 255.0 + 0.5) - n * 4.0 - ${LEFT});
  if (mark.r + mark.g + mark.b + mod(n.r + n.g + n.b, 2.0) < 0.5) return c; // pure water, which goes evenly from one colour to the next
  vec3 own = squadNear(c), off = abs(own - c);
  if (max(off.r, max(off.g, off.b)) < 0.006) return own; // already one of the 64: plants the light leaves alone
  float lean = 0.8 * squadNoise(at / vec2(52.0, 26.0)) + 0.2 * squadNoise(at / vec2(7.0, 4.0));
  return squadNear(c + (lean - 0.5) * 11.0 / 255.0);
}
vec3 squad64(vec3 c, float a, vec2 at) {
  if (a > 0.998) return squadStep(c, at);
  // Someone: they have colours the 64 lack, and the nearest of those would turn olive purple. But where much scenery shows through
  // them, as when they blink after a hit, its colours are still those from before this step, and would look green.
  float through = smoothstep(0.25, 0.6, (a - ${ALIVE}) / ${(1 - ALIVE).toFixed(2)});
  return through > 0.0 ? mix(c, squadStep(c, at), through) : c;
}`;
export const FINAL_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
export const FINAL_FRAG = `
precision highp float;
uniform sampler2D uLoose, uSquad;
uniform vec4 uView, uPart;
uniform float uPlain;
varying vec2 vUv;
${SQUAD64}
void main() {
  vec4 c = texture2D(uLoose, vUv * uPart.xy + uPart.zw);
  vec2 at = floor(vec2(vUv.x, 1.0 - vUv.y) * uView.zw) + floor(uView.xy + 0.5);
  gl_FragColor = vec4(uPlain > 0.5 ? c.rgb : squad64(c.rgb, c.a, at), 1.0);
}`;
