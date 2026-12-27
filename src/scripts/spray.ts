// Borrifada em WebGL: névoa + partículas que formam os textos e as fitas das notas.
// Toda a trajetória é calculada no vertex shader; a CPU só envia progresso e tempo.

export interface Point {
	x: number;
	y: number;
}

export interface SprayFrame {
	progress: number;
	time: number;
	nozzle: Point;
	mist: number;
}

/** kind: 0 título, 1 fita, 2 jato, 3 poeira, 4 texto pequeno */
const STRIDE = 13;

const VERTEX = `
precision highp float;
attribute vec2 aPos;
attribute vec4 aSeed;
attribute vec3 aColor;
attribute vec4 aMeta; // kind, início, duração, tamanho
uniform vec2 uRes;
uniform vec2 uNozzle;
uniform float uDpr, uP, uTime, uLen, uMist, uAim;
varying vec3 vColor;
varying float vAlpha, vShape, vRot;

void main() {
	float kind = aMeta.x;
	float size = aMeta.w;
	float alpha = 0.0;
	vec2 p = aPos;
	vShape = 0.0;
	vRot = aSeed.y * 12.566 + uTime * (aSeed.z - 0.5) * 0.8 + uP * 5.0;

	if (kind < 0.5 || kind > 3.5) {
		float t = clamp((uP - aMeta.y) / aMeta.z, 0.0, 1.0);
		float e = 1.0 - pow(1.0 - t, 3.0);
		float ang = uAim + (aSeed.x - 0.5) * 0.9;
		vec2 c1 = uNozzle + vec2(cos(ang), sin(ang)) * uLen * (0.22 + 0.3 * aSeed.y);
		vec2 c2 = aPos + vec2(-0.16, (aSeed.z - 0.5) * 0.42) * uLen;
		float k = 1.0 - e;
		p = k * k * k * uNozzle + 3.0 * k * k * e * c1 + 3.0 * k * e * e * c2 + e * e * e * aPos;
		p += vec2(sin(uTime * 0.9 + aSeed.w * 40.0 + e * 7.0), cos(uTime * 0.8 + aSeed.y * 40.0 + e * 6.0)) * (k * 16.0 + 0.45);
		float rest = kind < 0.5 ? 0.8 : 0.16;
		float twinkle = 0.75 + 0.25 * sin(uTime * 1.6 + aSeed.w * 60.0);
		alpha = smoothstep(0.0, 0.1, t) * mix(0.6, rest, smoothstep(0.8, 1.0, e)) * twinkle;
	} else if (kind < 1.5) {
		float u = aSeed.x;
		float head = (uP - aMeta.y) / aMeta.z * 1.15;
		float line = smoothstep(0.5, 0.66, u);
		float env = sin(3.1416 * clamp(u / 0.64, 0.0, 1.0)) * uLen * 0.045 * (1.0 - line);
		float off = sin(u * 9.0 + aSeed.y * 6.283 + uTime * 0.45 + uP * 5.0) * env;
		p = aPos + aSeed.zw * (off + (fract(aSeed.y * 97.0 + u * 531.0) - 0.5) * 1.4);
		alpha = (1.0 - smoothstep(head - 0.14, head, u)) * mix(0.62, 0.7, line) * smoothstep(0.0, 0.08, u);
		alpha *= 0.7 + 0.3 * sin(uTime * 1.2 + u * 80.0);
		alpha *= 1.0 - smoothstep(0.86, 1.0, u);
	} else if (kind < 2.5) {
		float life = fract(aSeed.x + (uTime * 0.16 + uP * 3.0) * (0.6 + aSeed.w * 0.7));
		float spread = (aSeed.y + aSeed.z - 1.0);
		float ang = uAim + spread * 0.62;
		float dist = uLen * pow(life, 0.62) * (0.45 + 0.75 * aSeed.w);
		p = uNozzle + vec2(cos(ang), sin(ang)) * dist;
		p.y += life * life * uLen * 0.1;
		p += vec2(sin(life * 9.0 + aSeed.y * 30.0), cos(life * 8.0 + aSeed.z * 30.0)) * life * uLen * 0.022;
		alpha = uMist * smoothstep(0.0, 0.03, life) * pow(1.0 - life, 1.15);
		size *= 0.7 + life * 0.9;
		// Uma pequena parte do jato vira pétala ou cristal.
		if (aSeed.w > 0.985) { vShape = 1.0; size *= 5.0; alpha *= 0.8; }
		else if (aSeed.w > 0.968) { vShape = 2.0; size *= 4.0; }
	} else {
		p = aPos + vec2(sin(uTime * 0.12 + aSeed.x * 20.0), cos(uTime * 0.1 + aSeed.y * 20.0)) * 14.0;
		p.x -= uP * 60.0 * aSeed.z;
		alpha = smoothstep(0.25, 0.6, uP) * (0.12 + 0.3 * aSeed.z) * (0.6 + 0.4 * sin(uTime * 0.7 + aSeed.w * 30.0));
	}

	vColor = aColor;
	vAlpha = alpha;
	gl_PointSize = alpha <= 0.002 ? 0.0 : max(1.0, size * uDpr);
	gl_Position = alpha <= 0.002
		? vec4(2.0, 2.0, 0.0, 1.0)
		: vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec3 vColor;
varying float vAlpha, vShape, vRot;

void main() {
	vec2 q = gl_PointCoord * 2.0 - 1.0;
	float a;
	if (vShape < 0.5) {
		a = 1.0 - smoothstep(0.35, 1.0, length(q));
	} else {
		float c = cos(vRot), s = sin(vRot);
		q = mat2(c, -s, s, c) * q;
		if (vShape < 1.5) {
			float w = 0.42 * (1.0 - q.x * 0.35);
			float d = length(vec2(q.x, q.y / w));
			a = (1.0 - smoothstep(0.7, 1.0, d)) * (0.35 + 0.65 * smoothstep(-1.0, 1.0, q.x));
		} else {
			float d = abs(q.x) + abs(q.y) * 2.1;
			a = (1.0 - smoothstep(0.85, 1.0, d)) * (q.y > 0.0 ? 0.45 : 1.0);
		}
	}
	a *= vAlpha;
	gl_FragColor = vec4(vColor * a, a);
}`;

