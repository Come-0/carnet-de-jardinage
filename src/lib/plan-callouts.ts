// Les photos « en légende » autour d'un bac : quand on touche un bac sur le plan,
// le plan zoome dessus et range de part et d'autre une petite carte par plante
// (sa photo et son nom, comme un polaroïd), reliée à la plante par un trait.
// Ce fichier ne fait que les calculs de place, en mètres ; GardenPlan dessine.
import type { Point } from './plan-geometry.ts';

export type Box = { x: number; y: number; w: number; h: number };

// Ce qu'on veut légender : une plante, son nom, sa position, sa photo éventuelle
export type CalloutTarget = { id: string; label: string; target: Point; photo?: string };

// Une carte placée : coin haut gauche (x, y), côté du carré photo (size), et
// le point du bord de la carte d'où part le trait vers la plante (anchor)
export type Callout = CalloutTarget & { x: number; y: number; size: number; anchor: Point };

// Hauteur d'une carte par rapport à sa largeur : la photo carrée, et en dessous
// une bande pour le nom, comme un polaroïd
export const CARD_RATIO = 1.25;

export function layoutCallouts(box: Box, targets: CalloutTarget[]): { callouts: Callout[]; view: Box } {
	// La taille des cartes suit celle du bac (entre 30 cm et 1,5 m sur le plan)
	const size = Math.min(1.5, Math.max(0.3, Math.max(box.w, box.h) * 0.55));
	const gap = size * 0.4; // l'espace entre le bac et les cartes
	const cardH = size * CARD_RATIO;
	const step = cardH + size * 0.15; // d'une carte à la suivante, dans une colonne

	// Les plantes de gauche vont dans la colonne de gauche, les autres à droite :
	// on trie de gauche à droite, puis on coupe en deux (une seule : à droite)
	const sorted = [...targets].sort((a, b) => a.target.x - b.target.x);
	const half = Math.floor(sorted.length / 2);
	const columns = { left: sorted.slice(0, half), right: sorted.slice(half) };

	const callouts: Callout[] = [];
	for (const side of ['left', 'right'] as const) {
		// De haut en bas dans l'ordre des plantes : les traits ne se croisent pas
		const list = columns[side].sort((a, b) => a.target.y - b.target.y);
		const total = list.length * step - size * 0.15;
		const top = box.y + box.h / 2 - total / 2; // colonne centrée sur le bac
		const x = side === 'left' ? box.x - gap - size : box.x + box.w + gap;
		list.forEach((t, i) => {
			const y = top + i * step;
			callouts.push({
				...t,
				x,
				y,
				size,
				// Le milieu du bord de la carte tourné vers le bac
				anchor: { x: side === 'left' ? x + size : x, y: y + size / 2 }
			});
		});
	}

	// La vue qui contient le bac et toutes les cartes, avec un peu d'air
	let minX = box.x;
	let minY = box.y;
	let maxX = box.x + box.w;
	let maxY = box.y + box.h;
	for (const c of callouts) {
		minX = Math.min(minX, c.x);
		minY = Math.min(minY, c.y);
		maxX = Math.max(maxX, c.x + c.size);
		maxY = Math.max(maxY, c.y + cardH);
	}
	const pad = size * 0.3;
	return {
		callouts,
		view: { x: minX - pad, y: minY - pad, w: maxX - minX + 2 * pad, h: maxY - minY + 2 * pad }
	};
}
