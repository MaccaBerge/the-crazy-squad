// Made by "npm run kit" in the game's code. Change it there, not here.
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
// art/png.mjs
/** Decodes an 8-bit PNG (RGBA, RGB, grey or paletted; no interlacing) to { w, h, px: RGBA bytes }. */
function decode(buf) {
	let p = 8, w, h, type, plte, trns;
	const idat = [];
	while (p < buf.length) {
		const len = buf.readUInt32BE(p), t = buf.toString("ascii", p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
		if (t === "IHDR") {
			[w, h, type] = [
				d.readUInt32BE(0),
				d.readUInt32BE(4),
				d[9]
			];
			if (d[8] !== 8 || d[12]) throw new Error(`unsupported PNG: bit depth ${d[8]}, interlace ${d[12]}`);
		}
		if (t === "PLTE") plte = d;
		if (t === "tRNS") trns = d;
		if (t === "IDAT") idat.push(d);
		p += 12 + len;
	}
	const bpp = {
		0: 1,
		2: 3,
		3: 1,
		4: 2,
		6: 4
	}[type], stride = w * bpp;
	const raw = zlib.inflateSync(Buffer.concat(idat)), px = new Uint8Array(w * h * 4);
	let prev = new Uint8Array(stride);
	for (let y = 0; y < h; y++) {
		const f = raw[y * (stride + 1)], cur = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
		for (let i = 0; i < stride; i++) {
			const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
			const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
			cur[i] += [
				0,
				a,
				b,
				a + b >> 1,
				pa <= pb && pa <= pc ? a : pb <= pc ? b : c
			][f];
		}
		for (let x = 0; x < w; x++) {
			const o = (y * w + x) * 4, s = x * bpp;
			if (type === 6) px.set(cur.subarray(s, s + 4), o);
			else if (type === 2) px.set([...cur.subarray(s, s + 3), 255], o);
			else if (type === 3) px.set([...plte.subarray(cur[s] * 3, cur[s] * 3 + 3), trns && cur[s] < trns.length ? trns[cur[s]] : 255], o);
			else px.set([
				cur[s],
				cur[s],
				cur[s],
				type === 4 ? cur[s + 1] : 255
			], o);
		}
		prev = cur;
	}
	return {
		w,
		h,
		px
	};
}
// src/nature/weather.ts
var LIGHT = {
	windHold: .4,
	windRush: 1
};
var CLEAR = {
	...LIGHT,
	fog: 0,
	fogColor: 16777215,
	sun: 0,
	sunDir: 0
};
({ ...CLEAR }), { ...CLEAR }, { ...CLEAR }, { ...LIGHT }, { ...CLEAR }, { ...CLEAR }, { ...CLEAR };
// src/library/shapes.ts
var WIDE = [.1, 2];
var isBox = (s) => Array.isArray(s);
var isRound = (s) => "round" in s;
var isDrawn = (s) => "points" in s;
/** The block that a block or a round fills, before it is turned. */
var frameOf = (s) => isBox(s) ? s : isRound(s) ? s.round : s.block;
var turnOf = (s) => isBox(s) || isDrawn(s) ? 0 : s.turn ?? 0;
/** The same kind of shape with another block or another turn. */
function reframed(s, b, turn = turnOf(s)) {
	const d = (Math.round(turn) % 360 + 360) % 360, to = d > 180 ? d - 360 : d;
	return isRound(s) ? {
		round: b,
		...to ? { turn: to } : {}
	} : to ? {
		block: b,
		turn: to
	} : b;
}
var middleOf = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
/** A place on the ground turned round another one. */
function spin([x, y], [u, v], deg) {
	if (!deg) return [x, y];
	const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), a = x - u, b = y - v;
	return [u + a * c - b * s, v + a * s + b * c];
}
var spot$1 = (p) => [p[0], p[1]];
var BEND$1 = 8;
/** The line through the points, with its bends. */
function lineOf({ points: all, wide }) {
	const n = all.length, closed = wide === void 0, out = [], at = (i) => closed ? all[(i + n) % n] : all[Math.max(0, Math.min(n - 1, i))];
	const unit = (a, b) => {
		const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
	};
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const a = at(i), b = at(i + 1), long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		out.push([a[0], a[1]]);
		if (!a[2] && !b[2]) continue;
		const u = unit(a[2] ? spot$1(at(i - 1)) : spot$1(a), spot$1(b)), v = unit(spot$1(a), spot$1(b[2] ? at(i + 2) : b));
		for (let k = 1; k < BEND$1; k++) {
			const t = k / BEND$1, t2 = t * t, t3 = t2 * t, h = [
				2 * t3 - 3 * t2 + 1,
				(t3 - 2 * t2 + t) * long,
				3 * t2 - 2 * t3,
				(t3 - t2) * long
			];
			out.push([0, 1].map((c) => h[0] * spot$1(a)[c] + h[1] * u[c] + h[2] * spot$1(b)[c] + h[3] * v[c]));
		}
	}
	if (!closed) out.push([all[n - 1][0], all[n - 1][1]]);
	return out;
}
/** The edge all the way round it. */
function outlineOf(s) {
	if (isBox(s)) return [
		[s[0], s[1]],
		[s[2], s[1]],
		[s[2], s[3]],
		[s[0], s[3]]
	];
	if (!isDrawn(s) && turnOf(s)) {
		const b = frameOf(s), mid = middleOf(b);
		return outlineOf(isRound(s) ? { round: b } : b).map((p) => spin(p, mid, turnOf(s)));
	}
	if (isRound(s)) {
		const [a, b, c, d] = s.round;
		return Array.from({ length: 32 }, (_, i) => [(a + c) / 2 + Math.cos(i * Math.PI / 16) * (c - a) / 2, (b + d) / 2 + Math.sin(i * Math.PI / 16) * (d - b) / 2]);
	}
	if (!isDrawn(s)) return outlineOf(s.block);
	const line = lineOf(s);
	if (s.wide === void 0) return line;
	const half = s.wide / 2, side = (to) => line.map((p, i) => {
		const dirs = [[line[i - 1], p], [p, line[i + 1]]].flatMap(([a, b]) => {
			const d = a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
			return d ? [[-(b[1] - a[1]) / d, (b[0] - a[0]) / d]] : [];
		});
		if (!dirs.length) return [p[0], p[1]];
		const [x, y] = [0, 1].map((c) => dirs.reduce((sum, d) => sum + d[c], 0) / dirs.length), long = Math.max(.5, Math.hypot(x, y));
		return [p[0] + to * half * x / (long * long), p[1] + to * half * y / (long * long)];
	});
	return [...side(1), ...side(-1).reverse()];
}
var boundsIn = (all) => all.length ? [
	Math.min(...all.map((p) => p[0])),
	Math.min(...all.map((p) => p[1])),
	Math.max(...all.map((p) => p[0])),
	Math.max(...all.map((p) => p[1]))
] : [
	0,
	0,
	0,
	0
];
/** How far they go from the foot, each way. */
var around = (all) => boundsIn(all.flatMap(outlineOf));
/** The colours a lamp can burn in. `on`: what its full light multiplies the art by. `air`: the glow round the flame. */
var LAMP_COLOURS = {
	amber: {
		on: 16767395,
		air: 16751164
	},
	white: {
		on: 16054015,
		air: 14674175
	},
	red: {
		on: 16748416,
		air: 16730680
	},
	pink: {
		on: 16754392,
		air: 16735412
	},
	violet: {
		on: 13215487,
		air: 10116351
	},
	blue: {
		on: 9749247,
		air: 4885759
	},
	green: {
		on: 11137184,
		air: 5822560
	}
};
// src/library/mask.ts
var SIDES = ["over", "under"];
/** How far a shape may reach round the picture, in px. */
var REACH = [-32, 288];
// src/world/painterly/materials.ts
/** What the ground of a Painterly Twilight level can be, by the digit it has in a level file. */
var MATERIALS = [
	"forest-grass",
	"deep-floor",
	"packed-earth",
	"trail",
	"rocky-ground",
	"wet-ground"
];
// src/world/levelSound.ts
/** Loops in src/audio/sounds/nature (art/sounds/nature.mjs). */
var LOOPS = [
	"river",
	"falls",
	"wind",
	"fire",
	"rain",
	"birds",
	"crickets",
	"hum",
	"creak",
	"drip"
];
var VOICE_RANGES = {
	reach: [2, 24],
	loud: [10, 200]
};
// src/library/extras.ts
var EFFECTS = [
	"smoke",
	"sparks",
	"flies",
	"drips"
];
var GROWTH = {
	often: [10, 500],
	apart: [0, 12]
};
var DEEDS = [
	"break",
	"open",
	"push",
	"read",
	"take"
];
/** A dog treat to pick up, health for everyone, or the golden power. */
var GIFTS = [
	"treat",
	"health",
	"power"
];
var HITS = [1, 12];
var MOST = {
	solid: 8,
	mask: 8,
	floor: 4,
	lights: 4,
	effects: 6
};
var AMOUNT = [20, 300];
var SHADOW = {
	size: [0, 200],
	turn: [-90, 90]
};
var BEND = [25, 250];
var GLOW_RANGES = {
	reach: [16, 240],
	bright: [20, 200]
};
var usualGlow = (at) => ({
	at,
	colour: "amber",
	reach: 92,
	bright: 100,
	steady: false,
	always: false
});
var isNumber = (n) => typeof n === "number" && Number.isFinite(n);
var tenth = (n) => Math.round(n * 10) / 10 || 0;
function list(data, name, most, no, read) {
	if (data === void 0) return;
	if (!Array.isArray(data) || !data.length || data.length > most) return no(`"${name}" must be a list of 1 to ${most}. Leave it out when there are none.`), void 0;
	return data.map((d, i) => read(d && typeof d === "object" ? d : {}, (text) => no(`${name}, number ${i + 1}: ${text}`)));
}
/** A spot on the picture. */
function spot(v, [w, h], no) {
	const ok = Array.isArray(v) && v.length === 2 && v.every(Number.isInteger) && v[0] >= 0 && v[1] >= 0 && v[0] < w && v[1] < h;
	if (!ok) no("\"at\" must be a point in the picture, in whole px from its top left corner.");
	return ok ? [v[0], v[1]] : [0, 0];
}
function only(d, known, no) {
	for (const k of Object.keys(d)) if (!known.includes(k)) no(`"${k.slice(0, 30)}" is not something it has.`);
}
function within(v, name, [lo, hi], usual, no) {
	if (v === void 0) return usual;
	if (!Number.isInteger(v) || v < lo || v > hi) return no(`"${name}" must be a whole number from ${lo} to ${hi}.`), usual;
	return v;
}
function yes(v, name, no) {
	if (v !== void 0 && typeof v !== "boolean") no(`"${name}" must be true or false.`);
	return v === true;
}
var fine = (n) => Math.round(n * 100) / 100 || 0;
var readSolid = (data, no) => list(data, "solid", MOST.solid, no, readShape([-4, 4], true));
/** The ground inside it, where the squad can be. */
var readFloor = (data, no) => list(data, "floor", MOST.floor, no, readShape([-4, 4], false));
/** One shape, with every place in it from `lo` to `hi`. */
var readShape = ([lo, hi], walls) => {
	const isFar = (n) => isNumber(n) && n >= lo && n <= hi;
	const box = (v, no) => {
		const ok = Array.isArray(v) && v.length === 4 && v.every(isFar) && v[2] - v[0] >= .0999 && v[3] - v[1] >= .0999;
		if (!ok) no(`it must be four numbers from ${lo} to ${hi}: from x, from y, to x, to y, each "to" larger than its "from".`);
		return ok ? v.map(fine) : [
			0,
			0,
			1,
			1
		];
	};
	return (d, no) => {
		if ("round" in d || "block" in d) {
			const k = "round" in d ? "round" : "block", turn = within(d.turn, "turn", [-180, 180], 0, no), b = box(d[k], no);
			return only(d, [k, "turn"], no), reframed(k === "round" ? { round: b } : b, b, turn);
		}
		if (!("points" in d)) return box(d, no);
		only(d, walls ? ["points", "wide"] : ["points"], no);
		const { points: all, wide } = d, least = wide === void 0 ? 3 : 2, usual = { points: [
			[0, 0],
			[1, 0],
			[0, 1]
		] };
		if (wide !== void 0 && !(isNumber(wide) && wide >= WIDE[0] && wide <= WIDE[1])) return no(`"wide" must be from ${WIDE[0]} to ${WIDE[1]} tiles.`), usual;
		if (!Array.isArray(all) || all.length < least || all.length > 24 || !all.every((p) => Array.isArray(p) && (p.length === 2 || p.length === 3 && p[2] === 1) && isFar(p[0]) && isFar(p[1]))) return no(`"points" must be ${least} to 24 points, each two numbers from ${lo} to ${hi}, and a 1 after them where the line is rounded.`), usual;
		const out = {
			points: all.map((p) => [
				fine(p[0]),
				fine(p[1]),
				...p[2] ? [1] : []
			]),
			...wide === void 0 ? {} : { wide: tenth(wide) }
		}, [l, t, r, b] = boundsIn(out.points.map((p) => [p[0], p[1]]));
		if (wide === void 0 ? r - l < .0999 || b - t < .0999 : Math.max(r - l, b - t) < .0999) return no("its points lie on top of each other."), usual;
		return out;
	};
};
/** What is drawn over or under whoever walks there. */
function readMask(data, no) {
	const shape = readShape(REACH, false);
	return list(data, "mask", MOST.mask, no, (d, no) => {
		only(d, ["as", "shape"], no);
		if (!SIDES.includes(d.as)) no("\"as\" must be \"over\" or \"under\": over the squad, or under it.");
		return {
			as: d.as,
			shape: shape(d.shape && typeof d.shape === "object" ? d.shape : {}, no)
		};
	});
}
/** How far they go in all, both ways. */
var extent = (all) => {
	const [a, b, c, d] = around(all);
	return [c - a, d - b].map((n) => Math.max(.1, Math.min(8, tenth(n))));
};
/** The ground it stands on, as shapes. */
var shapesOf = ({ blocks: [a, b], solid }) => solid ?? (a && b ? [[
	-a / 2,
	-b / 2,
	a / 2,
	b / 2
]] : []);
function readStood(data, no) {
	const d = inside(data, "stood", [
		"blocks",
		"solid",
		"floor",
		"cover"
	], no), say = (text) => no(`stood: ${text}`);
	if (!d) return;
	const solid = readSolid(d.solid, say), floor = readFloor(d.floor, say), cover = yes(d.cover, "cover", say), b = d.blocks ?? [0, 0];
	const ok = Array.isArray(b) && b.length === 2 && b.every((n) => isNumber(n) && n >= 0 && n <= 8) && !b[0] === !b[1];
	if (!ok) say(`"blocks" must be two numbers from 0 to 8, both above 0 or both 0.`);
	const blocks = solid ? extent(solid) : ok ? [...b] : [0, 0];
	if (!blocks[0] && !floor) return;
	return {
		blocks,
		...solid ? { solid } : {},
		...floor ? { floor } : {},
		...cover && blocks[0] ? { cover } : {}
	};
}
function readLights(data, frame, no) {
	return list(data, "lights", MOST.lights, no, (d, no) => {
		only(d, [
			"at",
			"colour",
			"reach",
			"bright",
			"steady",
			"always"
		], no);
		const u = usualGlow([0, 0]), colour = d.colour ?? u.colour;
		if (typeof colour !== "string" || !Object.hasOwn(LAMP_COLOURS, colour)) no(`"colour" must be one of: ${Object.keys(LAMP_COLOURS).join(", ")}.`);
		return {
			at: spot(d.at, frame, no),
			colour,
			reach: within(d.reach, "reach", GLOW_RANGES.reach, u.reach, no),
			bright: within(d.bright, "bright", GLOW_RANGES.bright, u.bright, no),
			steady: yes(d.steady, "steady", no),
			always: yes(d.always, "always", no)
		};
	});
}
/** Only what is not as usual. */
function unlike(v, usual) {
	return Object.fromEntries(Object.entries(v).filter(([k, x]) => k === "at" || x !== usual[k]));
}
var writeLights = (all) => all.map((g) => unlike(g, usualGlow(g.at)));
function readEffects(data, frame, no) {
	return list(data, "effects", MOST.effects, no, (d, no) => {
		only(d, [
			"kind",
			"at",
			"amount"
		], no);
		if (!EFFECTS.includes(d.kind)) no(`"kind" must be one of: ${EFFECTS.join(", ")}.`);
		return {
			kind: d.kind,
			at: spot(d.at, frame, no),
			amount: within(d.amount, "amount", AMOUNT, 100, no)
		};
	});
}
var writeEffects = (all) => all.map(({ kind, at, amount }) => ({
	kind,
	at,
	...amount === 100 ? {} : { amount }
}));
var inside = (data, name, known, no) => {
	if (data === void 0) return;
	if (!data || typeof data !== "object" || Array.isArray(data)) return no(`"${name}" must be { ... } with ${known.map((k) => `"${k}"`).join(", ")}.`), void 0;
	only(data, known, (text) => no(`${name}: ${text}`));
	return data;
};
function readHum(data, no) {
	const d = inside(data, "sound", [
		"loop",
		"reach",
		"loud"
	], no);
	if (!d) return;
	if (!LOOPS.includes(d.loop)) no(`sound: "loop" must be one of: ${LOOPS.join(", ")}.`);
	return {
		loop: d.loop,
		reach: within(d.reach, "reach", VOICE_RANGES.reach, 6, no),
		loud: within(d.loud, "loud", VOICE_RANGES.loud, 100, no)
	};
}
var writeHum = ({ loop, reach, loud }) => ({
	loop,
	...reach === 6 ? {} : { reach },
	...loud === 100 ? {} : { loud }
});
function readCast(data, no) {
	const d = inside(data, "shadow", ["size", "turn"], no);
	return d && {
		size: within(d.size, "size", SHADOW.size, 100, no),
		turn: within(d.turn, "turn", SHADOW.turn, 0, no)
	};
}
var writeCast = ({ size, turn }) => ({
	size,
	...turn ? { turn } : {}
});
var readBend = (data, no) => data === void 0 || data === 100 ? void 0 : within(data, "bend", BEND, 100, no);
function readAction(data, self, no) {
	const d = inside(data, "action", [
		"does",
		"hits",
		"gives",
		"then",
		"text"
	], no), say = (text) => no(`action: ${text}`);
	if (!d) return;
	const { does, gives, then, text } = d;
	if (!DEEDS.includes(does)) return say(`"does" must be one of: ${DEEDS.join(", ")}.`), void 0;
	if (gives !== void 0 && !GIFTS.includes(gives)) say(`"gives" must be one of: ${GIFTS.join(", ")}.`);
	if (then !== void 0 && (typeof then !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(then) || then.length > 48 || then === self)) say("\"then\" must be the id of another asset, the one it turns into.");
	if (text !== void 0 && (typeof text !== "string" || text.length > 400)) say(`"text" must be at most 400 letters.`);
	return tidyAction({
		does,
		hits: within(d.hits, "hits", HITS, 3, say),
		gives,
		then,
		text: typeof text === "string" ? text : void 0
	});
}
/** Only what counts for what it does. */
function tidyAction({ does, hits, gives, then, text }) {
	const turns = does === "break" || does === "open" || does === "take";
	return {
		does,
		hits: does === "break" ? hits : 3,
		...turns && gives ? { gives } : {},
		...turns && then ? { then } : {},
		...does === "read" && text?.trim() ? { text: text.trim() } : {}
	};
}
var writeAction = ({ hits, ...a }) => ({
	...a,
	...hits === 3 ? {} : { hits }
});
function readGrowth(data, no) {
	const d = inside(data, "grows", [
		"on",
		"often",
		"apart"
	], no);
	if (!d) return;
	const { on } = d;
	if (!Array.isArray(on) || !on.length || !on.every((m) => MATERIALS.includes(m))) no(`grows: "on" must be a list with some of: ${MATERIALS.join(", ")}.`);
	return {
		on: MATERIALS.filter((m) => Array.isArray(on) && on.includes(m)),
		often: within(d.often, "often", GROWTH.often, 100, no),
		apart: within(d.apart, "apart", GROWTH.apart, 0, no)
	};
}
var writeGrowth = ({ on, often, apart }) => ({
	on,
	...often === 100 ? {} : { often },
	...apart ? { apart } : {}
});
// src/library/card.ts
var GROUPS = [
	"tree",
	"bush",
	"plant",
	"stone",
	"wood",
	"prop",
	"building"
];
/** A piece of a mountain: it leans on a straight cliff (`face`) or stands round a corner of one, on its top, at its foot, or on an edge that faces away. */
var CRAGS = [
	"face",
	"corner",
	"peak",
	"foot",
	"rim"
];
var SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
var LIMITS = {
	frame: [4, 256],
	blocks: [0, 8],
	frames: [1, 32],
	speed: [1, 24],
	name: 40,
	id: 48,
	words: 12
};
var FIELDS = [
	"format",
	"id",
	"name",
	"group",
	"frame",
	"frames",
	"speed",
	"foot",
	"blocks",
	"solid",
	"floor",
	"mask",
	"lights",
	"effects",
	"sound",
	"shadow",
	"bend",
	"action",
	"grows",
	"of",
	"back",
	"mountain",
	"cover",
	"lies",
	"stood",
	"on",
	"sways",
	"mirror",
	"fades",
	"words",
	"made",
	"rev",
	"retired",
	"shows"
];
/** Leaves, needles and stalks move by themselves unless the description says no. */
var growing = (g) => g === "tree" || g === "bush" || g === "plant";
/** Reads a description. What is wrong with it comes in words that say how to put it right; a card comes only when nothing is. */
function readCard(data) {
	const wrong = [], d = data;
	if (!d || typeof d !== "object" || Array.isArray(d)) return { wrong: ["The description is not an object like the one in the rules."] };
	const no = (text) => void wrong.push(text);
	const pair = (k, [lo, hi], whole, what) => {
		const v = d[k];
		const ok = Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi && (!whole || Number.isInteger(n)));
		if (!ok) no(`"${k}" must be ${what}, two ${whole ? "whole " : ""}numbers from ${lo} to ${hi}.`);
		return ok ? [...v] : [0, 0];
	};
	const yes = (k, usual) => {
		if (d[k] !== void 0 && typeof d[k] !== "boolean") no(`"${k}" must be true or false.`);
		return d[k] === void 0 ? usual : d[k] === true;
	};
	const number = (k, [lo, hi], usual) => {
		const v = d[k] ?? usual;
		if (!Number.isInteger(v) || v < lo || v > hi) no(`"${k}" must be a whole number from ${lo} to ${hi}.`);
		return v;
	};
	if (d.format !== 1) no("\"format\" must be 1.");
	for (const k of Object.keys(d)) if (!FIELDS.includes(k)) no(`"${k.slice(0, 30)}" is not something a description has. Check the spelling, or take it out.`);
	const id = typeof d.id === "string" ? d.id : "";
	if (!SLUG.test(id) || id.length > LIMITS.id) no(`"id" must be small letters, numbers and single dashes, like "old-oak", at most ${LIMITS.id} long.`);
	const name = typeof d.name === "string" ? d.name.trim() : "";
	if (!name || name.length > LIMITS.name || /[<>&"|\n]/.test(name)) no(`"name" must be 1 to ${LIMITS.name} letters, without < > & | or quotation marks.`);
	if (!GROUPS.includes(d.group)) no(`"group" must be one of: ${GROUPS.join(", ")}.`);
	const group = d.group, frame = pair("frame", LIMITS.frame, true, "the width and height of one picture in px");
	const foot = pair("foot", [0, LIMITS.frame[1]], true, "the point in the picture where it stands"), blocks = d.blocks === void 0 && d.solid !== void 0 ? [0, 0] : pair("blocks", LIMITS.blocks, false, "how many tiles nobody walks through");
	if (!wrong.length && (foot[0] >= frame[0] || foot[1] >= frame[1])) no(`"foot" is ${foot.join(", ")}, outside a picture of ${frame.join(" × ")} px.`);
	const lies = yes("lies", false), sways = yes("sways", growing(group) && !lies), frames = number("frames", LIMITS.frames, 1);
	if (lies && (blocks[0] || blocks[1])) no("\"lies\" is true, so the squad walks on it. Then \"blocks\" must be [0, 0].");
	const solid = readSolid(d.solid, no), floor = readFloor(d.floor, no), mask = readMask(d.mask, no), lights = readLights(d.lights, frame, no), effects = readEffects(d.effects, frame, no), sound = readHum(d.sound, no), shadow = readCast(d.shadow, no), bend = readBend(d.bend, no), action = readAction(d.action, id, no), grows = readGrowth(d.grows, no), of = d.of, back = d.back;
	if (of !== void 0 && (typeof of !== "string" || !SLUG.test(of) || of.length > LIMITS.id || of === id)) no("\"of\" must be the id of another asset, the one this is another look of.");
	if (back !== void 0 && (typeof back !== "string" || !SLUG.test(back) || back.length > LIMITS.id || back === id)) no("\"back\" must be the id of another asset, the one this shows from behind.");
	if (of !== void 0 && back !== void 0) no("It can be another look (\"of\") or a drawing from behind (\"back\"), not both. For the back of another look, name that look in \"back\".");
	if (lies && solid) no("\"lies\" is true, so the squad walks on it. Take out \"solid\".");
	if (lies && floor) no("\"lies\" is true, so the squad walks on it. Take out \"floor\".");
	const stood = lies ? readStood(d.stood, no) : void 0;
	if (!blocks[0] !== !blocks[1]) no("\"blocks\" must have two numbers above 0, or be [0, 0].");
	if (frames > 1 && d.sways === true) no("It can sway or play pictures, not both. Take out \"sways\" or \"frames\".");
	if (d.on !== void 0 && d.on !== "land" && d.on !== "water") no("\"on\" must be \"land\" or \"water\".");
	const words = d.words ?? [];
	if (!Array.isArray(words) || words.length > LIMITS.words || !words.every((w) => typeof w === "string" && /^[\p{L}\d -]{1,24}$/u.test(w))) no(`"words" must be a list of at most ${LIMITS.words} short words.`);
	const made = d.made;
	if (made !== void 0 && (!made || typeof made !== "object" || Array.isArray(made) || Object.entries(made).some(([k, v]) => ![
		"by",
		"with",
		"note"
	].includes(k) || typeof v !== "string" || v.length > 400))) no("\"made\" can only have \"by\", \"with\" and \"note\", each a short text.");
	const crag = d.mountain, tall = crag?.part === "face" || crag?.part === "corner";
	if (crag !== void 0 && (!crag || typeof crag !== "object" || !CRAGS.includes(crag.part) || Object.keys(crag).some((k) => k !== "part" && k !== "steps") || (tall ? !Number.isInteger(crag.steps) || crag.steps < 1 || crag.steps > 4 : crag.steps !== void 0))) no(`"mountain" must be { "part": "..." } with one of ${CRAGS.join(", ")}, and for a face or a corner also "steps", 1 to 4: how high the cliff behind it is.`);
	else if (crag && (!blocks[0] || solid)) no("A piece of a mountain needs \"blocks\": how many tiles of ground it covers.");
	else if (crag?.part === "face" && blocks[1] > 2) no("A \"face\" is at most 2 tiles deep, the second number of \"blocks\", or there is no way past it on the ledge.");
	const cover = yes("cover", false), mirror = yes("mirror", true), fades = yes("fades", !crag), retired = yes("retired", false), speed = number("speed", LIMITS.speed, 8), rev = number("rev", [0, 1e6], 0);
	const shows = Array.isArray(d.shows) && d.shows.length === 4 && d.shows.every((n) => Number.isInteger(n) && n >= 0 && n <= LIMITS.frame[1]) ? d.shows : void 0;
	if (cover && !blocks[0] && !solid) no("\"cover\" is true, but \"blocks\" is [0, 0]. What stops shots has to be solid.");
	if (wrong.length) return { wrong };
	return {
		wrong,
		card: {
			format: 1,
			id,
			name,
			group,
			frame,
			frames,
			speed,
			foot,
			blocks: solid ? extent(solid) : blocks,
			...solid ? { solid } : {},
			...floor ? { floor } : {},
			...mask ? { mask } : {},
			cover,
			lies,
			...stood ? { stood } : {},
			on: d.on === "water" ? "water" : "land",
			sways: sways && frames === 1,
			mirror,
			fades,
			...lights ? { lights } : {},
			...effects ? { effects } : {},
			...sound ? { sound } : {},
			...shadow ? { shadow } : {},
			...bend ? { bend } : {},
			...action ? { action } : {},
			...grows ? { grows } : {},
			...of ? { of } : {},
			...back ? { back } : {},
			...crag ? { mountain: {
				part: crag.part,
				...tall ? { steps: crag.steps } : {}
			} } : {},
			words,
			...made ? { made } : {},
			rev,
			retired,
			...shows ? { shows } : {}
		}
	};
}
/** The description as a file: what is as usual is left out, and the order never changes. */
function cardText(c) {
	const file = {
		format: 1,
		id: c.id,
		name: c.name,
		group: c.group,
		frame: c.frame,
		...c.frames > 1 ? {
			frames: c.frames,
			speed: c.speed
		} : {},
		foot: c.foot,
		blocks: c.blocks,
		...c.solid ? { solid: c.solid } : {},
		...c.floor ? { floor: c.floor } : {},
		...c.mask ? { mask: c.mask } : {},
		...c.cover ? { cover: true } : {},
		...c.lies ? { lies: true } : {},
		...c.stood ? { stood: c.stood } : {},
		...c.on === "water" ? { on: "water" } : {},
		...c.sways !== (growing(c.group) && !c.lies && c.frames === 1) ? { sways: c.sways } : {},
		...c.mirror ? {} : { mirror: false },
		...c.fades !== !c.mountain ? { fades: c.fades } : {},
		...c.lights ? { lights: writeLights(c.lights) } : {},
		...c.effects ? { effects: writeEffects(c.effects) } : {},
		...c.sound ? { sound: writeHum(c.sound) } : {},
		...c.shadow ? { shadow: writeCast(c.shadow) } : {},
		...c.bend ? { bend: c.bend } : {},
		...c.action ? { action: writeAction(c.action) } : {},
		...c.grows ? { grows: writeGrowth(c.grows) } : {},
		...c.of ? { of: c.of } : {},
		...c.back ? { back: c.back } : {},
		...c.mountain ? { mountain: c.mountain } : {},
		...c.words.length ? { words: c.words } : {},
		...c.made ? { made: c.made } : {},
		...c.rev ? { rev: c.rev } : {},
		...c.retired ? { retired: true } : {},
		...c.shows ? { shows: c.shows } : {}
	};
	return JSON.stringify(file, null, 2).replace(/\[\n\s+([^\]{}]*?)\n\s+\]/g, (_, inside) => `[${inside.replace(/\n\s+/g, " ")}]`) + "\n";
}
// src/library/picture.ts
var COLOURS = Object.values({
	"Ink & armour": [
		"#050219",
		"#150F23",
		"#231437",
		"#321D45",
		"#432E52",
		"#665174",
		"#9B81A9",
		"#E2D8ED"
	],
	Clearing: [
		"#0D1034",
		"#1E2250",
		"#2C366A",
		"#3F4781",
		"#5C639E",
		"#7882BB",
		"#9DACD2",
		"#CDC9E2"
	],
	"Pines & moon": [
		"#03102E",
		"#082A4E",
		"#0C4972",
		"#13638D",
		"#228BAA",
		"#4CB6CF",
		"#6FE8F3",
		"#B9FAFE"
	],
	"Bark & timber": [
		"#1D0A22",
		"#3F1B2E",
		"#612D3B",
		"#8B3E47",
		"#AA5752",
		"#CE6F5F",
		"#ED9872",
		"#FCD1A2"
	],
	Lanterns: [
		"#53213E",
		"#933333",
		"#CB4D28",
		"#EB7427",
		"#FC9831",
		"#FCC549",
		"#FEEE80",
		"#FBFCE0"
	],
	"Speed & warning": [
		"#410725",
		"#710628",
		"#9B0D29",
		"#C71125",
		"#F12525",
		"#FE554D",
		"#FF8C7F",
		"#FFDCCD"
	],
	Shadowpaw: [
		"#280C3A",
		"#42174D",
		"#64256E",
		"#903196",
		"#BD4CCB",
		"#E072ED",
		"#FBAEFD",
		"#FEF4FB"
	],
	"Ice & tech": [
		"#11194D",
		"#212C74",
		"#2B419F",
		"#425DBF",
		"#577FF4",
		"#5AB4F9",
		"#90DAFE",
		"#F8FFFF"
	]
}).flat().map((c) => parseInt(c.slice(1), 16));
var KNOWN = new Set(COLOURS);
var hex = (n) => `#${n.toString(16).padStart(6, "0")}`;
function nearest(rgb) {
	let best = Infinity, on = COLOURS[0];
	for (const c of COLOURS) {
		const d = ((c >> 16) - (rgb >> 16)) ** 2 + 1.4 * ((c >> 8 & 255) - (rgb >> 8 & 255)) ** 2 + ((c & 255) - (rgb & 255)) ** 2;
		if (d < best) best = d, on = c;
	}
	return on;
}
/** Left, top, right and bottom of what shows, over all pictures of a loop. Right and bottom lie just past the last pixel. */
function boundsOf({ w, h, px }, wide = w) {
	let l = wide, t = h, r = 0, b = 0;
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3]) {
		const i = x % wide;
		l = Math.min(l, i), r = Math.max(r, i + 1), t = Math.min(t, y), b = Math.max(b, y + 1);
	}
	return r ? [
		l,
		t,
		r,
		b
	] : [
		0,
		0,
		0,
		0
	];
}
/** The same picture in the 64 colours, with every pixel there or not there. */
function matchColours(p) {
	const px = new Uint8Array(p.px.length), seen = /* @__PURE__ */ new Map();
	for (let k = 0; k < px.length; k += 4) {
		if (p.px[k + 3] < 128) continue;
		const rgb = p.px[k] << 16 | p.px[k + 1] << 8 | p.px[k + 2];
		let c = seen.get(rgb);
		if (c === void 0) seen.set(rgb, c = nearest(rgb));
		px[k] = c >> 16, px[k + 1] = c >> 8 & 255, px[k + 2] = c & 255, px[k + 3] = 255;
	}
	return {
		w: p.w,
		h: p.h,
		px
	};
}
/** A number for a picture: the same for the same pixels. */
function markOf({ w, h, px }, mirrored = false) {
	let a = w * 65599 + h, b = 2166136261;
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const k = (y * w + (mirrored ? w - 1 - x : x)) * 4, v = px[k + 3] ? (px[k] << 16 | px[k + 1] << 8 | px[k + 2]) + 1 : 0;
		a = Math.imul(a ^ v, 16777619), b = Math.imul(b + v, 2654435761) ^ b >>> 13;
	}
	return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}