const FOG_VERTEX = `
attribute vec2 aQuad;
void main() { gl_Position = vec4(aQuad, 0.0, 1.0); }`;

const FOG_FRAGMENT = `
precision highp float;
uniform vec2 uRes, uNozzle;
uniform float uDpr, uP, uTime, uLen, uMist, uAim;

float hash(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
	float v = 0.0, a = 0.5;
	for (int i = 0; i < 4; i++) {
		v += a * noise(p);
		p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.03;
		a *= 0.5;
	}
	return v;
}

void main() {
	vec2 px = vec2(gl_FragCoord.x / uDpr, uRes.y - gl_FragCoord.y / uDpr) - uNozzle;
	float c = cos(uAim), s = sin(uAim);
	vec2 q = vec2(c * px.x + s * px.y, -s * px.x + c * px.y) / uLen;
	if (q.x < 0.0 || uMist < 0.01) { gl_FragColor = vec4(0.0); return; }

	float flow = uTime * 0.05 + uP * 0.9;
	vec2 st = vec2(q.x * 3.2 - flow * 2.0, q.y * 5.0);
	float warp = fbm(st + flow * 0.4);
	float n = fbm(st + vec2(warp * 1.8, warp * 1.4 - flow * 0.3));

	float width = 0.008 + q.x * 0.42;
	float cone = exp(-pow(q.y / width, 2.0) * 1.6);
	float body = smoothstep(0.26, 0.74, n) * cone;
	float jet = exp(-q.x * 6.5) * cone * 0.8;
	float fade = smoothstep(0.0, 0.015, q.x) * exp(-q.x * 1.35);
	float d = (body * 1.15 * fade + jet * smoothstep(0.0, 0.015, q.x)) * uMist;

	vec3 color = mix(vec3(0.42, 0.2, 0.86), vec3(0.72, 0.3, 0.78), warp);
	color = mix(color, vec3(0.93, 0.86, 1.0), jet);
	d = clamp(d, 0.0, 0.8);
	gl_FragColor = vec4(color * d, d);
}`;

function program(gl: WebGLRenderingContext, vertex: string, fragment: string) {
	const prog = gl.createProgram()!;
	for (const [type, source] of [
		[gl.VERTEX_SHADER, vertex],
		[gl.FRAGMENT_SHADER, fragment],
	] as const) {
		const shader = gl.createShader(type)!;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
			throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
		}
		gl.attachShader(prog, shader);
	}
	gl.linkProgram(prog);
	return prog;
}

