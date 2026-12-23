<!--
	Le dessin du plan, en SVG.

	SVG est un format de dessin que le navigateur sait afficher : on y décrit des
	formes (<rect>, <circle>, <polygon>, <line>, <text>) avec leurs coordonnées,
	comme on écrirait du HTML. Svelte peut donc le produire avec {#each} et {#if}.

	Le « viewBox » choisit la partie du dessin affichée, en coordonnées du dessin :
	ici, 1 unité = 1 mètre. Zoomer, c'est simplement montrer un viewBox plus petit.

	Ce composant ne parle pas à la base : il dessine ce qu'on lui donne et prévient
	la page de ce qui se passe (une forme touchée, tracée, un point du contour…).

	Les gestes :
	- partout : deux doigts pincent pour zoomer et glissent pour déplacer la vue ;
	  à la souris, Ctrl + molette zoome et le clic molette déplace la vue ;
	- consultation : toucher une forme la sélectionne ; si l'on a zoomé, glisser
	  déplace la vue ;
	- édition : le bouton « Déplacer la vue » fait glisser la vue au lieu de dessiner ;
	- édition : glisser trace une forme pour l'élément choisi ; dans sa forme, on la
	  déplace ; sur une poignée blanche, on la redimensionne ;
	- polygone (contour du jardin, zone tracée point par point) : chaque clic pose
	  un sommet ; ensuite, les poignées déplacent les sommets et les petits ronds
	  au milieu des côtés en ajoutent.
	En édition, les longueurs s'affichent en rouge pendant qu'on trace.
-->
<script lang="ts">
	import {
		snap,
		clamp,
		rectFromPoints,
		circleFromPoints,
		translate,
		contains,
		center,
		bounds,
		distance,
		handlesOf,
		toSvgPoints,
		midpoints,
		toAbsolute,
		sides,
		tidy,
		closestOnSegment,
		cornersOf,
		rotatedRectFromPoints,
		isRotated,
		sketchyPolygon,
		sketchyShape,
		niceScale,
		fitHand,
		labelSpots,
		insideMap,
		HAND_CHAR_WIDTH,
		SNAP,
		type Shape,
		type Point
	} from '#lib/plan-geometry.ts';
	import {
		sameItem,
		isIndoor,
		plantingShapeOnPlan,
		gardenGround,
		GARDEN_ORIGIN,
		type PlanZone,
		type PlanLocation,
		type PlanPlanting,
		type PlanItem
	} from '#lib/data/plan.ts';
	import type { PlantingStatus } from '#lib/data/plantings.ts';
	import { isDangerous } from '#lib/data/catalog.ts';
	import { layoutCallouts, CARD_RATIO, type CalloutTarget } from '#lib/plan-callouts.ts';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { formatNumber } from '#lib/format.ts';

	type Props = {
		width: number; // largeur du cadre en mètres
		length: number; // longueur en mètres
		outline?: Point[] | null; // contour du jardin (null = tout le cadre)
		zones: PlanZone[];
		locations: PlanLocation[];
		plantings: PlanPlanting[];
		selected?: PlanItem | null; // l'élément mis en évidence, et à tracer en édition
		editing?: boolean; // mode édition
		drawAs?: 'rect' | 'circle' | 'polygon'; // forme tracée (en glissant, ou point par point)
		// En édition, ce qu'un simple clic pose à l'endroit cliqué (null : rien).
		// C'est une fonction : la page décide (un pied, un pot, un bac à ses dimensions…)
		clickShape?: ((point: Point) => Shape) | null;
		focus?: Shape | null; // la vue se centre sur cette forme (null : tout le jardin)
		polygonDraft?: Point[] | null; // polygone en cours de tracé, point par point
		photos?: Record<string, string>; // la dernière photo de chaque plantation (id → adresse)
		north?: number | null; // direction du nord en degrés (0 = en haut) ; null : pas de flèche
		// Toucher un bac (ou une de ses plantes) zoome dessus et range les photos
		// de ses plantes autour (seulement sur la page Jardin, pas dans les formulaires)
		callouts?: boolean;
		// L'adresse de la fiche d'une plante : si elle est donnée, le nom sous la
		// photo d'une plante devient un lien (le toucher ouvre la fiche). Les noms
		// écrits sur le plan, eux, restent de simples étiquettes : moins chargé,
		// et pas de risque d'ouvrir une fiche en voulant toucher la plante.
		plantHref?: (plantingId: string) => string;
		onselect?: (item: PlanItem | null) => void; // une forme touchée (consultation)
		ondraw?: (shape: Shape) => void; // une forme tracée, déplacée ou redimensionnée
		onpoint?: (point: Point) => void; // un clic pendant le tracé d'un polygone
		onpolygon?: (points: Point[]) => void; // les sommets modifiés avec les poignées
	};
	// `= valeur` : la valeur par défaut quand la page ne fournit pas ce paramètre
	let {
		width,
		length,
		outline = null,
		zones,
		locations,
		plantings,
		selected = null,
		editing = false,
		drawAs = 'rect',
		clickShape = null,
		focus = null,
		polygonDraft = null,
		photos = {},
		north = null,
		callouts = false,
		plantHref,
		onselect,
		ondraw,
		onpoint,
		onpolygon
	}: Props = $props();

	// Un identifiant unique pour ce plan (sert au découpage de la grille, plus bas)
	const uid = $props.id();

	// ================================================================
	// La vue : quelle partie du jardin est affichée (le viewBox)
	// ================================================================
	type View = { x: number; y: number; w: number; h: number };

	const margin = $derived(Math.max(width, length) * 0.03); // petite marge autour du cadre
	// Tout le jardin
	const fullView = $derived<View>({
		x: -margin,
		y: -margin,
		w: width + 2 * margin,
		h: length + 2 * margin
	});

	// La vue autour d'une forme, avec de l'air autour ; tout le jardin si pas de forme
	function viewAround(shape: Shape | null): View {
		if (!shape) return fullView;
		const box = bounds(shape);
		const pad = Math.max(box.w, box.h) * 0.4 + 0.3;
		return { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad };
	}

	// La vue actuelle. C'est un $derived qu'on a le droit de modifier : il vaut
	// viewAround(focus), on le change en zoomant ou en glissant, et il revient à
	// viewAround(focus) dès que la page donne un autre `focus`.
	let view = $derived(viewAround(focus));
	const zoomed = $derived(view.w < fullView.w * 0.99);

	// Taille du dessin à l'écran, en pixels (bind:clientWidth plus bas la tient à jour)
	let boxWidth = $state(0);
	let boxHeight = $state(0);
	// Combien de pixels d'écran pour un mètre, avec le zoom actuel
	const scale = $derived(boxWidth > 0 ? Math.min(boxWidth / view.w, boxHeight / view.h) : 40);
	// n pixels d'écran, exprimés en mètres : pour que textes et poignées gardent
	// la même taille à l'écran quel que soit le zoom
	function px(n: number): number {
		return n / scale;
	}

	// Zoomer (facteur > 1) ou dézoomer (< 1) en gardant le point `around` immobile
	function zoomBy(factor: number, around?: Point) {
		const target = around ?? { x: view.x + view.w / 2, y: view.y + view.h / 2 };
		const w = view.w / factor;
		if (w >= fullView.w) {
			view = fullView; // plus loin que tout le jardin : on montre tout le jardin
			return;
		}
		if (w < 0.6) return; // assez près : 60 cm de large au minimum
		view = {
			x: target.x - (target.x - view.x) / factor,
			y: target.y - (target.y - view.y) / factor,
			w,
			h: view.h / factor
		};
	}

	// Les boutons + et − zooment sur l'élément en cours d'édition s'il est placé
	function zoomButton(factor: number) {
		zoomBy(factor, editing && currentShape ? center(currentShape) : undefined);
	}

	// ================================================================
	// Ce qui est visible
	// ================================================================
	const placedZones = $derived(zones.filter((zone) => zone.shape && zone.exposure !== 'indoor'));
	const placedLocations = $derived(
		locations.filter((location) => location.shape && !isIndoor(location, zones))
	);
	// Les hachures de chaque sorte d'emplacement : couleur du fond et du trait
	const hatches = [
		// (des variables CSS, qui changent en mode sombre : voir app.css)
		{ kind: 'raised_bed', paper: 'var(--hatch-bed)', line: 'var(--hatch-bed-line)' }, // bac : bois, kraft
		{ kind: 'pot', paper: 'var(--hatch-pot)', line: 'var(--hatch-pot-line)' }, // pot : terre cuite
		{ kind: 'ground', paper: 'var(--hatch-ground)', line: 'var(--hatch-ground-line)' }, // coin de pleine terre
		{ kind: 'other', paper: 'var(--hatch-other)', line: 'var(--hatch-other-line)' }
	];

	// La pleine terre de tout le jardin : c'est le terrain lui-même (pas de forme à elle)
	const ground = $derived(gardenGround(locations));

	// Les plantations à dessiner. Celles qui n'ont pas de forme propre occupent tout
	// leur emplacement : on les regroupe en UNE forme par emplacement, avec un nom
	// par ligne, sinon leurs noms se superposeraient au milieu du bac.
	type PlantingDrawing = {
		key: string; // identifiant unique pour {#each}
		locationId: string;
		ids: string[]; // les plantations représentées
		shape: Shape; // position absolue sur le plan
		status: PlantingStatus;
		labels: string[]; // les noms complets (espèce et variété), un par plante
		species: string[]; // les noms courts (l'espèce seule)
		toxic: boolean; // au moins une plante toxique ou irritante : un petit ⚠
		item: PlanItem; // ce qu'un toucher sélectionne
	};
	const plantingDrawings = $derived.by(() => {
		const result: PlantingDrawing[] = [];
		for (const location of placedLocations) {
			const here = plantings.filter((planting) => planting.location_id === location.id);
			const whole = here.filter((planting) => !planting.shape);
			if (whole.length > 0) {
				result.push({
					key: `tout-${location.id}`,
					locationId: location.id,
					ids: whole.map((planting) => planting.id),
					shape: location.shape!,
					// .some : « au moins une » ; en vert plein si l'une est en place
					status: whole.some((planting) => planting.status === 'active') ? 'active' : 'planned',
					labels: whole.map((planting) => planting.label),
					species: whole.map((planting) => planting.species),
					toxic: whole.some((planting) => isDangerous(planting.toxicity)),
					// Une seule plantation : on la sélectionne ; plusieurs : l'emplacement, qui les liste
					item:
						whole.length === 1
							? { kind: 'plantings', id: whole[0].id }
							: { kind: 'locations', id: location.id }
				});
			}
			for (const planting of here.filter((planting) => planting.shape)) {
				result.push({
					key: planting.id,
					locationId: location.id,
					ids: [planting.id],
					shape: toAbsolute(planting.shape!, location.shape!),
					status: planting.status,
					labels: [planting.label],
					species: [planting.species],
					toxic: isDangerous(planting.toxicity),
					item: { kind: 'plantings', id: planting.id }
				});
			}
		}
		// Les plantations du sol du jardin qui ont une place précise (repère : le coin du jardin)
		if (ground) {
			for (const planting of plantings.filter((p) => p.location_id === ground!.id && p.shape)) {
				result.push({
					key: planting.id,
					locationId: ground.id,
					ids: [planting.id],
					shape: toAbsolute(planting.shape!, GARDEN_ORIGIN),
					status: planting.status,
					labels: [planting.label],
					species: [planting.species],
					toxic: isDangerous(planting.toxicity),
					item: { kind: 'plantings', id: planting.id }
				});
			}
		}
		return result;
	});

	// L'ordre de dessin des plantations : les plus grandes d'abord, les petites
	// par-dessus. En SVG, ce qui est dessiné en dernier est au-dessus, et c'est
	// aussi lui qui reçoit le toucher : sans ce tri, un petit pied de pleine terre
	// sous un grand rang de petits pois ne pouvait pas être sélectionné.
	const drawOrder = $derived(
		[...plantingDrawings].sort((a, b) => {
			const boxA = bounds(a.shape);
			const boxB = bounds(b.shape);
			return boxB.w * boxB.h - boxA.w * boxA.h;
		})
	);

	// Une photo n'apparaît dans une plantation que si celle-ci fait au moins
	// 56 pixels à l'écran : de loin, le plan reste lisible ; en zoomant, les photos viennent
	function showsPhoto(shape: Shape): boolean {
		const box = bounds(shape);
		return Math.max(box.w, box.h) * scale >= 56;
	}

	// ================================================================
	// Les photos autour d'un bac
	// ================================================================
	// Le bac « légendé » : celui qu'on a touché, ou celui de la plante touchée.
	// Pas en édition, pas pour la pleine terre (le terrain entier), ni pour un bac vide.
	const calloutLocation = $derived.by((): PlanLocation | null => {
		if (!callouts || editing || !selected) return null;
		let locationId: string | null = null;
		if (selected.kind === 'locations') locationId = selected.id;
		if (selected.kind === 'plantings') {
			locationId = plantings.find((p) => p.id === selected.id)?.location_id ?? null;
		}
		const location = placedLocations.find((l) => l.id === locationId);
		if (!location || location.covers_garden) return null;
		return plantings.some((p) => p.location_id === location.id) ? location : null;
	});

	// Une plante de pleine terre touchée (avec une place précise) : sa carte à elle seule
	const calloutGround = $derived.by((): PlanPlanting | null => {
		if (!callouts || editing || selected?.kind !== 'plantings' || calloutLocation) return null;
		const planting = plantings.find((p) => p.id === selected.id);
		const location = locations.find((l) => l.id === planting?.location_id);
		return planting?.shape && location?.covers_garden ? planting : null;
	});

	// Les cartes : une par plante du bac (8 au plus), pointant vers son milieu ;
	// une plante sans forme propre occupe tout le bac : elle pointe vers le milieu du bac
	const calloutData = $derived.by(() => {
		if (calloutGround) {
			// Une plante de pleine terre : on raisonne sur un carré d'au moins 1,2 m
			// autour d'elle, pour que la carte ait une taille lisible
			const shape = toAbsolute(calloutGround.shape!, GARDEN_ORIGIN);
			const middle = center(shape);
			const box = bounds(shape);
			const side = Math.max(1.2, box.w, box.h);
			return layoutCallouts({ x: middle.x - side / 2, y: middle.y - side / 2, w: side, h: side }, [
				{ id: calloutGround.id, label: calloutGround.label, target: middle, photo: photos[calloutGround.id] }
			]);
		}
		if (!calloutLocation?.shape) return null;
		const bac = calloutLocation.shape;
		const targets: CalloutTarget[] = plantings
			.filter((p) => p.location_id === calloutLocation.id)
			.slice(0, 8)
			.map((p) => ({
				id: p.id,
				label: p.label,
				target: center(p.shape ? toAbsolute(p.shape, bac) : bac),
				photo: photos[p.id]
			}));
		return layoutCallouts(bounds(bac), targets);
	});

	// Quand un nouveau bac est légendé, la vue se cadre sur lui et ses cartes.
	// calloutKey ne change que si l'on passe à un AUTRE bac : toucher une autre
	// plante du même bac ne recadre pas. untrack : lire sans créer de dépendance.
	const calloutKey = $derived(calloutLocation?.id ?? (calloutGround ? `plante-${calloutGround.id}` : null));
	$effect(() => {
		if (!calloutKey) return;
		untrack(() => {
			if (calloutData) view = calloutData.view;
		});
	});

	// ================================================================
	// Les noms, écrits à la main, sans chevauchement
	// ================================================================
	// Chaque nom candidat est une « étiquette » (un ou plusieurs morceaux de texte),
	// avec une ou plusieurs PLACES possibles, la meilleure d'abord (par exemple :
	// au-dessus du bac, sinon en dessous). On pose les étiquettes une par une, par
	// ordre d'importance ; chacune prend la première de ses places qui est visible
	// en entier et ne touche aucun nom déjà posé. Si aucune ne convient, le nom
	// n'est pas affiché. De loin, il en reste peu ; en zoomant, la place grandit
	// et les noms apparaissent.
	type Label = {
		key: string;
		x: number;
		y: number; // la ligne de base du texte
		size: number;
		text: string;
		anchor: 'start' | 'middle' | 'end'; // x = début du texte, son milieu, ou sa fin
		cls: string;
		href?: string; // le nom d'une plante : l'adresse de sa fiche
	};
	type Box = { x: number; y: number; w: number; h: number };
	type Candidate = { priority: number; area: number; options: Label[][] };

	// Le rectangle occupé par un texte, en mètres
	function boxOf(label: Label): Box {
		const w = label.text.length * label.size * HAND_CHAR_WIDTH;
		const x = label.anchor === 'middle' ? label.x - w / 2 : label.anchor === 'end' ? label.x - w : label.x;
		return { x, y: label.y - label.size * 0.8, w, h: label.size };
	}
	// Deux rectangles se touchent-ils (en gardant un écart `gap` entre eux) ?
	function overlaps(a: Box, b: Box, gap = 0): boolean {
		return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
	}

	// Le point est-il dans le jardin (son contour s'il est dessiné, sinon le cadre) ?
	function inGarden(p: Point): boolean {
		if (shownOutline) return contains({ type: 'polygon', points: shownOutline }, p);
		return p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= length;
	}

	// Le niveau de détail des noms de plantes, selon le zoom. zoomFactor vaut 1 quand
	// on voit tout le jardin, 1,5 après un appui sur +, 2,25 après deux appuis…
	//   - tout le jardin : aucun nom de plante, seulement les zones et les emplacements ;
	//   - un peu zoomé (dès 1,2) : le nom court, l'espèce (« Érable ») ;
	//   - plus zoomé (dès 2) : le nom complet, espèce et variété (« Érable Acer palmatum »).
	// En édition (placer une plante), tout est détaillé : on a besoin de savoir qui est qui.
	type PlantDetail = 'none' | 'species' | 'full';
	const zoomFactor = $derived(fullView.w / view.w);
	const plantDetail = $derived<PlantDetail>(
		editing || zoomFactor >= 2 ? 'full' : zoomFactor >= 1.2 ? 'species' : 'none'
	);

	// L'attribut SVG transform d'un rectangle tourné : rotate(angle, centre x, centre y)
	// le fait tourner autour de son centre. undefined : pas d'attribut du tout.
	function rectTransform(shape: { x: number; y: number; w: number; h: number; angle?: number }) {
		if (!shape.angle) return undefined;
		return `rotate(${shape.angle} ${shape.x + shape.w / 2} ${shape.y + shape.h / 2})`;
	}

	// --- La mémoire des places de noms de zone ---
	// Chercher les places (labelSpots) demande des milliers de petits calculs. Les
	// refaire à chaque mouvement du doigt rendait le déplacement saccadé (250 ms par
	// mouvement sur un téléphone lent, contre 35 ms sans). Or ces places ne dépendent
	// que de la zone et de la taille du texte, pas de l'endroit qu'on regarde : on les
	// calcule une fois et on les garde dans une Map (clé : zone + taille).
	// La Map est remplacée par une neuve (donc vidée) quand les zones ou le contour
	// changent : $derived.by la recrée dès que placedZones ou shownOutline bouge.
	// (Une Map ordinaire, pas un $state : la remplir ne redessine rien.)
	type Spot = { point: Point; room: number };
	const spotMemory = $derived.by(() => {
		void placedZones; // « void » : lire la valeur sans s'en servir, juste pour la dépendance
		void shownOutline;
		return {
			spots: new Map<string, Spot[]>(), // zone + taille → ses places
			maps: new Map<string, (x: number, y: number) => boolean>() // zone → sa carte (voir insideMap)
		};
	});
	// Les places d'un nom de zone pour une taille de texte donnée (en mètres).
	// Pendant un déplacement, la taille ne change pas : la mémoire sert à chaque image.
	// Pendant un pincement, elle change à chaque image : on recherche, mais grâce à la
	// carte de la zone, c'est rapide.
	function zoneSpots(zone: PlanZone, size: number): Spot[] {
		const key = `${zone.id}|${size.toFixed(4)}`;
		let spots = spotMemory.spots.get(key);
		if (!spots) {
			// Un long pincement remplirait la mémoire de tailles passées : on la vide de temps en temps
			if (spotMemory.spots.size > 200) spotMemory.spots.clear();
			// La carte de la zone (dans la zone ET dans le jardin), faite une seule fois.
			// Pendant un pincement, chaque nouvelle taille ne coûte plus que des lectures
			// dans cette carte. L'écran, lui, est vérifié au moment de poser (inView).
			let inside = spotMemory.maps.get(zone.id);
			if (!inside) {
				inside = insideMap((p) => contains(zone.shape!, p) && inGarden(p), bounds(zone.shape!));
				spotMemory.maps.set(zone.id, inside);
			}
			const w = zone.name.length * size * HAND_CHAR_WIDTH;
			spots = labelSpots(inside, bounds(zone.shape!), w, size, 12, Infinity);
			spotMemory.spots.set(key, spots);
		}
		return spots;
	}

	const labels = $derived.by(() => {
		const minSize = px(13); // en dessous, l'écriture manuscrite devient illisible
		const candidates: Candidate[] = [];
		// Visible en entier : rien ne dépasse du bord de l'écran
		const inView = (b: Box) =>
			b.x >= view.x && b.x + b.w <= view.x + view.w && b.y >= view.y && b.y + b.h <= view.y + view.h;

		// --- Les bacs et pots : leur nom au-dessus, ou en dessous s'il n'y a pas la place
		// (un bac collé au haut du jardin : au-dessus, le nom sortirait du plan)
		for (const location of placedLocations) {
			if (location.covers_garden || hidden({ kind: 'locations', id: location.id })) continue;
			const box = bounds(location.shape!);
			const size = fitHand(location.name, box.w * 1.6, px(19));
			if (size < minSize) continue;
			const base = { key: `l-${location.id}`, x: box.x + box.w / 2, size, text: location.name, anchor: 'middle' as const, cls: 'location-label' };
			candidates.push({
				priority: sameItem({ kind: 'locations', id: location.id }, selected) ? 1 : 2,
				area: box.w * box.h,
				options: [
					[{ ...base, y: box.y - size * 0.3 }], // au-dessus
					[{ ...base, y: box.y + box.h + size * 0.95 }] // en dessous
				]
			});
		}

		// --- Les plantes
		for (const drawing of plantingDrawings) {
			if (hidden(drawing.item) || hidden({ kind: 'locations', id: drawing.locationId })) continue;
			// Les cartes donnent déjà les noms
			if (drawing.locationId === calloutLocation?.id || drawing.ids.includes(calloutGround?.id ?? '')) continue;
			const box = bounds(drawing.shape);
			const isSelected = selected?.kind === 'plantings' && drawing.ids.includes(selected.id);
			const priority = isSelected ? 1 : drawing.status === 'active' ? 3 : 4;
			// Quels noms écrire à ce niveau de zoom ? La plante touchée garde toujours
			// son nom complet ; les autres suivent plantDetail. new Set(...) retire les
			// doublons (deux pieds de tomates dans un bac : « Tomate » une seule fois).
			const detail: PlantDetail = isSelected ? 'full' : plantDetail;
			if (detail === 'none') continue;
			const names = detail === 'full' ? drawing.labels : [...new Set(drawing.species)];
			if (drawing.shape.type === 'circle' && drawing.ids.length === 1 && drawing.shape.r < px(30)) {
				// Un petit rond (un pied) : son nom à côté, pas dedans. À droite du point,
				// sinon à gauche (près du bord droit de l'écran, par exemple)
				const size = px(19);
				const base = { key: `p-${drawing.key}`, y: drawing.shape.y + px(6), size, text: names[0], cls: 'planting-label' };
				candidates.push({
					priority,
					area: box.w * box.h,
					options: [
						[{ ...base, x: drawing.shape.x + drawing.shape.r + px(4), anchor: 'start' }],
						[{ ...base, x: drawing.shape.x - drawing.shape.r - px(4), anchor: 'end' }]
					]
				});
			} else {
				// Dans la forme : une ligne par plante, assez petit pour tenir en largeur et en hauteur
				const longest = names.reduce((a, b) => (b.length > a.length ? b : a), '');
				const count = names.length;
				const size = Math.min(fitHand(longest, box.w * 0.92, px(19)), (box.h * 0.9) / (count * 1.1));
				if (size < minSize) continue;
				const middle = center(drawing.shape);
				candidates.push({
					priority,
					area: box.w * box.h,
					options: [
						names.map((text, i) => ({
							key: `p-${drawing.key}-${i}`,
							x: middle.x,
							y: middle.y + (i - (count - 1) / 2) * size * 1.1 + size * 0.3,
							size,
							text,
							anchor: 'middle' as const,
							cls: 'planting-label'
						}))
					]
				});
			}
		}

		// --- Les zones : leur nom au cœur de la zone (voir labelSpots), là où il n'y a
		// ni bac, ni plante, ni le nom d'une plante. Les obstacles : les formes posées,
		// et la place préférée des noms ci-dessus.
		const obstacles: Box[] = [
			...placedLocations.filter((l) => !l.covers_garden).map((l) => bounds(l.shape!)),
			...plantingDrawings.map((d) => bounds(d.shape)),
			...candidates.map((c) => c.options[0].map(boxOf)).flat()
		];
		for (const zone of placedZones) {
			if (hidden({ kind: 'zones', id: zone.id })) continue;
			const box = bounds(zone.shape!);
			// Une taille confortable d'abord ; plus petite si la zone est étroite.
			// Les places hors de l'écran seront écartées au moment de poser (inView).
			const biggest = fitHand(zone.name, box.w * 0.9, px(22));
			const clear: Label[][] = [];
			const crowded: Label[][] = [];
			for (const size of [biggest, biggest * 0.8, biggest * 0.65]) {
				// Plus petit seulement s'il manque de bonnes places à la taille au-dessus
				if (size < minSize || clear.length >= 3) break;
				const spots = zoneSpots(zone, size);
				// Assez de choix : 8 bonnes places et 3 de secours par taille. Les places
				// sont rangées de la meilleure à la moins bonne : on s'arrête là, inutile
				// de tester toutes les autres contre tous les obstacles à chaque image.
				let clearHere = 0;
				let crowdedHere = 0;
				for (const spot of spots) {
					if (clearHere >= 8) break;
					const label: Label = {
						key: `z-${zone.id}`,
						x: spot.point.x,
						y: spot.point.y + size * 0.3, // ligne de base : le texte est centré sur le point
						size,
						text: zone.name,
						anchor: 'middle',
						cls: 'zone-label'
					};
					const labelBox = boxOf(label);
					if (!inView(labelBox)) continue; // hors de l'écran : pas la peine
					// Les places sans obstacle d'abord (avec un peu d'air autour : une
					// demi-hauteur de lettre), les autres en dernier recours
					const blocked = obstacles.some((o) => overlaps(labelBox, o, size * 0.5));
					if (!blocked) {
						clear.push([label]);
						clearHere++;
					} else if (crowdedHere < 3) {
						crowded.push([label]);
						crowdedHere++;
					}
				}
			}
			candidates.push({ priority: 0, area: 0, options: [...clear, ...crowded] });
		}

		// Les plus importantes d'abord ; à importance égale, les plus grandes formes
		candidates.sort((a, b) => a.priority - b.priority || b.area - a.area);
		const gap = px(3);
		const placed: Box[] = [];
		// L'échelle, en bas à droite de l'écran, est posée en HTML par-dessus le dessin :
		// on réserve sa place comme si c'était un nom déjà posé. Le coin bas droit de
		// l'écran, en mètres : le milieu de la vue + la moitié de la taille du cadre.
		if (boxWidth > 0) {
			const right = view.x + view.w / 2 + px(boxWidth / 2);
			const bottom = view.y + view.h / 2 + px(boxHeight / 2);
			const w = px(scaleBar.px + 24); // la barre, ses marges et le bord du cadre
			const h = px(46);
			placed.push({ x: right - w, y: bottom - h, w, h });
		}
		const free = (b: Box) => !placed.some((o) => overlaps(b, o, gap));
		const shown: Label[] = [];
		for (const candidate of candidates) {
			// .find : la première place qui convient (undefined s'il n'y en a aucune)
			const option = candidate.options.find((parts) => parts.map(boxOf).every((b) => inView(b) && free(b)));
			if (!option) continue;
			placed.push(...option.map(boxOf));
			shown.push(...option);
		}
		return shown;
	});

	// La barre d'échelle, en bas à droite : une longueur ronde selon le zoom
	const scaleBar = $derived(niceScale(scale));

	// Le contour, tracé comme au stylo (un peu ondulé) ; exact pendant l'édition
	const inkOutline = $derived.by(() => {
		const points = shownOutline ?? [
			{ x: 0, y: 0 },
			{ x: width, y: 0 },
			{ x: width, y: length },
			{ x: 0, y: length }
		];
		return editing ? points : sketchyPolygon(points, Math.max(width, length) * 0.0025);
	});

	// Les bacs, pots et plantes, tracés à la main comme le contour (hors édition :
	// en édition, on garde les formes exactes pour placer et redimensionner au cm)
	function inked(shape: Shape): Shape {
		return editing ? shape : sketchyShape(shape);
	}

	// La flèche du nord : où placer le « N », au bout de l'aiguille (en pixels)
	const northLetter = $derived(
		north === null ? null : { x: 22 + 17 * Math.sin((north * Math.PI) / 180), y: 22 - 17 * Math.cos((north * Math.PI) / 180) }
	);

	// La forme actuelle de l'élément choisi, en position absolue (ou null)
	const selectedShape = $derived.by((): Shape | null => {
		if (!selected) return null;
		if (selected.kind === 'zones') return zones.find((zone) => zone.id === selected.id)?.shape ?? null;
		if (selected.kind === 'locations') {
			return locations.find((location) => location.id === selected.id)?.shape ?? null;
		}
		const planting = plantings.find((planting) => planting.id === selected.id);
		// Sans forme propre, une plantation n'a rien à déplacer : on la trace
		return planting?.shape ? plantingShapeOnPlan(planting, locations) : null;
	});

	// Le polygone dont on modifie les sommets : le contour du jardin s'il est
	// choisi, sinon la forme de l'élément choisi si c'est un polygone
	const editingOutline = $derived(selected?.kind === 'outline');
	const editablePoints = $derived(
		editingOutline ? outline : selectedShape?.type === 'polygon' ? selectedShape.points : null
	);

	// ================================================================
	// Les gestes
	// ================================================================
	let svg = $state<SVGSVGElement>(); // l'élément <svg> lui-même (voir bind:this plus bas)

	// Un geste en cours. Comme pour Shape, le champ `mode` dit de quel geste il s'agit
	// et quels autres champs il possède.
	type Drag =
		| { mode: 'draw'; start: Point } // tracer une nouvelle forme
		| { mode: 'move'; start: Point; original: Shape } // déplacer la forme
		| { mode: 'resize'; anchor: Point | null; original: Shape } // tirer une poignée
		| { mode: 'vertex'; index: number; points: Point[] } // déplacer un sommet d'un polygone
		| { mode: 'pan'; startX: number; startY: number; view0: View; target: EventTarget | null; moved: boolean };
	let drag = $state<Drag | null>(null);
	let draft = $state<Shape | null>(null); // la forme pendant le geste, en pointillés
	let vertexEdit = $state<Point[] | null>(null); // les sommets pendant qu'on en tire un
	let hover = $state<Point | null>(null); // la souris, pendant le tracé d'un polygone

	// La forme à montrer pour l'élément choisi : le brouillon pendant un geste
	const currentShape = $derived(draft ?? selectedShape);
	// Les sommets à montrer avec leurs poignées : ceux qu'on tire, sinon ceux de la base
	const shownPoints = $derived(vertexEdit ?? editablePoints);
	// Le contour à montrer : celui qu'on modifie, sinon celui de la base
	const shownOutline = $derived(editingOutline && vertexEdit ? vertexEdit : outline);

	// Les poignées sont saisissables jusqu'à 14 pixels autour (assez pour un doigt)
	const hitRadius = $derived(px(14));
	// Pas de poignées sur une forme minuscule à l'écran (un pied, vu de loin) :
	// elles la cacheraient, et on la saisirait par erreur au lieu de la déplacer
	function hasHandles(shape: Shape): boolean {
		const box = bounds(shape);
		return Math.max(box.w, box.h) * scale >= 24;
	}

	// Convertit la position du pointeur (en pixels à l'écran) en mètres sur le plan.
	// getScreenCTM() donne la transformation « mètres → pixels » appliquée au dessin ;
	// .inverse() fait le chemin inverse.
	function clientToPlan(clientX: number, clientY: number): Point {
		const matrix = svg!.getScreenCTM()!.inverse();
		const p = new DOMPoint(clientX, clientY).matrixTransform(matrix);
		return { x: p.x, y: p.y };
	}
	function rawPoint(event: PointerEvent | WheelEvent): Point {
		return clientToPlan(event.clientX, event.clientY);
	}

	// --- L'aimant ---
	// Quand on trace une zone ou le contour, un point posé près d'un bord du jardin
	// ou d'une autre zone s'y colle : d'abord sur un sommet (à moins de 12 pixels),
	// sinon sur un côté (à moins de 10 pixels). Les zones se touchent ainsi sans trou.
	type Segment = { a: Point; b: Point };
	// Les côtés d'un polygone fermé : chaque point relié au suivant (le dernier au premier)
	function edgesOf(points: Point[]): Segment[] {
		return points.map((a, i) => ({ a, b: points[(i + 1) % points.length] }));
	}
	const frameCorners = $derived<Point[]>([
		{ x: 0, y: 0 },
		{ x: width, y: 0 },
		{ x: width, y: length },
		{ x: 0, y: length }
	]);
	const magnetSegments = $derived.by((): Segment[] => {
		if (!editing || (selected?.kind !== 'zones' && selected?.kind !== 'outline')) return [];
		// Le bord du jardin : le contour (ou le cadre) ; pour le contour lui-même, le cadre
		const border = selected.kind === 'outline' ? frameCorners : (outline ?? frameCorners);
		const result = edgesOf(border);
		for (const zone of placedZones) {
			if (selected.kind === 'zones' && zone.id === selected.id) continue; // pas sur elle-même
			const corners = cornersOf(zone.shape!);
			if (corners.length > 0) result.push(...edgesOf(corners));
		}
		return result;
	});
	function magnet(raw: Point): Point | null {
		let best: Point | null = null;
		let bestDistance = px(12);
		for (const { a } of magnetSegments) {
			const d = distance(a, raw);
			if (d < bestDistance) [best, bestDistance] = [a, d];
		}
		if (best) return best;
		bestDistance = px(10);
		for (const { a, b } of magnetSegments) {
			const q = closestOnSegment(a, b, raw);
			const d = distance(q, raw);
			if (d < bestDistance) [best, bestDistance] = [q, d];
		}
		return best;
	}
	// Le point aimanté en ce moment (affiché comme un rond vert), ou null
	let magnetPoint = $state<Point | null>(null);

	// La position du pointeur sur le plan, aimantée (à un bord si useMagnet, sinon
	// à la grille de 10 cm) et gardée dans le cadre
	function pointerToPlan(event: PointerEvent, useMagnet = false): Point {
		const p = rawPoint(event);
		const stuck = useMagnet ? magnet(p) : null;
		magnetPoint = stuck;
		if (stuck) return { x: tidy(clamp(stuck.x, 0, width)), y: tidy(clamp(stuck.y, 0, length)) };
		return { x: snap(clamp(p.x, 0, width)), y: snap(clamp(p.y, 0, length)) };
	}

	// --- Deux doigts ---
	// Les doigts posés sur le plan : identifiant du pointeur → position à l'écran.
	// (Une Map ordinaire, pas un $state : rien à redessiner quand elle change.)
	const touches = new Map<number, { x: number; y: number }>();
	// Le pincement en cours : écart et milieu des doigts au départ, vue et échelle
	// de départ, et le point du plan qui était sous le milieu des doigts
	let pinch: {
		distance: number;
		middle: { x: number; y: number };
		view0: View;
		scale0: number;
		anchor: Point;
	} | null = null;
	let pinched = false; // un pincement a eu lieu : la fin du geste ne plante ni ne sélectionne rien

	// En édition : le doigt ou la souris déplace la vue au lieu de dessiner
	let navigating = $state(false);

	function startPinch() {
		const [a, b] = [...touches.values()];
		// On annule ce que le premier doigt avait commencé (un tracé, un déplacement…)
		drag = null;
		draft = null;
		vertexEdit = null;
		magnetPoint = null;
		pinched = true;
		const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
		pinch = {
			distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
			middle,
			view0: view,
			scale0: scale,
			anchor: clientToPlan(middle.x, middle.y)
		};
	}

	function updatePinch() {
		if (!pinch) return;
		const [a, b] = [...touches.values()];
		const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
		// L'écart des doigts dit le zoom : deux fois plus écartés, deux fois plus près.
		// Borné : pas plus loin que tout le jardin, pas plus près que 60 cm de large.
		const factor = clamp(
			Math.hypot(b.x - a.x, b.y - a.y) / pinch.distance,
			pinch.view0.w / fullView.w,
			pinch.view0.w / 0.6
		);
		const newScale = pinch.scale0 * factor; // pixels par mètre après le zoom
		const { anchor, view0 } = pinch;
		// Le point du plan qui était sous les doigts y reste (zoom autour de lui), et la
		// vue suit le déplacement du milieu des doigts
		view = {
			x: anchor.x - (anchor.x - view0.x) / factor - (middle.x - pinch.middle.x) / newScale,
			y: anchor.y - (anchor.y - view0.y) / factor - (middle.y - pinch.middle.y) / newScale,
			w: view0.w / factor,
			h: view0.h / factor
		};
	}

	// « Capturer » le pointeur : on continue à recevoir ses mouvements même s'il
	// sort du dessin pendant le geste
	function capture(event: PointerEvent) {
		svg!.setPointerCapture(event.pointerId);
	}

	function handlePointerDown(event: PointerEvent) {
		if (event.pointerType === 'touch') {
			touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
			if (touches.size === 2) {
				capture(event);
				startPinch(); // un deuxième doigt : on zoome et on déplace, on ne dessine pas
				return;
			}
			if (touches.size > 2) return;
		}
		// Clic molette (bouton du milieu), ou bouton « Déplacer la vue » : on déplace la vue
		const panOnly = event.button === 1 || (editing && navigating);
		if (!editing || panOnly) {
			// Consultation : un toucher, ou un glissement pour déplacer la vue
			drag = {
				mode: 'pan',
				startX: event.clientX,
				startY: event.clientY,
				view0: view,
				target: panOnly ? null : event.target, // null : un simple toucher ne sélectionne rien
				moved: false
			};
			if (zoomed || panOnly) capture(event);
			if (panOnly) event.preventDefault();
			return;
		}
		event.preventDefault();
		const raw = rawPoint(event); // pour viser les poignées, sans aimantation
		// L'aimant sert aux zones et au contour, sauf quand on les déplace en entier
		const p = pointerToPlan(event, true);

		if (polygonDraft) {
			// Tracé d'un polygone : chaque clic pose un sommet ; cliquer sur le premier ferme
			const first = polygonDraft[0];
			const closing = first && polygonDraft.length >= 3 && distance(first, raw) < hitRadius;
			onpoint?.(closing ? first : p);
			return;
		}
		if (editablePoints) {
			const vertex = editablePoints.findIndex((point) => distance(point, raw) < hitRadius);
			if (vertex >= 0) {
				drag = { mode: 'vertex', index: vertex, points: editablePoints };
				capture(event);
				return;
			}
			// Un milieu de côté : on insère un nouveau sommet juste après le point i
			const middle = midpoints(editablePoints).findIndex((point) => distance(point, raw) < hitRadius);
			if (middle >= 0) {
				const points = [...editablePoints.slice(0, middle + 1), p, ...editablePoints.slice(middle + 1)];
				drag = { mode: 'vertex', index: middle + 1, points };
				vertexEdit = points;
				capture(event);
				return;
			}
		}
		if (editingOutline) return; // le contour ne se déplace pas en entier

		if (!selected) return;
		const current = selectedShape;
		if (current) {
			const handle = hasHandles(current)
				? handlesOf(current).find((h) => distance(h.point, raw) < hitRadius)
				: undefined;
			if (handle) {
				drag = { mode: 'resize', anchor: handle.anchor, original: current };
				capture(event);
				return;
			}
			if (contains(current, raw)) {
				drag = { mode: 'move', start: pointerToPlan(event), original: current };
				capture(event);
				return;
			}
		}
		if (drawAs === 'polygon') return; // un polygone se trace clic par clic (polygonDraft)
		drag = { mode: 'draw', start: p };
		draft = null;
		capture(event);
	}

	function handlePointerMove(event: PointerEvent) {
		if (touches.has(event.pointerId)) touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (pinch) {
			if (touches.size >= 2) updatePinch();
			return;
		}
		if (pinched) return; // le doigt qui reste après un pincement ne fait rien
		if (editing && polygonDraft && !navigating) hover = pointerToPlan(event, true);
		if (!drag) return;
		if (drag.mode === 'pan') {
			const dx = event.clientX - drag.startX;
			const dy = event.clientY - drag.startY;
			if (!drag.moved && Math.hypot(dx, dy) < 8) return; // pas encore un glissement
			drag.moved = true;
			if (!zoomed) return; // sans zoom, le doigt fait défiler la page
			// La vue suit le doigt : on recule de la distance parcourue, convertie en mètres
			view = { ...drag.view0, x: drag.view0.x - dx / scale, y: drag.view0.y - dy / scale };
			return;
		}
		const p = pointerToPlan(event, drag.mode !== 'move');
		if (drag.mode === 'vertex') {
			const index = drag.index;
			vertexEdit = drag.points.map((point, i) => (i === index ? p : point));
			// Une zone : on montre sa forme modifiée (le contour, lui, suit shownOutline)
			if (!editingOutline) draft = { type: 'polygon', points: vertexEdit };
		} else if (drag.mode === 'move') {
			draft = translate(drag.original, p.x - drag.start.x, p.y - drag.start.y);
		} else if (drag.mode === 'resize') {
			if (drag.anchor && isRotated(drag.original)) {
				// Un rectangle tourné garde son angle : on l'agrandit dans son propre repère
				draft = rotatedRectFromPoints(drag.anchor, p, drag.original.angle);
			} else if (drag.anchor) {
				draft = rectFromPoints(drag.anchor, p); // le coin opposé reste fixe
			} else if (drag.original.type === 'circle') {
				draft = circleFromPoints(drag.original, p); // le centre reste fixe
			}
		} else if (drawAs === 'circle') {
			draft = circleFromPoints(drag.start, p); // centre = point de départ
		} else {
			draft = rectFromPoints(drag.start, p); // deux coins opposés
		}
	}

	function handlePointerUp(event: PointerEvent) {
		touches.delete(event.pointerId);
		if (pinch || pinched) {
			// Fin d'un pincement : on attend que tous les doigts soient levés
			if (touches.size < 2) pinch = null;
			if (touches.size === 0) pinched = false;
			return;
		}
		magnetPoint = null;
		if (!drag) return;
		const finished = drag; // le geste qui se termine
		drag = null;

		if (finished.mode === 'pan') {
			if (!finished.moved && finished.target) handleTap(finished.target);
			return;
		}
		if (finished.mode === 'vertex') {
			const points = vertexEdit;
			vertexEdit = null;
			draft = null;
			// JSON.stringify transforme en texte : un moyen simple de comparer deux listes
			if (points && JSON.stringify(points) !== JSON.stringify(editablePoints)) onpolygon?.(points);
			return;
		}

		let result = draft;
		draft = null;
		// Un simple clic, sans glisser : la forme que la page a prévue, s'il y en a une
		if (finished.mode === 'draw' && !result && clickShape) {
			result = clickShape(finished.start);
		}
		// Un rectangle trop fin (moins de 10 cm) ne compte pas
		if (result?.type === 'rect' && (result.w < SNAP || result.h < SNAP)) result = null;
		// Une forme qui n'a pas bougé non plus
		if (result && finished.mode !== 'draw' && JSON.stringify(result) === JSON.stringify(finished.original)) {
			result = null;
		}
		if (result) ondraw?.(result);
	}

	function handlePointerCancel(event: PointerEvent) {
		touches.delete(event.pointerId);
		if (touches.size < 2) pinch = null;
		if (touches.size === 0) pinched = false;
		drag = null;
		draft = null;
		vertexEdit = null;
		magnetPoint = null;
	}

	// Un toucher en consultation : chaque forme porte data-kind et data-id ; closest()
	// remonte depuis l'élément touché jusqu'au premier qui a ces attributs.
	// Toucher le fond désélectionne.
	function handleTap(target: EventTarget | null) {
		// Le nom d'une plante (data-href) : on ouvre directement sa fiche
		const link = (target as Element | null)?.closest('[data-href]');
		if (link) {
			goto(link.getAttribute('data-href')!);
			return;
		}
		const element = (target as Element | null)?.closest('[data-id]');
		if (!element) return onselect?.(null);
		const kind = element.getAttribute('data-kind') as PlanItem['kind'];
		onselect?.({ kind, id: element.getAttribute('data-id')! });
	}

	// Ctrl + molette (ou pincer sur le pavé tactile) : zoom autour de la souris
	function handleWheel(event: WheelEvent) {
		if (!event.ctrlKey) return; // la molette seule fait défiler la page, comme d'habitude
		event.preventDefault();
		zoomBy(event.deltaY < 0 ? 1.25 : 1 / 1.25, rawPoint(event));
	}

	// L'élément choisi est caché pendant qu'on le déplace ou le modifie (son brouillon le remplace)
	function hidden(item: PlanItem): boolean {
		const reshaping =
			drag?.mode === 'move' || drag?.mode === 'resize' || (drag?.mode === 'vertex' && !editingOutline);
		return reshaping && sameItem(item, selected);
	}

	// ================================================================
	// Les longueurs, en édition
	// ================================================================
	// Pendant un tracé : la longueur de chaque côté posé et de celui qui suit la
	// souris ; ensuite, les côtés du polygone choisi, ou les dimensions du
	// rectangle (largeur × hauteur) ou du cercle (diamètre).
	type LengthLabel = { x: number; y: number; text: string };
	const lengthLabels = $derived.by((): LengthLabel[] => {
		if (!editing) return [];
		const meters = (value: number) => `${formatNumber(value)} m`;
		const onSides = (points: Point[], closed: boolean) =>
			sides(points, closed)
				.filter((side) => side.length > 0)
				.map((side) => ({ x: side.middle.x, y: side.middle.y - px(5), text: meters(side.length) }));
		if (polygonDraft) {
			return onSides(hover && polygonDraft.length > 0 ? [...polygonDraft, hover] : polygonDraft, false);
		}
		if (shownPoints) return onSides(shownPoints, true);
		if (!currentShape) return [];
		const box = bounds(currentShape);
		const text =
			currentShape.type === 'circle'
				? `Ø ${meters(currentShape.r * 2)}`
				: `${formatNumber(box.w)} × ${meters(box.h)}`;
		// Sous la forme : au-dessus, il y a déjà le nom de l'emplacement
		return [{ x: box.x + box.w / 2, y: box.y + box.h + px(15), text }];
	});

</script>

<!--
	Un morceau de dessin réutilisable : une forme (rectangle ou cercle) avec ses
	attributs. `cls` est la classe CSS (la couleur), `item` dit à quoi correspond la
	forme, `isSelected` si elle doit être mise en évidence.
-->
{#snippet drawShape(shape: Shape, cls: string, item: PlanItem | null, isSelected: boolean, fill: string | null = null)}
	{#if shape.type === 'circle'}
		<circle
			cx={shape.x}
			cy={shape.y}
			r={shape.r}
			style={fill ? `fill: ${fill}` : undefined}
			class={cls}
			class:selected={isSelected}
			data-kind={item?.kind}
			data-id={item?.id}
		/>
	{:else if shape.type === 'polygon'}
		<polygon
			points={toSvgPoints(shape.points)}
			style={fill ? `fill: ${fill}` : undefined}
			class={cls}
			class:selected={isSelected}
			data-kind={item?.kind}
			data-id={item?.id}
		/>
	{:else}
		<!-- transform : un rectangle tourné l'est autour de son centre (voir rectTransform) -->
		<rect
			x={shape.x}
			y={shape.y}
			width={shape.w}
			height={shape.h}
			transform={rectTransform(shape)}
			style={fill ? `fill: ${fill}` : undefined}
			class={cls}
			class:selected={isSelected}
			data-kind={item?.kind}
			data-id={item?.id}
		/>
	{/if}
{/snippet}

<!-- La forme seule, sans couleur ni attribut : sert de pochoir aux photos -->
{#snippet bare(shape: Shape)}
	{#if shape.type === 'circle'}
		<circle cx={shape.x} cy={shape.y} r={shape.r} />
	{:else if shape.type === 'polygon'}
		<polygon points={toSvgPoints(shape.points)} />
	{:else}
		<rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} transform={rectTransform(shape)} />
	{/if}
{/snippet}

<div class="plan">
	<!-- Les boutons de zoom ; type="button" : ils n'envoient pas le formulaire qui les entoure -->
	<div class="zoom">
		<button type="button" class="secondary" onclick={() => zoomButton(1 / 1.5)} aria-label="Dézoomer">−</button>
		<button type="button" class="secondary" onclick={() => zoomButton(1.5)} aria-label="Zoomer">+</button>
		<button type="button" class="secondary" onclick={() => (view = fullView)} disabled={!zoomed}>Tout voir</button>
		<!-- La flèche du nord, à droite des boutons : hors du dessin, elle ne cache rien -->
		{#if north !== null && northLetter}
			<div class="north" role="img" aria-label="Le nord">
				<!-- L'aiguille tourne de `north` degrés autour du centre (12, 12) -->
				<svg viewBox="0 0 24 24" width="26" height="26" class="needle-box">
					<g transform="rotate({north} 12 12)">
						<path d="M12 3 L15.5 13 L12 11 L8.5 13 Z" class="needle" />
						<path d="M12 21 L15.5 13 L12 11 L8.5 13 Z" class="needle-tail" />
					</g>
				</svg>
				<span class="north-letter" style="left: {northLetter.x}px; top: {northLetter.y}px">N</span>
			</div>
		{/if}
		{#if editing}
			<!-- En édition, choisir entre dessiner (ou planter) et déplacer la vue -->
			<button type="button" class="secondary mode" class:on={navigating} aria-pressed={navigating} onclick={() => (navigating = !navigating)}>
				{navigating ? '✏️ Revenir au placement' : '✋ Déplacer la vue'}
			</button>
		{/if}
	</div>

	<!-- bind:clientWidth et bind:clientHeight tiennent à jour la taille du dessin en pixels -->
	<div class="frame" bind:clientWidth={boxWidth} bind:clientHeight={boxHeight}>
		<!--
			role="img" + aria-label : pour un lecteur d'écran, le plan est une image ;
			son contenu reste lisible en liste sur la page du jardin.
			aspect-ratio garde au dessin les proportions du jardin entier, même zoomé.
		-->
		<svg
			bind:this={svg}
			viewBox="{view.x} {view.y} {view.w} {view.h}"
			style="aspect-ratio: {fullView.w} / {fullView.h}"
			class="drawing"
			class:grab={(zoomed && !editing) || (editing && navigating)}
			class:editing
			role="img"
			aria-label="Plan du jardin"
			onpointerdown={handlePointerDown}
			onpointermove={handlePointerMove}
			onpointerup={handlePointerUp}
			onpointercancel={handlePointerCancel}
			onauxclick={(event) => event.preventDefault()}
			onwheel={handleWheel}
		>
			<!--
				Un « clipPath » est un pochoir : ce qui est dessiné dans <g clip-path=…>
				n'apparaît qu'à l'intérieur de sa forme. Ici, zones et grille s'arrêtent au contour.
			-->
			<defs>
				<clipPath id="contour-{uid}">
					{#if shownOutline}
						<polygon points={toSvgPoints(shownOutline)} />
					{:else}
						<rect x="0" y="0" width={width} height={length} />
					{/if}
				</clipPath>

				<!--
					Le « lavis » des zones, comme une aquarelle : un filtre SVG.
					feTurbulence fabrique un bruit (des taches aléatoires mais fixes),
					feDisplacementMap s'en sert pour faire onduler les bords de la couleur,
					feGaussianBlur les adoucit. Les nombres sont en mètres sur le plan.
				-->
				<filter id="wash-{uid}">
					<feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="7" result="noise" />
					<feDisplacementMap in="SourceGraphic" in2="noise" scale="0.14" xChannelSelector="R" yChannelSelector="G" result="moved" />
					<feGaussianBlur in="moved" stdDeviation="0.025" />
				</filter>

				<!--
					Les hachures des bacs et des pots : un « motif » (pattern) de 12 cm,
					un fond et un trait, répété sur toute la forme et penché à 45°.
				-->
				{#each hatches as hatch (hatch.kind)}
					<pattern
						id="hatch-{uid}-{hatch.kind}"
						patternUnits="userSpaceOnUse"
						width="0.12"
						height="0.12"
						patternTransform="rotate(45)"
					>
						<!-- style= et non fill= : seul le CSS comprend var(--…) -->
						<rect width="0.12" height="0.12" style="fill: {hatch.paper}" class="hatch" />
						<line x1="0" y1="0" x2="0" y2="0.12" style="stroke: {hatch.line}" stroke-width="0.03" class="hatch" />
					</pattern>
				{/each}
			</defs>

			<!-- Le terrain. S'il existe une « pleine terre de tout le jardin », toucher le
			     terrain la sélectionne (data-kind / data-id, comme les autres formes) -->
			{#if shownOutline}
				<polygon
					points={toSvgPoints(shownOutline)}
					class="ground"
					data-kind={ground ? 'locations' : undefined}
					data-id={ground?.id}
				/>
			{:else}
				<rect
					x="0"
					y="0"
					{width}
					height={length}
					class="ground"
					data-kind={ground ? 'locations' : undefined}
					data-id={ground?.id}
				/>
			{/if}

			<!--
				Les zones, découpées au contour. En consultation, elles sont peintes au
				lavis (filtre) ; en édition, nettes, avec la grille d'un mètre pour tracer.
			-->
			<g clip-path="url(#contour-{uid})">
				<g filter={editing ? undefined : `url(#wash-${uid})`}>
					{#each placedZones as zone (zone.id)}
						{#if !hidden({ kind: 'zones', id: zone.id })}
							{@render drawShape(
								zone.shape!,
								`zone ${zone.exposure ?? 'none'}`,
								{ kind: 'zones', id: zone.id },
								sameItem({ kind: 'zones', id: zone.id }, selected)
							)}
						{/if}
					{/each}
				</g>

				{#if editing}
					<!-- {#each { length: n }, i} répète n fois, avec i = 0, 1, 2… -->
					{#each { length: Math.floor(width) + 1 }, i (i)}
						<line x1={i} y1="0" x2={i} y2={length} class="grid" />
					{/each}
					{#each { length: Math.floor(length) + 1 }, i (i)}
						<line x1="0" y1={i} x2={width} y2={i} class="grid" />
					{/each}
				{/if}
			</g>

			<!-- Les emplacements -->
			{#each placedLocations as location (location.id)}
				{#if !hidden({ kind: 'locations', id: location.id })}
					{@render drawShape(
						inked(location.shape!),
						`location ${location.kind}`,
						{ kind: 'locations', id: location.id },
						sameItem({ kind: 'locations', id: location.id }, selected),
						`url(#hatch-${uid}-${location.kind})`
					)}
				{/if}
			{/each}

			<!--
				Les plantations, par-dessus ; les prévues en pointillés. Les plus grandes
				d'abord (voir drawOrder) : un petit pied posé sur un grand rang reste
				visible et se touche. Chacune suivie de sa photo, quand on a assez zoomé :
				découpée à la forme de la plantation par un pochoir (clipPath) ;
				« slice » remplit la forme en coupant ce qui dépasse, sans déformer.
			-->
			{#each drawOrder as drawing (drawing.key)}
				{#if !hidden(drawing.item) && !hidden({ kind: 'locations', id: drawing.locationId })}
					{@render drawShape(
						inked(drawing.shape),
						`planting ${drawing.status}`,
						drawing.item,
						selected?.kind === 'plantings' && drawing.ids.includes(selected.id)
					)}
				{/if}
				{@const photo = drawing.ids.length === 1 ? photos[drawing.ids[0]] : undefined}
				{#if photo && showsPhoto(drawing.shape) && !hidden(drawing.item) && drawing.locationId !== calloutLocation?.id}
					{@const box = bounds(drawing.shape)}
					<clipPath id="photo-{uid}-{drawing.key}">{@render bare(drawing.shape)}</clipPath>
					<image
						href={photo}
						x={box.x}
						y={box.y}
						width={box.w}
						height={box.h}
						preserveAspectRatio="xMidYMid slice"
						clip-path="url(#photo-{uid}-{drawing.key})"
						class="thumb"
					/>
				{/if}
			{/each}

			<!--
				Les noms, écrits à la main, placés sans se chevaucher (voir `labels`).
				Un liseré couleur papier autour (stroke, peint dessous avec paint-order)
				les rend lisibles sur toutes les couleurs. pointer-events: none laisse
				passer les touchers jusqu'aux formes.
			-->
			{#each labels as label (label.key)}
				<text
					x={label.x}
					y={label.y}
					font-size={label.size}
					stroke-width={px(3)}
					text-anchor={label.anchor}
					data-href={label.href}
					class={label.cls}
					class:link={label.href}>{label.text}</text
				>
			{/each}

			<!-- Un petit ⚠ en haut à droite des plantes toxiques ou irritantes -->
			{#each plantingDrawings as drawing (drawing.key)}
				{#if drawing.toxic && !hidden(drawing.item)}
					{@const box = bounds(drawing.shape)}
					<text
						x={box.x + box.w}
						y={box.y + px(4)}
						font-size={px(15)}
						stroke-width={px(3)}
						class="toxic">⚠</text
					>
				{/if}
			{/each}

			<!-- Les limites du jardin, à l'encre, par-dessus tout : visibles même sous ce qui déborde -->
			<polygon points={toSvgPoints(inkOutline)} class="limit" class:ink={!editing} />

			<!--
				Les photos autour du bac touché, comme des polaroïds : une carte par
				plante, reliée à elle par un trait. Toucher une carte choisit la plante.
			-->
			{#if calloutData}
				{#each calloutData.callouts as card (card.id)}
					{@const inset = card.size * 0.06}
					{@const chosen = selected?.kind === 'plantings' && selected.id === card.id}
					<line x1={card.anchor.x} y1={card.anchor.y} x2={card.target.x} y2={card.target.y} class="leader" />
					<circle cx={card.target.x} cy={card.target.y} r={px(3.5)} class="leader-dot" />
					<g class="card" data-kind="plantings" data-id={card.id}>
						<rect x={card.x} y={card.y} width={card.size} height={card.size * CARD_RATIO} class="card-paper" class:chosen />
						{#if card.photo}
							<image
								href={card.photo}
								x={card.x + inset}
								y={card.y + inset}
								width={card.size - 2 * inset}
								height={card.size - 2 * inset}
								preserveAspectRatio="xMidYMid slice"
							/>
						{:else}
							<rect x={card.x + inset} y={card.y + inset} width={card.size - 2 * inset} height={card.size - 2 * inset} class="card-empty" />
							<text x={card.x + card.size / 2} y={card.y + card.size / 2} font-size={card.size * 0.11} class="card-none">pas de photo</text>
						{/if}
						<text
							x={card.x + card.size / 2}
							y={card.y + card.size + card.size * (CARD_RATIO - 1) * 0.62}
							font-size={fitHand(card.label, card.size * 0.92, card.size * 0.19)}
							data-href={plantHref?.(card.id)}
							class="card-label"
							class:link={plantHref}>{card.label}</text
						>
					</g>
				{/each}
			{/if}

			<!-- La forme en cours de geste -->
			{#if draft}
				{@render drawShape(draft, 'draft', null, false)}
			{/if}

			<!-- Les poignées de l'élément en cours d'édition -->
			{#if editing && selected?.kind !== 'outline' && currentShape && drag?.mode !== 'draw' && hasHandles(currentShape)}
				{#each handlesOf(currentShape) as handle, i (i)}
					<circle cx={handle.point.x} cy={handle.point.y} r={px(6)} class="handle" />
				{/each}
			{/if}

			<!-- Un polygone (contour ou zone) : ses sommets, et les milieux de côtés pour en ajouter -->
			{#if editing && !polygonDraft && shownPoints}
				{#each midpoints(shownPoints) as point, i (i)}
					<circle cx={point.x} cy={point.y} r={px(4)} class="handle middle" />
				{/each}
				{#each shownPoints as point, i (i)}
					<circle cx={point.x} cy={point.y} r={px(6)} class="handle" />
				{/each}
			{/if}

			<!-- Un polygone en cours de tracé : les points posés, et un trait jusqu'à la souris -->
			{#if editing && polygonDraft && polygonDraft.length > 0}
				<polyline
					points={toSvgPoints(hover ? [...polygonDraft, hover] : polygonDraft)}
					class="outline-draft"
				/>
				{#each polygonDraft as point, i (i)}
					<circle cx={point.x} cy={point.y} r={px(i === 0 ? 8 : 5)} class="handle" class:first={i === 0} />
				{/each}
			{/if}

			<!-- Le rond vert : le point vient de se coller à un bord -->
			{#if magnetPoint}
				<circle cx={magnetPoint.x} cy={magnetPoint.y} r={px(9)} class="magnet" />
			{/if}

			<!--
				Les longueurs. stroke autour du texte, peint dessous (paint-order),
				fait un liseré blanc qui le rend lisible sur toutes les couleurs.
			-->
			{#each lengthLabels as label, i (i)}
				<text x={label.x} y={label.y} font-size={px(11)} stroke-width={px(3)} class="length">{label.text}</text>
			{/each}
		</svg>

		<!--
			Par-dessus le dessin, en pixels fixes (ils ne grossissent pas au zoom) :
			l'échelle en bas à droite, comme sur un plan, et la flèche du nord.
			aria-hidden : du décor pour un lecteur d'écran.
		-->
		<div class="scale" aria-hidden="true">
			<span class="scale-bar" style="width: {scaleBar.px}px"></span>
			<span class="scale-text">{scaleBar.text}</span>
		</div>

	</div>
</div>

<style>
	.zoom {
		display: flex;
		gap: 0.4rem;
		margin-bottom: 0.4rem;
	}
	.zoom {
		flex-wrap: wrap;
	}
	.zoom button {
		min-height: 44px;
		min-width: 44px;
		padding: 0.3rem 0.7rem;
	}
	.zoom .mode.on {
		background: var(--accent-fill);
		color: var(--on-accent);
	}

	/* .drawing : le grand dessin du plan (pas la petite flèche du nord) */
	svg.drawing {
		/* Sans zoom, un doigt fait défiler la page verticalement (pan-y) ; le pincement
		   à deux doigts reste pour le plan */
		touch-action: pan-y;
		display: block;
		width: 100%;
		height: auto;
		max-height: 75vh; /* sur ordinateur, le plan entier tient à l'écran */
		background: var(--card); /* une feuille crème posée sur le kraft */
		border: 1px solid var(--sheet-border);
		border-radius: var(--radius);
		box-shadow: var(--sheet-shadow);
		user-select: none; /* pas de sélection de texte en glissant */
	}
	/*
		touch-action: none empêche le doigt de faire défiler la page : utile quand on
		trace, ou quand on a zoomé et que glisser déplace la vue.
	*/
	svg.drawing.editing {
		touch-action: none;
		cursor: crosshair;
	}
	svg.drawing.grab {
		touch-action: none;
		cursor: grab;
	}

	/*
		vector-effect: non-scaling-stroke : l'épaisseur des traits est en pixels
		d'écran, pas en mètres. Sinon un trait de 1 « unité » ferait 1 mètre de large.
	*/
	rect,
	circle,
	line,
	polygon,
	polyline {
		vector-effect: non-scaling-stroke;
	}

	/* Le motif des hachures garde ses épaisseurs en mètres (pas de non-scaling-stroke) */
	.hatch {
		vector-effect: none;
	}

	.ground {
		fill: var(--plan-ground);
		stroke: none;
	}
	/* La grille et le trait du contour sont du décor : pointer-events: none laisse
	   passer les touchers jusqu'à la zone ou au terrain qui est dessous */
	.grid {
		stroke: var(--plan-grid);
		stroke-width: 0.5;
		pointer-events: none;
	}
	.limit {
		fill: none;
		stroke: var(--plan-pencil);
		stroke-width: 2;
		pointer-events: none;
	}
	/* Hors édition : un trait d'encre brune, aux angles arrondis */
	.limit.ink {
		stroke: var(--plan-ink);
		stroke-width: 2.4;
		stroke-linejoin: round;
	}
	.magnet {
		fill: none;
		stroke: var(--plan-magnet);
		stroke-width: 3;
		pointer-events: none;
	}

	/* Zones : la couleur dit l'exposition, en lavis léger (sans bordure) ;
	   en édition, un trait fin pour voir où l'on trace */
	.zone {
		stroke: none;
		fill-opacity: 0.75;
	}
	svg.drawing.editing .zone {
		stroke: var(--plan-grid-strong);
		stroke-width: 1;
		fill-opacity: 1;
	}
	.zone.sun {
		fill: var(--zone-sun);
	}
	.zone.part_shade {
		fill: var(--zone-part);
	}
	.zone.shade {
		fill: var(--zone-shade);
	}
	.zone.none {
		fill: var(--zone-none);
	}

	/* Emplacements : hachurés (le motif est donné par drawShape), trait d'encre */
	.location {
		stroke: var(--plan-ink);
		stroke-width: 1.2;
	}

	/* Plantations : vert plein si en place, pointillés si prévue */
	.planting {
		stroke: var(--accent);
		stroke-width: 1;
	}
	.planting.active {
		fill: var(--plant-fill);
	}
	.planting.planned {
		fill: var(--plant-fill-planned);
		stroke-dasharray: 4 3;
		stroke-width: 1.5;
	}

	/* L'élément choisi, bien visible */
	.selected {
		stroke: var(--selected);
		stroke-width: 3;
	}

	/* Le brouillon pendant un geste */
	.draft {
		fill: var(--selected-fill);
		stroke: var(--selected);
		stroke-width: 2;
		stroke-dasharray: 5 3;
		pointer-events: none;
	}

	/* Les poignées : ronds blancs cerclés de rouge */
	.handle {
		fill: var(--card);
		stroke: var(--selected);
		stroke-width: 2;
	}
	.handle.middle {
		fill: var(--selected);
		opacity: 0.6;
	}
	.handle.first {
		fill: var(--selected-soft); /* le premier point du contour : cliquer dessus ferme le contour */
	}
	.outline-draft {
		fill: none;
		stroke: var(--selected);
		stroke-width: 2;
		stroke-dasharray: 6 4;
	}

	text {
		pointer-events: none;
		font-family: var(--font-body);
	}
	/* Les noms, écrits à la main, avec un liseré couleur papier pour rester lisibles */
	.zone-label,
	.location-label,
	.planting-label,
	.card-label {
		font-family: var(--font-title);
		font-weight: 700;
		stroke: var(--plan-halo);
		stroke-linejoin: round;
		paint-order: stroke;
	}
	.zone-label {
		fill: var(--plan-pencil);
	}
	.location-label {
		fill: var(--plan-ink);
	}
	.planting-label {
		fill: var(--plan-label);
	}
	.thumb {
		pointer-events: none; /* un toucher sur la photo atteint la plantation dessous */
	}
	/* Le nom d'une plante, lien vers sa fiche : souligné, et sensible au toucher
	   (le liseré autour des lettres agrandit un peu la zone à toucher) */
	.link {
		pointer-events: auto;
		cursor: pointer;
		text-decoration: underline;
	}
	.toxic {
		text-anchor: middle;
		fill: var(--danger);
		stroke: var(--card);
		stroke-linejoin: round;
		paint-order: stroke;
	}

	/* Les photos autour d'un bac : des polaroïds, reliés aux plantes par un trait */
	.leader {
		stroke: var(--plan-ink);
		stroke-width: 1.2;
		stroke-dasharray: 4 3;
		pointer-events: none;
	}
	.leader-dot {
		fill: var(--plan-ink);
		pointer-events: none;
	}
	.card {
		cursor: pointer;
		/* une ombre légère sous la carte, comme une photo posée sur le plan */
		filter: drop-shadow(0 1px 2px rgb(60 40 20 / 0.3));
	}
	.card-paper {
		fill: var(--polaroid);
		stroke: var(--polaroid-edge);
		stroke-width: 1;
	}
	.card-paper.chosen {
		stroke: var(--selected);
		stroke-width: 3;
	}
	.card-empty {
		fill: var(--polaroid-empty);
	}
	.card-none {
		text-anchor: middle;
		fill: var(--muted);
	}
	.card-label {
		text-anchor: middle;
		fill: var(--ink);
		stroke: none;
	}

	/* L'échelle, en bas à droite, et la flèche du nord, en haut à droite */
	.frame {
		position: relative; /* les éléments en position: absolute se placent par rapport à lui */
	}
	.scale {
		position: absolute;
		right: 10px;
		bottom: 10px;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 1px;
		padding: 2px 4px;
		background: var(--plan-halo);
		border-radius: 4px;
		pointer-events: none;
	}
	/* Un trait avec deux petits « pieds » aux bouts : border sans le haut */
	.scale-bar {
		display: block;
		height: 6px;
		border: 2px solid var(--plan-ink);
		border-top: none;
	}
	.scale-text {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--plan-ink);
	}
	.north {
		position: relative; /* le « N » se place par rapport à elle */
		order: 10; /* tout à droite de la barre des boutons */
		margin-left: auto;
		width: 44px;
		height: 44px;
		flex-shrink: 0;
	}
	/* L'aiguille au centre de la case de 44 px, le « N » autour, au bout de l'aiguille */
	.needle-box {
		position: absolute;
		left: 9px;
		top: 9px;
	}
	.needle {
		fill: var(--plan-ink);
	}
	.needle-tail {
		fill: var(--card);
		stroke: var(--plan-ink);
		stroke-width: 1;
	}
	.north-letter {
		position: absolute;
		transform: translate(-50%, -50%); /* centré sur le point calculé */
		font-family: var(--font-title);
		font-size: 1.15rem;
		font-weight: 700;
		color: var(--plan-ink);
		line-height: 1;
	}
	.length {
		text-anchor: middle;
		font-weight: 700;
		fill: var(--selected);
		stroke: var(--card);
		stroke-linejoin: round;
		paint-order: stroke; /* le liseré blanc d'abord, le texte rouge par-dessus */
	}
</style>
