export type Keys = [progress: number, value: number][];

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);

/** Valor de uma trilha de keyframes no progresso p, com suavização entre os pontos. */
export function at(keys: Keys, p: number) {
	if (p <= keys[0][0]) return keys[0][1];
	for (let i = 1; i < keys.length; i++) {
		const [p1, v1] = keys[i];
		if (p <= p1) {
			const [p0, v0] = keys[i - 1];
			return mix(v0, v1, smooth((p - p0) / (p1 - p0)));
		}
	}
	return keys[keys.length - 1][1];
}
