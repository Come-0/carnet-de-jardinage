// Géométrie du plan : les formes et les petits calculs qui les manipulent.
// Toutes les longueurs sont en mètres. Le coin en haut à gauche du jardin
// est le point (0, 0) ; x va vers la droite, y vers le bas (comme en SVG).
//
// Ce fichier ne parle ni à la base ni à l'écran : ce sont des fonctions
// « pures », qui calculent un résultat à partir de leurs paramètres, sans rien
// modifier d'autre. Elles sont faciles à relire et à tester une par une.

// Un rectangle : coin haut-gauche (x, y), largeur w, hauteur h
export type RectShape = { type: 'rect'; x: number; y: number; w: number; h: number };
// Un cercle : centre (x, y), rayon r
export type CircleShape = { type: 'circle'; x: number; y: number; r: number };
// Un polygone : des points reliés dans l'ordre, le dernier revenant au premier
// (une zone tracée point par point, en L par exemple)
export type PolygonShape = { type: 'polygon'; points: Point[] };

// Une forme est l'une des trois. Le champ `type` permet de savoir laquelle :
// après un `if (shape.type === 'circle')`, TypeScript sait que shape a un r.
// C'est ce que la base range dans les colonnes `shape` (en jsonb).
export type Shape = RectShape | CircleShape | PolygonShape;

// Un point du plan
export type Point = { x: number; y: number };

// Le pas de la grille d'aimantation : 10 cm
export const SNAP = 0.1;

// Arrondit une longueur au pas le plus proche (1,23 → 1,2).
// Le `Number(… .toFixed(2))` efface les erreurs d'arrondi des nombres à virgule
// (sinon 0,1 × 3 donne 0,30000000000000004).
export function snap(value: number): number {
	return Number((Math.round(value / SNAP) * SNAP).toFixed(2));
}

// Arrondit au millimètre, juste pour effacer les erreurs d'arrondi des calculs,
// sans déplacer la forme (contrairement à snap)
export function tidy(value: number): number {
	return Number(value.toFixed(3));
}

// Garde une valeur entre un minimum et un maximum
export function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

// Le rectangle entre deux points (les deux coins opposés), dans n'importe quel ordre
export function rectFromPoints(a: Point, b: Point): RectShape {
	return {
		type: 'rect',
		x: Math.min(a.x, b.x),
		y: Math.min(a.y, b.y),
		w: tidy(Math.abs(b.x - a.x)),
		h: tidy(Math.abs(b.y - a.y))
	};
}

// La distance entre deux points (Math.hypot : racine de dx² + dy², Pythagore)
export function distance(a: Point, b: Point): number {
	return Math.hypot(b.x - a.x, b.y - a.y);
}

// Le cercle de centre `center` qui passe par `edge` (10 cm de rayon au minimum)
export function circleFromPoints(center: Point, edge: Point): CircleShape {
	return { type: 'circle', x: center.x, y: center.y, r: Math.max(SNAP, snap(distance(center, edge))) };
}

// Une forme décalée de (dx, dy). `...shape` recopie tous les champs, puis on
// remplace x et y : la forme d'origine n'est pas modifiée.
export function translate(shape: Shape, dx: number, dy: number): Shape {
	if (shape.type === 'polygon') {
		// Un polygone : on décale chacun de ses points
		return { type: 'polygon', points: shape.points.map((p) => ({ x: tidy(p.x + dx), y: tidy(p.y + dy) })) };
	}
	return { ...shape, x: tidy(shape.x + dx), y: tidy(shape.y + dy) };
}