/** How large the squares are that a picture is drawn with, when it was blown up. 1 when it was not. */
function blownUp({ w, h, px }) {
	const at = (x, y) => {
		const k = (y * w + x) * 4;
		return px[k + 3] ? px[k] << 16 | px[k + 1] << 8 | px[k + 2] : -1;
	};
	for (const n of [
		8,
		6,
		5,
		4,
		3,
		2
	]) if (Math.min(w, h) >= n * 4) for (let ox = 0; ox < n; ox++) for (let oy = 0; oy < n; oy++) {
		let same = true;
		for (let y = 0; y < h && same; y++) for (let x = 0; x < w && same; x++) {
			const u = Math.max(0, x - (x - ox + n) % n), v = Math.max(0, y - (y - oy + n) % n);
			if (at(x, y) !== at(u, v)) same = false;
		}
		if (same) return n;
	}
	return 1;
}
/** Is the lower edge that of a tile seen from the side? Then a piece of ground was drawn along with it. */
function onPlate({ w, h, px }, [l, , r], wide) {
	const low = [];
	for (let x = l; x < Math.min(r, wide); x++) {
		let y = h - 1;
		while (y >= 0 && !px[(y * w + x) * 4 + 3]) y--;
		low.push(y);
	}
	const deepest = Math.max(...low), mid = low.reduce((s, y, i) => y === deepest ? [s[0] + i, s[1] + 1] : s, [0, 0]), middle = mid[0] / mid[1];
	let run = 0;
	for (const side of [-1, 1]) {
		let most = 0;
		for (let from = 0; from <= 8; from++) for (const fall of [
			.38,
			.44,
			.5
		]) {
			const at = (k) => low[Math.round(middle) + side * (from + k)], first = at(0);
			let n = 0;
			while (at(n) !== void 0 && Math.abs(at(n) - (first - n * fall)) <= 1.3) n++;
			most = Math.max(most, n);
		}
		if (most < 14) return false;
		run += most;
	}
	return run >= 30;
}
/** Bits that touch nothing else, smaller than `most` px. Looked for in the first picture. */
function specks({ w, h, px }, wide, most) {
	const seen = new Uint8Array(w * h);
	let n = 0;
	for (let i = 0; i < w * h; i++) {
		if (seen[i] || i % w >= wide || !px[i * 4 + 3]) continue;
		const part = [i];
		seen[i] = 1;
		for (const k of part) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
			const x = k % w + dx, y = Math.floor(k / w) + dy, o = y * w + x;
			if (x >= 0 && y >= 0 && x < wide && y < h && !seen[o] && px[o * 4 + 3]) seen[o] = 1, part.push(o);
		}
		if (part.length <= most) n++;
	}
	return n;
}
/** How tall things of a group are, in px over the foot. The squad is about 26. */
var TALL = {
	tree: [30, 150],
	bush: [10, 60],
	plant: [3, 56],
	stone: [4, 90],
	wood: [4, 90],
	prop: [2, 90],
	building: [30, 230]
};
/** What is right and wrong with a picture. `card`: its description, when that can be read. */
function look(p, card) {
	const out = [], stop = (text, fix) => out.push({
		text,
		stops: true,
		...fix ? { fix } : {}
	}), note = (text) => out.push({
		text,
		stops: false
	});
	const { w, h, px } = p, wide = card?.frame[0] ?? w, bounds = boundsOf(p, wide), [l, t, r, b] = bounds;
	if (!r) return stop("The picture is empty."), out;
	if (card && (w !== card.frame[0] * card.frames || h !== card.frame[1])) {
		stop(card.frames > 1 ? `The picture is ${w} × ${h} px. ${card.frames} pictures of ${card.frame.join(" × ")} side by side make ${card.frame[0] * card.frames} × ${card.frame[1]}.` : `The picture is ${w} × ${h} px, but the description says ${card.frame.join(" × ")}.`);
		return out;
	}
	let half = 0, there = 0;
	const strange = /* @__PURE__ */ new Map();
	for (let k = 0; k < px.length; k += 4) {
		const a = px[k + 3];
		if (!a) continue;
		there++;
		if (a < 255) half++;
		const rgb = px[k] << 16 | px[k + 1] << 8 | px[k + 2];
		if (!KNOWN.has(rgb)) strange.set(rgb, (strange.get(rgb) ?? 0) + 1);
	}
	if (there === w * h) stop("The background is not see-through. Everything round the drawing must be empty.");
	else if (strange.size || half) {
		const [first] = [...strange].sort((x, y) => y[1] - x[1])[0] ?? [0];
		if (strange.size) stop(`${strange.size} ${strange.size === 1 ? "colour is" : "colours are"} not in the Squad 64 palette${strange.size ? `, such as ${hex(first)}. The nearest one there is ${hex(nearest(first))}` : ""}.`, "colours");
		if (half) stop(`${half} pixels are half see-through. A pixel is either there or not.`, "colours");
	}
	const size = blownUp(p);
	if (size > 1) stop(`It is drawn in squares of ${size} × ${size} px. Save it at its real size, ${Math.round(w / size)} × ${Math.round(h / size)} px, where one pixel is one pixel.`);
	if (!card) return out;
	const [fx, fy] = card.foot, [bx, by] = card.blocks, deep = Math.max(0, ...shapesOf(card).flatMap(outlineOf).map(([x, y]) => (x + y) * 8));
	if (fy > b + 2) stop(`The foot is ${fy - b} px under the drawing, so it would float. The lowest pixel is on row ${b - 1}.`);
	else if (!card.lies && b - 1 - fy > Math.max(12, deep + 14)) stop(`The drawing goes ${b - 1 - fy} px below its foot, so it would sink into the ground. The foot is the middle of where it stands, about row ${Math.max(0, b - 1 - Math.round(deep || 4))}.`);
	if (fx < l || fx >= r) stop(`The foot is beside the drawing. The drawing goes from column ${l} to ${r - 1}, and the foot is at ${fx}.`);
	const edges = [
		[l === 0, "left"],
		[t === 0, "top"],
		[r === wide, "right"],
		[b === h, "bottom"]
	].flatMap(([on, name]) => on ? [name] : []);
	if (edges.length) note(`It touches the ${edges.join(", ").replace(/, (?=[a-z]+$)/, " and ")} edge. Is something cut off?`);
	const tall = fy - t, [least, most] = TALL[card.group];
	if (!card.lies && (tall < least || tall > most)) note(`It stands ${tall} px tall. Most of these are ${least} to ${most}, and the squad is about 26.`);
	if (growing(card.group) && onPlate(p, bounds, wide)) note("A piece of ground seems to be drawn under it. It shows as a plate on other ground.");
	const loose = specks(p, wide, 3);
	if (loose) note(`${loose === 1 ? "A stray speck hangs" : `${loose} stray specks hang`} beside the drawing.`);
	if (bx * 16 + by * 16 > r - l + 24) note(`It blocks ${bx} × ${by} tiles, ${Math.round((bx + by) * 16)} px across, but the drawing is only ${r - l} px wide.`);
	if (b - t > 200 || r - l > 220) note("It is very big. It will hide a lot of the level.");
	if (card.frames > 1) {
		if (new Set(Array.from({ length: card.frames }, (_, i) => markOf(cutFrame(p, i, wide)))).size === 1) stop("All its pictures are the same, so nothing moves. Take out \"frames\", or draw the others.");
	}
	return out;
}
function cutFrame({ w, h, px }, i, wide) {
	const out = new Uint8Array(wide * h * 4);
	for (let y = 0; y < h; y++) out.set(px.subarray((y * w + i * wide) * 4, (y * w + (i + 1) * wide) * 4), y * wide * 4);
	return {
		w: wide,
		h,
		px: out
	};
}
/** Everything about one package: the description, the picture and how they go together. */
function inspect(stem, text, picture, others = []) {
	const out = [], stop = (t) => out.push({
		text: t,
		stops: true
	});
	let card;
	if (text === void 0) stop("It has no description yet.");
	else {
		let data;
		try {
			data = JSON.parse(text);
		} catch (e) {
			stop(`The description can't be read as JSON. ${e.message}`);
		}
		if (data !== void 0) {
			const read = readCard(data);
			card = read.card;
			read.wrong.forEach(stop);
		}
	}
	if (card && card.id !== stem) stop(`The files are called "${stem}", but the id is "${card.id}". They must be the same.`);
	if (!picture) return stop("There is no picture that can be read."), {
		card,
		remarks: out
	};
	out.push(...look(picture, card));
	const mark = markOf(picture), twin = others.find((o) => o.id !== stem && o.mark === mark), turned = twin ? void 0 : others.find((o) => o.id !== stem && o.mirrored === mark);
	if (twin) out.push({
		text: `It is the same picture as “${twin.name}”.`,
		stops: true
	});
	if (turned) out.push({
		text: `It is “${turned.name}” the other way round. The editor can flip things, so one is enough.`,
		stops: false
	});
	return {
		card,
		remarks: out
	};
}
/** What to send back to whoever drew it. */
function report(all) {
	const bad = all.filter((a) => a.remarks.length);
	return bad.length ? ["Please put these right and send them again, picture and description together. The rules are in ART-RULES.md.", ...bad.map((a) => [`${a.stem}:`, ...a.remarks.map((r) => `- ${r.stops ? "" : "Look at: "}${r.text}`)].join("\n"))].join("\n\n") : "Everything is right.";
}
// art/kit/check-art.mjs
/** Every package in a folder: a picture and a description with the same name, however deep they lie. */
function packagesIn(folder) {
	const found = /* @__PURE__ */ new Map();
	const walk = (dir, deep) => {
		for (const e of readdirSync(dir, { withFileTypes: true })) {
			if (e.name.startsWith(".") || e.name.startsWith("_") || e.isSymbolicLink()) continue;
			if (e.isDirectory()) {
				if (deep < 4) walk(join(dir, e.name), deep + 1);
				continue;
			}
			const m = /^(.+)\.(png|json)$/i.exec(e.name);
			if (!m) continue;
			const key = join(dir, m[1]), it = found.get(key) ?? {
				stem: m[1],
				folder: dir
			};
			it[m[2].toLowerCase()] = join(dir, e.name);
			found.set(key, it);
		}
	};
	walk(folder, 0);
	return [...found.values()].sort((a, b) => a.stem.localeCompare(b.stem));
}
/** Reads and checks packages, with an eye on what the library already has. */
function check(folder, library) {
	const others = [], read = (p) => {
		try {
			return p.png ? decode(readFileSync(p.png)) : void 0;
		} catch {
			return;
		}
	};
	if (library && existsSync(library)) for (const p of packagesIn(library)) {
		const px = read(p);
		if (px) others.push({
			id: p.stem,
			name: p.stem,
			mark: markOf(px),
			mirrored: markOf(px, true)
		});
	}
	const seen = /* @__PURE__ */ new Set();
	return packagesIn(folder).map((p) => {
		const px = read(p), { card, remarks } = inspect(p.stem, p.json ? readFileSync(p.json, "utf8") : void 0, px, others);
		if (seen.has(p.stem)) remarks.push({
			text: "Two packages have this name.",
			stops: true
		});
		seen.add(p.stem);
		if (px && !others.some((o) => o.id === p.stem)) others.push({
			id: p.stem,
			name: card?.name ?? p.stem,
			mark: markOf(px),
			mirrored: markOf(px, true)
		});
		return {
			...p,
			card,
			remarks,
			px
		};
	});
}
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
	const here = dirname(realpathSync(process.argv[1])), folders = process.argv.slice(2).length ? process.argv.slice(2) : [join(here, "inbox")];
	let all = [];
	for (const f of folders) {
		if (!existsSync(f) || !statSync(f).isDirectory()) {
			console.error(`There is no folder ${f}.`);
			process.exit(2);
		}
		all = all.concat(check(f, join(here, "library")));
	}
	if (!all.length) {
		console.log(`Nothing to check in ${folders.map((f) => basename(f)).join(", ")}.`);
		process.exit(0);
	}
	const bad = all.filter((a) => a.remarks.some((r) => r.stops)).length;
	console.log(`${report(all)}\n\n${all.length - bad} of ${all.length} can go into the library.`);
	process.exit(bad ? 1 : 0);
}
export { boundsOf, cardText, check, decode, inspect, markOf, matchColours, packagesIn, readCard, report };
