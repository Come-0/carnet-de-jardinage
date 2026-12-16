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

// Une forme est l'une OU l'autre. Le champ `type` permet de savoir laquelle :
// après un `if (shape.type === 'circle')`, TypeScript sait que shape a un r.
// C'est ce que la base range dans les colonnes `shape` (en jsonb).
export type Shape = RectShape | CircleShape;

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
	return { ...shape, x: tidy(shape.x + dx), y: tidy(shape.y + dy) };
}

// Le rectangle qui entoure une forme (pour un cercle : le carré autour)
export function bounds(shape: Shape): RectShape {
	if (shape.type === 'rect') return shape;
	return { type: 'rect', x: shape.x - shape.r, y: shape.y - shape.r, w: 2 * shape.r, h: 2 * shape.r };
}

// Le centre d'une forme
export function center(shape: Shape): Point {
	if (shape.type === 'circle') return { x: shape.x, y: shape.y };
	return { x: shape.x + shape.w / 2, y: shape.y + shape.h / 2 };
}

// Le point est-il dans la forme ?
export function contains(shape: Shape, point: Point): boolean {
	if (shape.type === 'circle') return distance(point, shape) <= shape.r;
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

// --- Contour du jardin (un polygone : une liste de points reliés dans l'ordre) ---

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

// --- Texte ---

// La taille de police qui fait tenir un texte dans une largeur donnée, sans
// dépasser maxSize. On estime la largeur d'un caractère à 0,55 fois la taille
// de la police : c'est approximatif, mais suffisant pour des noms courts.
export function fitFont(text: string, maxWidth: number, maxSize: number): number {
	return Math.min(maxSize, maxWidth / (Math.max(text.length, 1) * 0.55));
}
