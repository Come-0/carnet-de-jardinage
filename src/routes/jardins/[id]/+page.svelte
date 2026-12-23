<!--
	« Jardin » : la page d'accueil d'un jardin, c'est son plan.
	- Consultation (téléphone ou ordinateur) : toucher une forme affiche ce qu'elle
	  contient ; toucher une plante montre sa dernière photo et les gestes rapides
	  (Noter, Photo, Récolte).
	- Mode édition (plutôt à la souris, plus rare) : bouton « Modifier le plan »
	  sous le plan, ou l'adresse …?modifier=1 (depuis « Plus »). On choisit un
	  élément dans la liste, puis on le trace en glissant sur le plan, on le
	  déplace ou on le redimensionne. Le contour du jardin se trace point par point.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { PageProps } from './$types';
	import Icon from '#lib/components/Icon.svelte';
	import GardenPlan from '#lib/components/GardenPlan.svelte';
	import {
		loadPlan,
		savePlanSize,
		savePlanNorth,
		savePlanOutline,
		saveShape,
		isIndoor,
		gardenGround,
		referenceShape,
		plantingShapeOnPlan,
		type GardenPlanData,
		type PlanItem,
		type PlanItemKind,
		type PlanLocation,
		type PlanZone
	} from '#lib/data/plan.ts';
	import { moveLocation, kindLabels } from '#lib/data/locations.ts';
	import { exposureLabels } from '#lib/data/zones.ts';
	import { setPendingPhoto } from '#lib/pending-photo.ts';
	import FirstSteps from '#lib/components/FirstSteps.svelte';
	import { goto } from '$app/navigation';
	import { statusLabels } from '#lib/data/plantings.ts';
	import { isDangerous, toxicityLabels } from '#lib/data/catalog.ts';
	import {
		bounds,
		center,
		contains,
		fitToLocation,
		isRotated,
		nearestWallAngle,
		rotateShape,
		tidy,
		toRelative,
		type Point,
		type Shape
	} from '#lib/plan-geometry.ts';
	import { today, formatNumber } from '#lib/format.ts';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);

	let plan = $state<GardenPlanData | null>(null);
	let message = $state('');

	// L'élément choisi, sous forme de texte « table:id » (ex. « zones:4f2a… »),
	// pratique pour le menu déroulant ; 'outline' = le contour ; '' = rien de choisi
	let selectedKey = $state('');
	// Le mode édition démarre tout seul si l'adresse se termine par ?modifier=1
	let editing = $state(page.url.searchParams.get('modifier') === '1');
	let drawAs = $state<'rect' | 'circle' | 'polygon'>('rect');
	// Pour un emplacement : le poser à ses dimensions déclarées ('declared'), ou
	// tracer librement un rectangle ou un cercle
	let locationMode = $state<'declared' | 'rect' | 'circle'>('rect');
	// Posé à ses dimensions : tourné d'un quart de tour (largeur et longueur échangées) ?
	let rotated = $state(false);
	// La forme sur laquelle la vue se centre. On en met toujours une COPIE ({ ...forme }) :
	// un nouvel objet, pour que le plan zoome même si c'est la même forme qu'avant.
	let focus = $state<Shape | null>(null);
	// Le polygone en cours de tracé, point par point : le contour du jardin ou
	// une zone (null : on ne trace pas de polygone)
	let polygonDraft = $state<Point[] | null>(null);

	// Formulaire des dimensions
	let widthInput = $state<number | null>(null);
	let lengthInput = $state<number | null>(null);

	// Où est le nord sur le plan : en degrés (0 = en haut), ou null (pas de flèche)
	const northChoices = [
		{ value: 0, label: 'en haut' },
		{ value: 45, label: 'en haut à droite' },
		{ value: 90, label: 'à droite' },
		{ value: 135, label: 'en bas à droite' },
		{ value: 180, label: 'en bas' },
		{ value: 225, label: 'en bas à gauche' },
		{ value: 270, label: 'à gauche' },
		{ value: 315, label: 'en haut à gauche' }
	];

	// Enregistré dès qu'on choisit dans le menu
	async function saveNorth(value: number | null) {
		if (!plan) return;
		try {
			await savePlanNorth(gardenId, value);
			plan.north = value;
			message = value === null ? 'Flèche du nord retirée.' : 'Nord enregistré.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Un pot posé dans une autre zone : on propose d'enregistrer le déplacement
	let pendingMove = $state<{ location: PlanLocation; zone: PlanZone } | null>(null);

	async function load() {
		try {
			plan = await loadPlan(gardenId);
			widthInput = plan.width;
			lengthInput = plan.length;
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// --- L'élément choisi ---
	// On découpe « table:id » en deux. split(':') coupe le texte à chaque « : ».
	const selected = $derived.by((): PlanItem | null => {
		if (!selectedKey) return null;
		if (selectedKey === 'outline') return { kind: 'outline', id: '' };
		const [kind, id] = selectedKey.split(':');
		return { kind: kind as PlanItemKind, id };
	});
	// Les fiches correspondantes (une seule sera remplie, selon le type choisi)
	const selectedZone = $derived(
		selected?.kind === 'zones' ? plan?.zones.find((zone) => zone.id === selected.id) : undefined
	);
	const selectedLocation = $derived(
		selected?.kind === 'locations' ? plan?.locations.find((l) => l.id === selected.id) : undefined
	);
	const selectedPlanting = $derived(
		selected?.kind === 'plantings' ? plan?.plantings.find((p) => p.id === selected.id) : undefined
	);
	// L'emplacement de la plantation choisie
	const plantingLocation = $derived(
		selectedPlanting ? plan?.locations.find((l) => l.id === selectedPlanting.location_id) : undefined
	);
	// La forme actuelle de l'élément choisi (null s'il n'est pas encore placé)
	const selectedShape = $derived(
		selectedZone?.shape ?? selectedLocation?.shape ?? selectedPlanting?.shape ?? null
	);
	// Les dimensions déclarées de l'emplacement choisi, en mètres (null si absentes).
	// Rond : diamètre dans width_cm. Rectangle sans longueur : un carré.
	const declaredWidth = $derived(selectedLocation?.width_cm ? selectedLocation.width_cm / 100 : null);
	const declaredLength = $derived(
		selectedLocation?.length_cm ? selectedLocation.length_cm / 100 : declaredWidth
	);
	const isRound = $derived(selectedLocation?.is_round ?? false);

	// La forme tracée par le plan : pour un emplacement, selon le mode choisi
	// (à ses dimensions : rond ou rectangle selon sa fiche)
	const planDrawAs = $derived(
		selectedLocation
			? locationMode === 'declared'
				? isRound
					? 'circle'
					: 'rect'
				: locationMode
			: drawAs
	);

	// L'emplacement à ses dimensions, centré sur un point (tourné si demandé)
	function declaredShapeAt(p: Point): Shape | null {
		if (!declaredWidth || !declaredLength) return null;
		if (isRound) return { type: 'circle', x: p.x, y: p.y, r: declaredWidth / 2 };
		const w = rotated ? declaredLength : declaredWidth;
		const h = rotated ? declaredWidth : declaredLength;
		return { type: 'rect', x: tidy(p.x - w / 2), y: tidy(p.y - h / 2), w, h };
	}

	// En édition, ce qu'un simple clic pose, centré sur le point cliqué :
	// un pied (rond de 20 cm) pour une plantation ; pour un emplacement, sa forme à
	// ses dimensions (mode « À ses dimensions »), ou un rond de 40 cm (mode Cercle) ;
	// rien pour une zone. C'est une fonction (point → forme) que le plan appellera au clic.
	const clickShape = $derived.by(() => {
		if (selectedPlanting) {
			return (p: Point): Shape => ({ type: 'circle', x: p.x, y: p.y, r: 0.1 });
		}
		if (selectedLocation && locationMode === 'declared' && declaredWidth) {
			return (p: Point): Shape => declaredShapeAt(p)!;
		}
		if (selectedLocation && locationMode === 'circle') {
			return (p: Point): Shape => ({ type: 'circle', x: p.x, y: p.y, r: 0.2 });
		}
		return null;
	});

	// Les dimensions déclarées, en texte : « 120 × 80 cm » (ou « 80 × 120 cm »
	// une fois tourné), « rayon 20 cm »
	function declaredSize(location: PlanLocation): string {
		if (!location.width_cm) return '';
		if (location.is_round) return `rayon ${formatNumber(location.width_cm / 2)} cm`;
		const w = location.width_cm;
		const l = location.length_cm ?? location.width_cm;
		return rotated ? `${formatNumber(l)} × ${formatNumber(w)} cm` : `${formatNumber(w)} × ${formatNumber(l)} cm`;
	}

	// Un quart de tour : l'emplacement déjà posé tourne autour de son centre
	// (largeur et longueur échangées) ; sinon, le prochain posé le sera tourné
	async function rotateQuarter() {
		rotated = !rotated;
		const shape = selectedLocation?.shape;
		if (selectedLocation && shape?.type === 'rect') {
			const middle = center(shape);
			await storeShape('locations', selectedLocation.id, {
				...shape, // garde l'angle, s'il est tourné
				x: tidy(middle.x - shape.h / 2),
				y: tidy(middle.y - shape.w / 2),
				w: shape.h,
				h: shape.w
			});
		}
	}

	// --- Rotation libre d'un rectangle (emplacement ou zone) ---
	// Le rectangle choisi, s'il en est un (sinon null)
	const selectedRect = $derived(
		selected && selected.kind !== 'plantings' && selectedShape?.type === 'rect' ? selectedShape : null
	);
	// L'angle tapé dans la case (null : la case est vide pendant la saisie)
	let angleInput = $state<number | null>(null);
	// Quand on choisit un autre rectangle, ou qu'il tourne, la case montre son angle
	$effect(() => {
		angleInput = selectedRect ? (selectedRect.angle ?? 0) : null;
	});
	// Tourne le rectangle choisi pour qu'il ait cet angle (autour de son centre)
	async function setRectAngle(degrees: number) {
		if (!selected || !selectedRect || !Number.isFinite(degrees)) return;
		const turned = rotateShape(selectedRect, degrees - (selectedRect.angle ?? 0), center(selectedRect));
		angleInput = (turned as { angle?: number }).angle ?? 0;
		await storeShape(selected.kind as PlanItemKind, selected.id, turned);
	}
	// Le côté du jardin le plus proche du rectangle : son angle, s'il est à moins de 2 m
	const nearestWall = $derived.by(() => {
		if (!selectedRect || !plan) return null;
		const border = plan.outline ?? [
			{ x: 0, y: 0 },
			{ x: plan.width!, y: 0 },
			{ x: plan.width!, y: plan.length! },
			{ x: 0, y: plan.length! }
		];
		const wall = nearestWallAngle(border, center(selectedRect));
		const reach = Math.max(selectedRect.w, selectedRect.h) / 2 + 2;
		return wall && wall.distance <= reach ? wall : null;
	});

	// --- Photo depuis le plan, en un geste ---
	// Le bouton 📷 ouvre l'appareil photo tout de suite ; une fois la photo prise,
	// la fiche de la plante s'ouvre avec la photo prête à être ajoutée au journal
	// (voir pending-photo.ts). click() sur la case fichier n'est permis que juste
	// après un vrai toucher : c'est le cas, on est dans le gestionnaire du bouton.
	let cameraInput = $state<HTMLInputElement>();
	let cameraFor = ''; // la plantation photographiée
	function openCamera(plantingId: string) {
		cameraFor = plantingId;
		cameraInput?.click();
	}
	function onCameraChosen() {
		const file = cameraInput?.files?.[0];
		if (!file || !cameraFor) return;
		setPendingPhoto(cameraFor, file);
		if (cameraInput) cameraInput.value = ''; // pour pouvoir reprendre la même ensuite
		goto(resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId: cameraFor }) + '?action=photo');
	}

	// Choisir un élément (depuis le menu ou en touchant le plan)
	function choose(key: string) {
		selectedKey = key;
		pendingMove = null;
		// Le contour : on le trace s'il n'existe pas encore
		polygonDraft = key === 'outline' && !plan?.outline ? [] : null;
		// Forme proposée : celle qu'il a déjà, sinon un cercle pour un pot, un
		// polygone pour une zone, un rectangle pour le reste
		const location = plan?.locations.find((l) => `locations:${l.id}` === key);
		const zone = plan?.zones.find((z) => `zones:${z.id}` === key);
		if (location) {
			rotated = false;
			// Dimensions connues : on le pose à sa taille ; sinon la forme qu'il a déjà,
			// ou un cercle pour un pot, un rectangle pour le reste
			locationMode = location.width_cm
				? 'declared'
				: location.shape?.type === 'circle' || (!location.shape && location.kind === 'pot')
					? 'circle'
					: 'rect';
		} else if (zone) {
			drawAs = zone.shape?.type === 'rect' ? 'rect' : 'polygon';
			// Une zone pas encore placée : on commence tout de suite son tracé point par point
			if (!zone.shape) polygonDraft = [];
		} else {
			drawAs = 'rect'; // plantations : on glisse un rectangle (ou un clic pour un pied)
		}
	}

	// Changer la forme d'une zone : « Point par point » lance un nouveau tracé,
	// sauf si elle est déjà un polygone (on modifie alors ses sommets)
	function changeZoneForm() {
		polygonDraft = drawAs === 'polygon' && selectedZone?.shape?.type !== 'polygon' ? [] : null;
	}

	// La pleine terre de tout le jardin, s'il y en a une
	const ground = $derived(plan ? gardenGround(plan.locations) : undefined);

	// Où zoomer pour une plantation : sur son bac ou son pot ; en pleine terre,
	// sur la plantation elle-même
	function plantingFocus(): Shape | null {
		if (!selectedPlanting || !plan) return null;
		return plantingLocation?.shape ?? plantingShapeOnPlan(selectedPlanting, plan.locations);
	}

	// Choisir dans le menu de la barre d'édition : pour une plantation, on zoome
	function chooseFromList(key: string) {
		choose(key);
		const shape = plantingFocus();
		if (shape) focus = { ...shape };
	}

	// La forme sur laquelle zoomer pour l'élément touché
	function zoomOnSelection() {
		const shape = selectedPlanting ? plantingFocus() : selectedShape;
		if (shape) focus = { ...shape };
	}

	// Pour la zone touchée : ses bacs et pots, et ce qui pousse en pleine terre
	// à l'intérieur (les plantations du sol du jardin dont le centre est dans la zone)
	const zoneLocations = $derived(
		selectedZone && plan ? plan.locations.filter((l) => l.zone_id === selectedZone.id && !l.covers_garden) : []
	);
	const zoneGroundPlantings = $derived.by(() => {
		if (!selectedZone?.shape || !ground || !plan) return [];
		const zoneShape = selectedZone.shape;
		return plan.plantings.filter((planting) => {
			if (planting.location_id !== ground!.id) return false;
			const shape = plantingShapeOnPlan(planting, plan!.locations);
			return shape !== null && contains(zoneShape, center(shape));
		});
	});

	// Le point est-il dans le jardin (dans son contour, ou dans le cadre) ?
	function insideGarden(point: Point): boolean {
		if (!plan) return false;
		if (plan.outline) return contains({ type: 'polygon', points: plan.outline }, point);
		return point.x >= 0 && point.y >= 0 && point.x <= plan.width! && point.y <= plan.length!;
	}

	// Le panneau de ce qu'on a touché : hors édition, quand un élément est choisi
	const showPanel = $derived(!editing && selected !== null && selected.kind !== 'outline');

	function startEditing() {
		editing = true;
		message = '';
		if (selectedKey === 'outline') choose('outline');
	}

	function stopEditing() {
		editing = false;
		polygonDraft = null;
		if (selectedKey === 'outline') selectedKey = '';
	}

	// --- Ce qui reste à placer ---
	// Les zones et emplacements du jardin (pas ceux de l'intérieur)
	const outdoorZones = $derived(plan ? plan.zones.filter((zone) => zone.exposure !== 'indoor') : []);
	// (sans la pleine terre de tout le jardin : c'est le terrain, il n'y a rien à placer)
	const outdoorLocations = $derived(
		plan
			? plan.locations.filter((location) => !isIndoor(location, plan!.zones) && !location.covers_garden)
			: []
	);
	const indoorLocations = $derived(
		plan ? plan.locations.filter((location) => isIndoor(location, plan!.zones)) : []
	);
	const notPlacedCount = $derived(
		outdoorZones.filter((zone) => !zone.shape).length +
			outdoorLocations.filter((location) => !location.shape).length
	);

	function locationOf(locationId: string): PlanLocation | undefined {
		return plan?.locations.find((location) => location.id === locationId);
	}

	// --- Enregistrer ---
	async function saveSize(event: SubmitEvent) {
		event.preventDefault();
		if (!plan || !widthInput || !lengthInput) return;
		try {
			await savePlanSize(gardenId, widthInput, lengthInput);
			plan.width = widthInput;
			plan.length = lengthInput;
			message = 'Dimensions enregistrées.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Met la forme dans les données affichées, puis l'enregistre dans la base.
	// Le plan se redessine aussitôt, sans attendre la réponse du serveur ;
	// en cas d'erreur, on recharge tout pour revenir à l'état réel.
	async function storeShape(kind: PlanItemKind, id: string, shape: Shape | null) {
		if (!plan) return;
		const row =
			kind === 'zones'
				? plan.zones.find((zone) => zone.id === id)
				: kind === 'locations'
					? plan.locations.find((location) => location.id === id)
					: plan.plantings.find((planting) => planting.id === id);
		if (!row) return;
		row.shape = shape;
		try {
			await saveShape(kind, id, shape);
			// Pas de message en cas de réussite : la forme dessinée suffit, et le
			// message, collé en bas de l'écran, cacherait une partie du plan
			message = '';
		} catch (error) {
			message = (error as Error).message;
			await load();
		}
	}

	// Appelée par le plan quand une forme vient d'être tracée, déplacée ou redimensionnée
	async function handleDraw(shape: Shape) {
		if (!plan || !selected || selected.kind === 'outline') return;
		message = '';
		if (selectedPlanting) {
			// Une plantation reste dans son emplacement, et sa forme est rangée
			// par rapport à lui (voir plan-geometry.ts) ; en pleine terre de tout
			// le jardin, par rapport au coin du jardin
			const location = plantingLocation;
			const reference = location ? referenceShape(location) : null;
			if (!location || !reference) return;
			const limits = location.shape
				? bounds(location.shape)
				: ({ type: 'rect', x: 0, y: 0, w: plan.width!, h: plan.length! } as const);
			const inside = location.shape ? contains(location.shape, center(shape)) : insideGarden(center(shape));
			// Un rang tracé est rogné au bord de l'emplacement (et redressé dans un bac
			// tourné) ; un rang déjà tourné qu'on déplace ou un pied restent tels quels
			const relative =
				shape.type === 'rect' && !isRotated(shape)
					? fitToLocation(shape, reference, limits)
					: inside
						? toRelative(shape, reference)
						: null;
			if (!relative) {
				message = 'La plantation doit rester dans son emplacement.';
				return;
			}
			await storeShape('plantings', selected.id, relative);
		} else {
			await storeShape(selected.kind, selected.id, shape);
		}
		if (selectedLocation) checkZoneChange(selectedLocation);
	}

	// Un pot mobile posé dans une autre zone que la sienne ?
	function checkZoneChange(location: PlanLocation) {
		if (!plan || !location.is_mobile || !location.shape) return;
		const middle = center(location.shape);
		const zone = outdoorZones.find((zone) => zone.shape && contains(zone.shape, middle));
		pendingMove = zone && zone.id !== location.zone_id ? { location, zone } : null;
	}

	async function recordMove() {
		if (!pendingMove) return;
		const { location, zone } = pendingMove; // on sort les deux champs de l'objet
		try {
			await moveLocation(location.id, zone.id, today());
			location.zone_id = zone.id;
			message = `Déplacement enregistré : ${location.name} → ${zone.name}.`;
			pendingMove = null;
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// --- Les polygones : contour du jardin et zones point par point ---
	// Un clic pendant le tracé : un sommet de plus, ou la fermeture du polygone
	// si l'on a recliqué sur le premier point
	function handlePoint(point: Point) {
		if (!polygonDraft) return;
		const first = polygonDraft[0];
		if (first && polygonDraft.length >= 3 && point.x === first.x && point.y === first.y) {
			closePolygon();
			return;
		}
		polygonDraft = [...polygonDraft, point];
	}

	// Enregistre les sommets : ceux du contour, ou la forme de la zone choisie
	async function savePolygon(points: Point[]) {
		if (selected?.kind === 'outline') {
			await saveOutline(points);
		} else if (selectedZone) {
			await storeShape('zones', selectedZone.id, { type: 'polygon', points });
		}
	}

	async function closePolygon() {
		if (!polygonDraft || polygonDraft.length < 3) return;
		const points = polygonDraft;
		polygonDraft = null; // fini de tracer : les poignées apparaissent
		await savePolygon(points);
	}

	async function saveOutline(points: Point[] | null) {
		if (!plan) return;
		plan.outline = points;
		try {
			await savePlanOutline(gardenId, points);
			message = '';
		} catch (error) {
			message = (error as Error).message;
			await load();
		}
	}

	async function backToRectangle() {
		await saveOutline(null);
		polygonDraft = []; // on peut en tracer un nouveau tout de suite
	}

	load();
</script>

<!-- Le titre visible est le nom du jardin, au-dessus (mise en page du jardin) -->
<h1 class="sr-only">Plan du jardin</h1>

<!-- La case fichier de l'appareil photo, cachée : les boutons 📷 l'ouvrent -->
<input type="file" accept="image/*" class="sr-only" tabindex="-1" bind:this={cameraInput} onchange={onCameraChosen} />

<!-- Un petit bouton appareil photo à côté d'une plante -->
{#snippet cameraButton(plantingId: string, label: string)}
	<button type="button" class="camera" aria-label="Photo de {label}" onclick={() => openCamera(plantingId)}>
		<Icon name="camera" size={20} />
	</button>
{/snippet}

{#if plan && (!plan.width || !plan.length)}
	<!-- Première visite : il faut d'abord la taille du cadre -->
	<p>
		Indique d'abord la taille d'un rectangle qui contient tout le jardin, en mètres. Une valeur
		approximative suffit : tu pourras la changer, puis tracer la vraie forme du jardin.
	</p>
	<form onsubmit={saveSize}>
		<label>
			Largeur (de gauche à droite sur le plan), en m
			<input type="number" min="1" step="0.1" bind:value={widthInput} required />
		</label>
		<label>
			Longueur (de haut en bas), en m
			<input type="number" min="1" step="0.1" bind:value={lengthInput} required />
		</label>
		<button type="submit">Créer le plan</button>
	</form>
{:else if plan}
	{#if editing}
		<!-- Barre d'édition -->
		<form class="toolbar" onsubmit={(event) => event.preventDefault()}>
			<label>
				Élément à placer
				<select value={selectedKey} onchange={(event) => chooseFromList(event.currentTarget.value)}>
					<option value="">— choisir —</option>
					<option value="outline">Contour du jardin{plan.outline ? '' : ' · à tracer'}</option>
					<optgroup label="Zones">
						{#each outdoorZones as zone (zone.id)}
							<option value="zones:{zone.id}">{zone.name}{zone.shape ? '' : ' · à placer'}</option>
						{/each}
					</optgroup>
					<optgroup label="Emplacements">
						{#each outdoorLocations as location (location.id)}
							<option value="locations:{location.id}">
								{location.name}{location.shape ? '' : ' · à placer'}
							</option>
						{/each}
					</optgroup>
					<optgroup label="Plantations (partie d'un emplacement)">
						{#each plan.plantings as planting (planting.id)}
							{@const location = locationOf(planting.location_id)}
							<!-- Impossible de placer une plantation tant que son emplacement n'est pas sur le plan -->
							<option
								value="plantings:{planting.id}"
								disabled={!location || (!location.shape && !location.covers_garden) || isIndoor(location, plan.zones)}
							>
								{planting.label} ({location?.name}){planting.shape ? '' : " · tout l'emplacement"}
							</option>
						{/each}
					</optgroup>
				</select>
			</label>

			{#if selectedZone}
				<fieldset>
					<legend>Forme</legend>
					<label class="inline">
						<input type="radio" value="polygon" bind:group={drawAs} onchange={changeZoneForm} /> Point par point
					</label>
					<label class="inline">
						<input type="radio" value="rect" bind:group={drawAs} onchange={changeZoneForm} /> Rectangle
					</label>
				</fieldset>
			{/if}

			{#if polygonDraft}
				<!-- Tracé point par point, pour le contour comme pour une zone -->
				<p class="hint">
					Clique chaque angle {selected?.kind === 'outline' ? 'du jardin' : 'de la zone'}, dans l'ordre, en
					faisant le tour ; la longueur de chaque côté s'affiche en rouge. Pour finir, clique sur le
					premier point (rose) ou sur « Fermer la forme ».
				</p>
				<div class="buttons">
					<button type="button" onclick={closePolygon} disabled={polygonDraft.length < 3}>
						Fermer la forme
					</button>
					<button
						type="button"
						class="secondary"
						onclick={() => (polygonDraft = polygonDraft!.slice(0, -1))}
						disabled={polygonDraft.length === 0}
					>
						Annuler le dernier point
					</button>
				</div>
			{:else if selected?.kind === 'outline'}
				{#if plan.outline}
					<p class="hint">
						Tire un rond blanc pour déplacer un angle ; tire un petit rond rouge, au milieu d'un côté,
						pour ajouter un angle.
					</p>
					<div class="buttons">
						<button type="button" class="secondary" onclick={() => (polygonDraft = [])}>
							Recommencer le contour
						</button>
						<button type="button" class="secondary" onclick={backToRectangle}>Revenir au rectangle</button>
					</div>
				{/if}
			{:else if selected}
				{#if selectedLocation}
					<fieldset>
						<legend>Forme</legend>
						{#if selectedLocation.width_cm}
							<label class="inline">
								<input type="radio" value="declared" bind:group={locationMode} /> À ses dimensions ({declaredSize(selectedLocation)})
							</label>
						{/if}
						<label class="inline"><input type="radio" value="rect" bind:group={locationMode} /> Rectangle</label>
						<label class="inline"><input type="radio" value="circle" bind:group={locationMode} /> Cercle</label>
					</fieldset>
				{/if}
				<p class="hint">
					{#if selectedPlanting}
						Clique là où la plante est (un rond de 20 cm), ou glisse pour tracer un rang.
					{:else if selectedLocation && locationMode === 'declared'}
						Touche le plan là où il se trouve : « {selectedLocation.name} » s'y pose à ses dimensions.
					{:else if selectedZone?.shape?.type === 'polygon' && drawAs === 'polygon'}
						Tire un rond blanc pour déplacer un angle, un petit rond rouge pour en ajouter un ; glisse
						l'intérieur pour déplacer la zone.
					{:else if planDrawAs === 'circle'}
						Appuie au centre et glisse jusqu'au bord.
						{#if selectedLocation}Un simple clic pose un rond de 40 cm de diamètre.{/if}
					{:else}
						Glisse d'un coin à l'autre pour tracer le rectangle.
					{/if}
					{#if selectedShape && selectedShape.type !== 'polygon'}
						Pour le déplacer, fais glisser la forme rouge ; pour changer sa taille, tire un rond blanc.
					{/if}
				</p>
				{#if selectedShape || (selectedLocation && locationMode === 'declared' && !isRound)}
					<div class="buttons">
						<!-- Un quart de tour : pour un rectangle déjà posé, ou à poser à ses dimensions -->
						{#if selectedLocation && !isRound && (selectedShape?.type === 'rect' || (!selectedShape && locationMode === 'declared'))}
							<button type="button" class="secondary" onclick={rotateQuarter}>↻ Tourner de 90°</button>
						{/if}
						<!-- Rotation libre : pour un rectangle posé contre un mur en biais -->
						{#if selectedRect}
							{#if nearestWall && nearestWall.angle !== (selectedRect.angle ?? 0)}
								<button type="button" class="secondary" onclick={() => setRectAngle(nearestWall!.angle)}>
									∠ Aligner sur le mur ({formatNumber(nearestWall.angle)}°)
								</button>
							{/if}
							<label class="angle">
								Angle
								<input
									type="number"
									step="1"
									min="-180"
									max="180"
									inputmode="decimal"
									bind:value={angleInput}
									onchange={() => angleInput !== null && setRectAngle(angleInput)}
								/>
								°
							</label>
						{/if}
						{#if selectedShape}
							<button type="button" class="secondary" onclick={() => storeShape(selected.kind as PlanItemKind, selected.id, null)}>
								Retirer du plan
							</button>
						{/if}
					</div>
				{/if}
			{:else}
				<p class="hint">Choisis ce que tu veux dessiner dans la liste.</p>
			{/if}
			<p class="hint">
				La grille fait 1 m, les formes s'aimantent tous les 10 cm. Zoom : boutons + et −, ou Ctrl +
				molette.
			</p>
			<button type="button" onclick={stopEditing}>Terminer</button>
		</form>
	{/if}

	{#if pendingMove}
		<div class="toolbar">
			<p>
				<strong>{pendingMove.location.name}</strong> est maintenant dans la zone
				<strong>{pendingMove.zone.name}</strong>. Enregistrer ce déplacement à la date d'aujourd'hui ?
			</p>
			<div class="buttons">
				<button type="button" onclick={recordMove}>Enregistrer le déplacement</button>
				<button type="button" class="secondary" onclick={() => (pendingMove = null)}>Non</button>
			</div>
		</div>
	{/if}

	<!--
		Le plan, plus large que la colonne de texte sur un grand écran ; ce qu'on a
		touché s'affiche à côté (sur ordinateur) ou en dessous (sur téléphone).
	-->
	<div class="plan-wide" class:with-panel={showPanel}>
		<div>
			<GardenPlan
				width={plan.width!}
				length={plan.length!}
				outline={plan.outline}
				zones={plan.zones}
				locations={plan.locations}
				plantings={plan.plantings}
				{selected}
				{editing}
				drawAs={planDrawAs}
				{clickShape}
				{focus}
				{polygonDraft}
				onselect={(item) => choose(item ? `${item.kind}:${item.id}` : '')}
				ondraw={handleDraw}
				onpoint={handlePoint}
				onpolygon={savePolygon}
				photos={plan.photos}
				north={plan.north}
				callouts
				plantHref={(plantingId) => resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId })}
			/>

		{#if !editing}
			<!-- Dessiner le plan est rare : un bouton discret, sous le plan -->
			<p class="edit-row">
				<button type="button" class="secondary" onclick={startEditing}>Modifier le plan</button>
				<a class="secondary-link" href={resolve('/jardins/[id]/taches', { id: gardenId }) + '?nouvelle=1'}>
					<Icon name="bell" size={18} /> Planifier une tâche
				</a>
				{#if notPlacedCount > 0}
					<small>{notPlacedCount} zone(s) ou emplacement(s) pas encore placé(s).</small>
				{/if}
			</p>
			<!-- Un jardin encore presque vide : les prochaines étapes, à cocher -->
			<FirstSteps
				{gardenId}
				{plan}
				ondraw={() => {
					selectedKey = 'outline'; // « Modifier le plan », le contour déjà choisi
					startEditing();
				}}
			/>
		{/if}
		</div>

		<!-- Ce qu'on a touché sur le plan (hors édition) -->
		{#if showPanel && selected}
			<section class="toolbar panel">
				{#if selectedZone}
					<h2>{selectedZone.name}</h2>
					{#if selectedZone.exposure}<p>{exposureLabels[selectedZone.exposure]}</p>{/if}
					{#if zoneLocations.length > 0}
						<p><strong>Bacs et pots :</strong> {zoneLocations.map((l) => l.name).join(', ')}</p>
					{/if}
					{#if ground}
						<!-- Ce qui pousse en pleine terre dans cette zone -->
						<p><strong>En pleine terre ici :</strong></p>
						<ul>
							{#each zoneGroundPlantings as planting (planting.id)}
								<li>
									<a href={resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId: planting.id })}>
										{planting.label}
									</a>
									· {statusLabels[planting.status]}
									{@render cameraButton(planting.id, planting.label)}
								</li>
							{:else}
								<li>Rien pour l'instant.</li>
							{/each}
						</ul>
						<a class="pill" href={resolve(`/jardins/[id]/plantations/nouvelle?emplacement=${ground.id}`, { id: gardenId })}>
							+ Planter en pleine terre
						</a>
					{/if}
				{:else if selectedLocation}
					<h2>{selectedLocation.name} <small>({selectedLocation.covers_garden ? 'tout le jardin' : kindLabels[selectedLocation.kind]})</small></h2>
					<ul>
						{#each plan.plantings.filter((p) => p.location_id === selectedLocation.id) as planting (planting.id)}
							<li>
								<a href={resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId: planting.id })}>
									{planting.label}
								</a>
								· {statusLabels[planting.status]}
								{@render cameraButton(planting.id, planting.label)}
							</li>
						{:else}
							<li>Rien pour l'instant.</li>
						{/each}
					</ul>
					<a class="pill" href={resolve(`/jardins/[id]/plantations/nouvelle?emplacement=${selectedLocation.id}`, { id: gardenId })}>
						+ Planter ici
					</a>
				{:else if selectedPlanting}
					<h2>{selectedPlanting.label}</h2>
					<p>{statusLabels[selectedPlanting.status]} · {plantingLocation?.name}</p>
					{#if isDangerous(selectedPlanting.toxicity)}
						<p class="danger">⚠ {toxicityLabels[selectedPlanting.toxicity!]}</p>
					{/if}
					<!-- La dernière photo de son journal ; un toucher l'ouvre en grand -->
					{#if plan.photos[selectedPlanting.id]}
						<a href={plan.photos[selectedPlanting.id]} target="_blank" rel="noreferrer">
							<img class="panel-photo" src={plan.photos[selectedPlanting.id]} alt="Dernière photo : {selectedPlanting.label}" />
						</a>
					{:else}
						<p class="hint">Pas encore de photo.</p>
					{/if}
					<!-- Les gestes rapides : ils ouvrent la fiche avec le bon formulaire déjà ouvert -->
					<div class="quick">
						<a href={resolve(`/jardins/[id]/plantations/[plantingId]?action=noter`, { id: gardenId, plantingId: selectedPlanting.id })}>
							<Icon name="pencil" /> Noter
						</a>
						<!-- Photo : l'appareil s'ouvre tout de suite (voir openCamera) -->
						<button type="button" class="secondary" onclick={() => openCamera(selectedPlanting!.id)}>
							<Icon name="camera" /> Photo
						</button>
						<a href={resolve(`/jardins/[id]/plantations/[plantingId]?action=recolte`, { id: gardenId, plantingId: selectedPlanting.id })}>
							<Icon name="basket" /> Récolte
						</a>
					</div>
					<a class="pill" href={resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId: selectedPlanting.id })}>
						Ouvrir la fiche
					</a>
				{/if}
				<div class="buttons">
					{#if selectedShape || plantingLocation?.shape || (selectedPlanting && plantingFocus())}
						<button type="button" class="secondary" onclick={zoomOnSelection}>Zoomer ici</button>
					{/if}
					{#if !selectedLocation?.covers_garden}
						<button type="button" class="secondary" onclick={startEditing}>Modifier sur le plan</button>
					{/if}
				</div>
			</section>
		{/if}
	</div>

	{#if indoorLocations.length > 0}
		<p>
			<small>
				À l'intérieur, donc absents du plan :
				{indoorLocations.map((location) => location.name).join(', ')}. Pour les ressortir, enregistre
				leur déplacement dans les <a href={resolve('/jardins/[id]/reglages', { id: gardenId })}>réglages</a>.
			</small>
		</p>
	{/if}

	<details class="fold">
		<summary>Cadre et nord du plan</summary>
		<div class="fold-body">
		<label class="north-choice">
			Où est le nord sur le plan ?
			<select
				value={plan.north ?? ''}
				onchange={(event) => saveNorth(event.currentTarget.value === '' ? null : Number(event.currentTarget.value))}
			>
				<option value="">Non indiqué (pas de flèche)</option>
				{#each northChoices as choice (choice.value)}
					<option value={choice.value}>{choice.label}</option>
				{/each}
			</select>
		</label>
		<form onsubmit={saveSize}>
			<p class="hint">Le rectangle qui contient tout le jardin. Sa vraie forme se trace avec « Contour du jardin ».</p>
			<label>
				Largeur, en m
				<input type="number" min="1" step="0.1" bind:value={widthInput} required />
			</label>
			<label>
				Longueur, en m
				<input type="number" min="1" step="0.1" bind:value={lengthInput} required />
			</label>
			<button type="submit">Enregistrer</button>
		</form>
		</div>
	</details>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	/*
		Sur un grand écran, le plan déborde de la colonne de texte (40rem) pour
		profiter de la largeur : jusqu'à 64rem, centré sur la page.
		Sur un téléphone, min() choisit 95 % de l'écran : le plan prend toute la largeur.
	*/
	/* Sur ordinateur, --rail-width (la colonne de navigation à gauche) est retirée
	   de la largeur disponible ; sur téléphone elle vaut 0. */
	.plan-wide {
		width: min(calc(95vw - var(--rail-width)), 64rem);
		margin-left: calc(50% - min(calc(47.5vw - var(--rail-width) / 2), 32rem));
	}
	/* Sur un grand écran, le panneau se range à droite du plan, et reste visible
	   quand on fait défiler la page (sticky) */
	@media (min-width: 900px) {
		.plan-wide.with-panel {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 17rem; /* le plan prend la place restante */
			gap: 1rem;
			align-items: start;
		}
		.panel {
			position: sticky;
			top: 1rem;
			margin-top: 2.6rem; /* aligné sur le dessin, sous les boutons de zoom */
		}
	}
	.edit-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	/* Les trois gestes rapides d'une plante : trois grandes cases côte à côte */
	.quick {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.4rem;
	}
	/* Le petit bouton 📷 d'une ligne : discret, mais assez grand pour le doigt */
	.camera {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		margin-left: 0.2rem;
		padding: 0;
		vertical-align: middle;
		color: var(--accent);
		background: none;
		border: none;
	}
	.panel li {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0 0.3rem;
	}
	.quick a,
	.quick button {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.15rem;
		min-height: 60px;
		color: var(--accent);
		font-weight: 600;
		text-decoration: none;
		border: 1px solid var(--accent);
		border-radius: var(--radius);
	}
	.panel .pill {
		justify-self: start;
	}
	.panel-photo {
		display: block;
		width: 100%;
		max-height: 16rem;
		object-fit: cover; /* remplit le cadre sans déformer la photo */
		border-radius: var(--radius);
	}

	/* Les encadrés au-dessus et en dessous du plan, comme les formulaires */
	.toolbar {
		display: grid;
		gap: 0.75rem;
		margin: 0.75rem 0;
		padding: 1rem;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	.toolbar h2 {
		margin-top: 0;
	}
	.toolbar p,
	.toolbar ul {
		margin: 0;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	/* La case de l'angle, sur la même ligne que les boutons */
	.angle {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}
	.angle input {
		width: 5.5rem;
	}
	.hint {
		color: var(--muted);
		font-size: 0.9rem;
	}
	fieldset {
		border: none;
		padding: 0;
		margin: 0;
	}
	.inline {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		margin-right: 1rem;
	}
	.inline input {
		width: auto;
		min-height: 0;
	}

	.north-choice {
		margin: 0.75rem 0;
	}
</style>