const rgb = (hex: string) =>
	[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

// Mais claros que o preenchimento do título, para cintilar sobre ele.
const GLITTER = ['#f4ebff', '#dcc4ff', '#c79bff', '#e58cf5', '#9a5bff'].map(rgb);
const VIOLETS = ['#7d3cff', '#9a5bff', '#b98aff', '#d9c2ff', '#c24fe0'].map(rgb);

/** Pontos cobertos pelas letras de um elemento, na cor de cada trecho, relativos a `origin`. */
function sampleText(el: HTMLElement, origin: DOMRect) {
	const box = el.getBoundingClientRect();
	const scale = 2;
	const canvas = document.createElement('canvas');
	canvas.width = Math.ceil(box.width * scale);
	canvas.height = Math.ceil(box.height * scale);
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	ctx.scale(scale, scale);

	// Letra por letra, na posição real do layout: respeita quebras de linha e espaçamento.
	const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	const range = document.createRange();
	while (walker.nextNode()) {
		const node = walker.currentNode as Text;
		const style = getComputedStyle(node.parentElement!);
		ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		ctx.fillStyle = style.color;
		const ascent = ctx.measureText('H').fontBoundingBoxAscent;
		for (let i = 0; i < node.data.length; i++) {
			if (!node.data[i].trim()) continue;
			range.setStart(node, i);
			range.setEnd(node, i + 1);
			const r = range.getBoundingClientRect();
			const char = style.textTransform === 'uppercase' ? node.data[i].toUpperCase() : node.data[i];
			ctx.fillText(char, r.left - box.left, r.top - box.top + ascent);
		}
	}

	const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
	const points: { x: number; y: number; color: [number, number, number] }[] = [];
	for (let i = 0; i < data.length; i += 4) {
		if (data[i + 3] < 110) continue;
		const n = i / 4;
		points.push({
			x: box.left - origin.left + (n % canvas.width) / scale,
			y: box.top - origin.top + Math.floor(n / canvas.width) / scale,
			color: [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255],
		});
	}
	return points;
}

export interface SprayTargets {
	title: HTMLElement;
	texts: { el: HTMLElement; start: number }[];
	ribbons: { el: HTMLElement; start: number; colors: string[] }[];
	nozzle: Point;
}

export function createSpray(canvas: HTMLCanvasElement) {
	const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
	if (!gl) return null;

	const points = program(gl, VERTEX, FRAGMENT);
	const fog = program(gl, FOG_VERTEX, FOG_FRAGMENT);
	const buffer = gl.createBuffer();
	const quad = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, quad);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
	gl.enable(gl.BLEND);
	gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

	const names = ['uRes', 'uNozzle', 'uDpr', 'uP', 'uTime', 'uLen', 'uMist', 'uAim'];
	const locate = (prog: WebGLProgram) =>
		Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)]));
	const uniforms = new Map([
		[points, locate(points)],
		[fog, locate(fog)],
	]);
	const attributes = (
		[
			['aPos', 2],
			['aSeed', 4],
			['aColor', 3],
			['aMeta', 4],
		] as const
	).map(([name, count]) => [gl.getAttribLocation(points, name), count] as const);
	const aQuad = gl.getAttribLocation(fog, 'aQuad');

	let count = 0;
	let width = 0;
	let height = 0;
	let dpr = 1;
	let length = 1;
	let aim = 0;

	/** Recalcula os destinos das partículas a partir do layout atual. */
	function build(targets: SprayTargets) {
		const box = canvas.getBoundingClientRect();
		width = box.width;
		height = box.height;
		dpr = Math.min(devicePixelRatio || 1, 1.5);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);

		const portrait = height > width;
		const { nozzle } = targets;
		length = portrait ? height * 0.62 : width * 0.62;
		aim = portrait ? 0.62 : 0.3;
		const density = portrait ? 0.5 : 1;
		const rand = Math.random;
		const out: number[] = [];
		const add = (
			x: number,
			y: number,
			seed: [number, number, number, number],
			color: [number, number, number],
			kind: number,
			start: number,
			duration: number,
			size: number,
		) => out.push(x, y, ...seed, ...color, kind, start, duration, size);
		const seed = () => [rand(), rand(), rand(), rand()] as [number, number, number, number];

		const title = sampleText(targets.title, box);
		const titleBox = targets.title.getBoundingClientRect();
		const titleLeft = titleBox.left - box.left;
		for (let i = 0; title.length && i < 20000 * density; i++) {
			const pt = pick(title);
			const across = (pt.x - titleLeft) / titleBox.width;
			// Alguns grãos não assentam: as letras continuam evaporando pela borda.
			const loose = rand() < 0.2 ? Math.pow(rand(), 2.2) * titleBox.height * 0.8 : 0;
			const turn = -rand() * 2.2 + 0.4;
			add(
				pt.x + Math.cos(turn) * loose,
				pt.y + Math.sin(turn) * loose,
				seed(),
				pick(loose ? VIOLETS : GLITTER),
				0,
				0.3 + across * 0.12 + rand() * 0.06,
				0.18,
				1.1 + Math.pow(rand(), 8) * 4.5,
			);
		}

		for (const { el, start } of targets.texts) {
			const text = sampleText(el, box);
			const amount = Math.min(text.length, 2600) * density;
			for (let i = 0; i < amount; i++) {
				const pt = pick(text);
				add(pt.x, pt.y, seed(), pt.color, 4, start + rand() * 0.07, 0.17, 1.1 + rand() * 0.8);
			}
		}

		// Cada fita desce do borrifador e termina como a linha sob a sua família de notas.
		for (const { el, start, colors } of targets.ribbons) {
			const row = el.getBoundingClientRect();
			const y0 = row.bottom - box.top;
			// Em telas altas a fita contorna o texto pela direita e a linha corre para a esquerda.
			const end = { x: (portrait ? row.right : row.left) - box.left, y: y0 };
			const far = (portrait ? row.left : row.right) - box.left;
			const c1 = portrait
				? { x: width * 0.98, y: nozzle.y + height * 0.02 }
				: { x: nozzle.x + width * 0.17, y: nozzle.y + height * 0.05 };
			const c2 = portrait
				? { x: width * 1.14, y: y0 - height * 0.03 }
				: { x: end.x - width * 0.1, y: y0 - height * 0.03 };
			const palette = colors.map(rgb);
			const strands = 9;
			for (let i = 0; i < 9000 * density; i++) {
				const u = rand();
				let x, y, nx = 0, ny = 1;
				if (u < 0.64) {
					const t = u / 0.64;
					const k = 1 - t;
					x = k * k * k * nozzle.x + 3 * k * k * t * c1.x + 3 * k * t * t * c2.x + t * t * t * end.x;
					y = k * k * k * nozzle.y + 3 * k * k * t * c1.y + 3 * k * t * t * c2.y + t * t * t * end.y;
					const dx = k * k * (c1.x - nozzle.x) + 2 * k * t * (c2.x - c1.x) + t * t * (end.x - c2.x);
					const dy = k * k * (c1.y - nozzle.y) + 2 * k * t * (c2.y - c1.y) + t * t * (end.y - c2.y);
					const d = Math.hypot(dx, dy) || 1;
					nx = -dy / d;
					ny = dx / d;
				} else {
					x = end.x + ((u - 0.64) / 0.36) * (far - end.x);
					y = end.y;
				}
				const strand = Math.floor(rand() * strands);
				const color = palette[strand % palette.length];
				add(x, y, [u, strand / strands / 1.6, nx, ny], color, 1, start, 0.26, 1.3 + Math.pow(rand(), 5) * 2.8);
			}
		}

		const accents = [...VIOLETS, ...VIOLETS, ...targets.ribbons.flatMap((r) => r.colors.map(rgb))];
		for (let i = 0; i < 15000 * density; i++) add(0, 0, seed(), pick(accents), 2, 0, 0, 1.5 + Math.pow(rand(), 5) * 3.6);
		for (let i = 0; i < 260 * density; i++) {
			add(rand() * width, rand() * height, seed(), pick(accents), 3, 0, 0, 1 + rand() * 1.8);
		}

		count = out.length / STRIDE;
		gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
		gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array(out), gl!.STATIC_DRAW);
	}

	function use(prog: WebGLProgram, frame: SprayFrame) {
		const u = uniforms.get(prog)!;
		gl!.useProgram(prog);
		gl!.uniform2f(u.uRes, width, height);
		gl!.uniform2f(u.uNozzle, frame.nozzle.x, frame.nozzle.y);
		gl!.uniform1f(u.uDpr, dpr);
		gl!.uniform1f(u.uP, frame.progress);
		gl!.uniform1f(u.uTime, frame.time);
		gl!.uniform1f(u.uLen, length);
		gl!.uniform1f(u.uMist, frame.mist);
		gl!.uniform1f(u.uAim, aim);
	}

	function render(frame: SprayFrame) {
		gl!.viewport(0, 0, canvas.width, canvas.height);
		gl!.clearColor(0, 0, 0, 0);
		gl!.clear(gl!.COLOR_BUFFER_BIT);
		if (!count || frame.progress < 0.25) return;

		for (const [location] of attributes) gl!.disableVertexAttribArray(location);
		use(fog, frame);
		gl!.bindBuffer(gl!.ARRAY_BUFFER, quad);
		gl!.enableVertexAttribArray(aQuad);
		gl!.vertexAttribPointer(aQuad, 2, gl!.FLOAT, false, 0, 0);
		gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
		gl!.disableVertexAttribArray(aQuad);

		use(points, frame);
		gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
		let offset = 0;
		for (const [location, size] of attributes) {
			gl!.enableVertexAttribArray(location);
			gl!.vertexAttribPointer(location, size, gl!.FLOAT, false, STRIDE * 4, offset * 4);
			offset += size;
		}
		gl!.drawArrays(gl!.POINTS, 0, count);
	}

	return { build, render };
}