// Le rectangle qui entoure une forme (pour un cercle : le carré autour)
export function bounds(shape: Shape): RectShape {
	if (shape.type === 'rect') return shape;
	if (shape.type === 'polygon') {
		// Les plus petits et plus grands x et y de tous les points.
		// `...xs` « étale » la liste : Math.min(...[3, 1, 2]) = Math.min(3, 1, 2)
		const xs = shape.points.map((p) => p.x);
		const ys = shape.points.map((p) => p.y);
		const x = Math.min(...xs);
		const y = Math.min(...ys);
		return { type: 'rect', x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
	}
	return { type: 'rect', x: shape.x - shape.r, y: shape.y - shape.r, w: 2 * shape.r, h: 2 * shape.r };
}

// Le centre d'une forme (pour un polygone : le centre du rectangle qui l'entoure)
export function center(shape: Shape): Point {
	if (shape.type === 'circle') return { x: shape.x, y: shape.y };
	const box = bounds(shape);
	return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

// Le point est-il dans le polygone ? On part du point vers la droite, à
// l'horizontale, et on compte les côtés traversés : un nombre impair veut dire
// qu'on était dedans (on sort une fois), un nombre pair qu'on était dehors.
function insidePolygon(points: Point[], point: Point): boolean {
	let inside = false;
	// j est le point précédent de i (pour i = 0, c'est le dernier point)
	for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
		const a = points[i];
		const b = points[j];
		const crossesHeight = a.y > point.y !== b.y > point.y; // le côté passe à la hauteur du point
		if (crossesHeight && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
			inside = !inside;
		}
	}
	return inside;
}

// Le point est-il dans la forme ?
export function contains(shape: Shape, point: Point): boolean {
	if (shape.type === 'circle') return distance(point, shape) <= shape.r;
	if (shape.type === 'polygon') return insidePolygon(shape.points, point);
	return (
		point.x >= shape.x &&
		point.x <= shape.x + shape.w &&
		point.y >= shape.y &&
		point.y <= shape.y + shape.h
	);
}

// Rogne un rectangle pour qu'il reste dans `limits` (une plantation ne déborde
// pas de son emplacement). Renvoie null s'il n'en reste rien.
export function clampRect(rect: RectShape, limits: RectShape): RectShape | null {
	const x1 = clamp(rect.x, limits.x, limits.x + limits.w);
	const y1 = clamp(rect.y, limits.y, limits.y + limits.h);
	const x2 = clamp(rect.x + rect.w, limits.x, limits.x + limits.w);
	const y2 = clamp(rect.y + rect.h, limits.y, limits.y + limits.h);
	if (x2 - x1 < SNAP || y2 - y1 < SNAP) return null;
	return rectFromPoints({ x: x1, y: y1 }, { x: x2, y: y2 });
}

// --- Plantations : position relative à leur emplacement ---
//
// La forme d'une plantation est rangée par rapport au coin haut-gauche de son
// emplacement, pas par rapport au jardin. Ainsi, quand on déplace un carré ou un
// pot sur le plan, ses plantations le suivent sans rien recalculer dans la base.

// Position sur le plan (absolue) → position dans l'emplacement (relative)
export function toRelative(shape: Shape, locationShape: Shape): Shape {
	const corner = bounds(locationShape);
	return translate(shape, -corner.x, -corner.y);
}

// Position dans l'emplacement (relative) → position sur le plan (absolue)
export function toAbsolute(shape: Shape, locationShape: Shape): Shape {
	const corner = bounds(locationShape);
	return translate(shape, corner.x, corner.y);
}

// --- Poignées de redimensionnement ---

// Une poignée : où elle est, et le point qui reste fixe quand on la tire
// (le coin opposé d'un rectangle ; null pour un cercle, dont le centre reste fixe)
export type Handle = { point: Point; anchor: Point | null };

export function handlesOf(shape: Shape): Handle[] {
	// Un polygone se modifie par ses sommets (voir midpoints plus bas), pas par des coins
	if (shape.type === 'polygon') return [];
	if (shape.type === 'circle') {
		return [{ point: { x: shape.x + shape.r, y: shape.y }, anchor: null }]; // sur le bord droit
	}
	const { x, y, w, h } = shape; // on sort les quatre champs de l'objet
	const corners = [
		{ x, y }, // haut-gauche
		{ x: x + w, y }, // haut-droite
		{ x: x + w, y: y + h }, // bas-droite
		{ x, y: y + h } // bas-gauche
	];
	// Le coin opposé du coin i est le coin i + 2 (le % 4 revient à 0 après 3)
	return corners.map((corner, i) => ({ point: corner, anchor: corners[(i + 2) % 4] }));
}

// --- Polygones : contour du jardin et zones tracées point par point ---

// Le format attendu par l'attribut SVG points : « x1,y1 x2,y2 x3,y3 »
export function toSvgPoints(points: Point[]): string {
	return points.map((p) => `${p.x},${p.y}`).join(' ');
}

// Le milieu de chaque côté (le dernier côté relie le dernier point au premier)
export function midpoints(points: Point[]): Point[] {
	return points.map((p, i) => {
		const next = points[(i + 1) % points.length];
		return { x: tidy((p.x + next.x) / 2), y: tidy((p.y + next.y) / 2) };
	});
}

// Le point d'un segment [a, b] le plus proche de p (pour aimanter un sommet sur un bord).
// t mesure où l'on est sur le segment : 0 en a, 1 en b ; on le garde entre les deux.
export function closestOnSegment(a: Point, b: Point, p: Point): Point {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const lengthSquared = dx * dx + dy * dy;
	if (lengthSquared === 0) return a;
	const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared, 0, 1);
	return { x: a.x + t * dx, y: a.y + t * dy };
}

// Les sommets d'une forme (rectangle : ses 4 coins ; cercle : aucun)
export function cornersOf(shape: Shape): Point[] {
	if (shape.type === 'polygon') return shape.points;
	if (shape.type === 'circle') return [];
	const { x, y, w, h } = shape;
	return [
		{ x, y },
		{ x: x + w, y },
		{ x: x + w, y: y + h },
		{ x, y: y + h }
	];
}

// Les côtés d'une ligne brisée : le milieu et la longueur de chacun.
// closed = true : on ajoute le côté qui revient du dernier point au premier.
export function sides(points: Point[], closed: boolean): { middle: Point; length: number }[] {
	const count = closed ? points.length : points.length - 1;
	const result: { middle: Point; length: number }[] = [];
	for (let i = 0; i < count; i++) {
		const a = points[i];
		const b = points[(i + 1) % points.length];
		result.push({ middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, length: distance(a, b) });
	}
	return result;
}

// --- Texte ---

// La taille de police qui fait tenir un texte dans une largeur donnée, sans
// dépasser maxSize. On estime la largeur d'un caractère à 0,55 fois la taille
// de la police : c'est approximatif, mais suffisant pour des noms courts.
export function fitFont(text: string, maxWidth: number, maxSize: number): number {
	return Math.min(maxSize, maxWidth / (Math.max(text.length, 1) * 0.55));
}

// ================================================================
// Le plan « dessiné à la main »
// ================================================================

// Un contour tracé comme au stylo : chaque côté est découpé en petits morceaux
// (tous les `step` mètres) et légèrement ondulé, d'au plus `amplitude` mètres.
// L'ondulation suit une courbe douce (des sinus) : un trait qui tremble un peu,
// pas des zigzags. Les coins ne bougent pas. Elle est « déterministe » : le même
// contour donne toujours le même dessin (pas de hasard qui change à chaque affichage).
export function sketchyPolygon(points: Point[], amplitude: number, step = 0.25): Point[] {
	const result: Point[] = [];
	points.forEach((a, i) => {
		const b = points[(i + 1) % points.length]; // le point suivant (le dernier rejoint le premier)
		const length = distance(a, b);
		if (length === 0) return;
		// La direction perpendiculaire au côté (de longueur 1)
		const nx = -(b.y - a.y) / length;
		const ny = (b.x - a.x) / length;
		// Deux « poids » propres à ce côté, entre -1 et 1, toujours les mêmes
		const w1 = Math.sin((i + 1) * 12.9898);
		const w2 = Math.sin((i + 1) * 4.1414 + 1.3);
		const count = Math.max(1, Math.round(length / step));
		for (let j = 0; j < count; j++) {
			const t = j / count; // de 0 (en a) à presque 1 (juste avant b)
			// sin(π t) vaut 0 aux deux bouts : les coins restent en place
			const wobble = amplitude * (w1 * Math.sin(Math.PI * t) + 0.5 * w2 * Math.sin(2 * Math.PI * t));
			result.push({ x: a.x + (b.x - a.x) * t + nx * wobble, y: a.y + (b.y - a.y) * t + ny * wobble });
		}
	});
	return result;
}

// La barre d'échelle : la plus grande longueur « ronde » (10 cm, 20 cm, 50 cm,
// 1 m, 2 m, 5 m…) qui tient en `maxPx` pixels avec le zoom actuel.
export function niceScale(pixelsPerMeter: number, maxPx = 90): { meters: number; px: number; text: string } {
	const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
	let meters = steps[0];
	for (const s of steps) if (s * pixelsPerMeter <= maxPx) meters = s;
	const text = meters < 1 ? `${Math.round(meters * 100)} cm` : `${meters} m`;
	return { meters, px: meters * pixelsPerMeter, text };
}

// La taille d'un texte écrit à la main (police Caveat, plus étroite) pour qu'il
// tienne dans maxWidth : chaque lettre fait environ 0,42 fois la taille de la police.
export const HAND_CHAR_WIDTH = 0.42;
export function fitHand(text: string, maxWidth: number, maxSize: number): number {
	return Math.min(maxSize, maxWidth / (Math.max(text.length, 1) * HAND_CHAR_WIDTH));
}

// N'importe quelle forme (rectangle, rond, polygone) tracée « à la main », pour
// qu'elle aille avec le contour du jardin. Le tremblement est proportionné à la
// taille de la forme (1,2 % de sa plus grande dimension, 2,5 cm au plus) : discret
// sur un pot de 30 cm comme sur un carré de 2 m.
// Le résultat est toujours un polygone (une suite de points rapprochés).
export function sketchyShape(shape: Shape): Shape {
	if (shape.type === 'circle') {
		// Un rond un peu irrégulier : le rayon varie doucement autour du cercle.
		// Les décalages (phase) dépendent de la position : chaque rond a son tracé,
		// toujours le même.
		const phase1 = Math.sin(shape.x * 12.9898 + shape.y * 78.233) * Math.PI;
		const phase2 = Math.sin(shape.x * 4.1414 + shape.y * 3.7) * Math.PI;
		const count = 32;
		const points: Point[] = [];
		for (let k = 0; k < count; k++) {
			const angle = (2 * Math.PI * k) / count;
			const r = shape.r * (1 + 0.02 * Math.sin(2 * angle + phase1) + 0.012 * Math.sin(3 * angle + phase2));
			points.push({ x: shape.x + r * Math.cos(angle), y: shape.y + r * Math.sin(angle) });
		}
		return { type: 'polygon', points };
	}
	const corners =
		shape.type === 'rect'
			? [
					{ x: shape.x, y: shape.y },
					{ x: shape.x + shape.w, y: shape.y },
					{ x: shape.x + shape.w, y: shape.y + shape.h },
					{ x: shape.x, y: shape.y + shape.h }
				]
			: shape.points;
	const box = bounds(shape);
	const size = Math.max(box.w, box.h);
	return {
		type: 'polygon',
		points: sketchyPolygon(corners, Math.min(0.025, size * 0.012), Math.max(0.03, Math.min(0.25, size / 10)))
	};
}

// ================================================================
// Où écrire le nom d'une zone ?
// ================================================================
// Une zone peut avoir n'importe quelle forme (un triangle, un L…) : son coin
// en haut à gauche peut très bien tomber dans la zone voisine. On cherche donc,
// DANS la zone, les endroits où un texte de w × h tient en entier.
//
// La méthode : on pose une grille de points sur le rectangle qui entoure la zone.
// Pour chaque point, on regarde si le rectangle du texte, centré sur ce point,
// est dedans (on teste 15 points de ce rectangle : coins, milieux des côtés…).
// Puis on mesure « l'air » autour : la plus grande marge qu'on peut ajouter
// autour du texte en restant dans la zone. Plus il y a d'air, plus le nom est
// au cœur de la zone, donc sans ambiguïté sur la zone qu'il désigne.
//
// `inside` dit si un point est dans la région (par exemple : dans la zone ET dans le jardin).
// Renvoie les places possibles, la meilleure d'abord.
export function labelSpots(
	inside: (x: number, y: number) => boolean, // deux nombres plutôt qu'un objet : plus rapide
	area: RectShape,
	w: number,
	h: number,
	steps = 12,
	limit = 12 // combien de places renvoyer au plus (Infinity : toutes)
): { point: Point; room: number }[] {
	// Le rectangle du texte agrandi de `pad` tout autour tient-il dans la région ?
	const fits = (c: Point, pad: number) => {
		const halfW = w / 2 + pad;
		const halfH = h / 2 + pad;
		for (const fx of [-1, -0.5, 0, 0.5, 1]) {
			for (const fy of [-1, 0, 1]) {
				if (!inside(c.x + fx * halfW, c.y + fy * halfH)) return false;
			}
		}
		return true;
	};
	const pads = [0.3, 0.6, 1, 1.5, 2.5, 4].map((k) => k * h); // les marges essayées
	const middle = { x: area.x + area.w / 2, y: area.y + area.h / 2 };
	const spots: { point: Point; room: number; away: number }[] = [];
	for (let i = 0; i < steps; i++) {
		for (let j = 0; j < steps; j++) {
			const point = { x: area.x + ((i + 0.5) / steps) * area.w, y: area.y + ((j + 0.5) / steps) * area.h };
			if (!fits(point, 0)) continue; // le texte ne tient même pas : on passe
			let room = 0;
			for (const pad of pads) {
				if (!fits(point, pad)) break;
				room = pad;
			}
			spots.push({ point, room, away: distance(point, middle) });
		}
	}
	// Le plus d'air d'abord ; à air égal, le plus près du milieu de la zone
	spots.sort((a, b) => b.room - a.room || a.away - b.away);
	return spots.slice(0, limit).map(({ point, room }) => ({ point, room }));
}

// Une « carte » de la région, pour répondre très vite à « ce point est-il dedans ? ».
// Tester un point dans un polygone demande de parcourir tous ses côtés ; labelSpots
// pose des milliers de ces questions. On découpe donc une fois pour toutes le
// rectangle `area` en n × n petites cases, et on note pour chacune si elle est
// entièrement dedans (ses quatre coins le sont). Ensuite, une question ne coûte
// plus qu'une lecture dans un tableau. Prudente : une case à cheval sur le bord
// compte comme dehors.
export function insideMap(inside: (p: Point) => boolean, area: RectShape, n = 48): (x: number, y: number) => boolean {
	const cellW = area.w / n;
	const cellH = area.h / n;
	// Les coins des cases : (n + 1) × (n + 1) points, testés une seule fois chacun
	const corner: boolean[] = [];
	for (let j = 0; j <= n; j++) {
		for (let i = 0; i <= n; i++) {
			corner.push(inside({ x: area.x + i * cellW, y: area.y + j * cellH }));
		}
	}
	// Uint8Array : un tableau de petits nombres (0 ou 1 ici), compact et rapide
	const cells = new Uint8Array(n * n);
	for (let j = 0; j < n; j++) {
		for (let i = 0; i < n; i++) {
			const k = j * (n + 1) + i; // le coin en haut à gauche de la case (i, j)
			cells[j * n + i] = corner[k] && corner[k + 1] && corner[k + n + 1] && corner[k + n + 2] ? 1 : 0;
		}
	}
	// La question prend deux nombres (x, y) plutôt qu'un objet { x, y } : elle est
	// posée des milliers de fois, et créer autant d'objets ralentirait tout
	return (x: number, y: number) => {
		const i = Math.floor((x - area.x) / cellW);
		const j = Math.floor((y - area.y) / cellH);
		if (i < 0 || j < 0 || i >= n || j >= n) return false; // hors du rectangle
		return cells[j * n + i] === 1;
	};
}
