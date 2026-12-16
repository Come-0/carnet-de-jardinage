<!--
	Plan du jardin.
	- Consultation (téléphone ou ordinateur) : toucher une forme affiche ce qu'elle
	  contient, avec les liens vers les fiches et « Planter ici ».
	- Mode édition (plutôt à la souris) : choisir un élément dans la liste, puis le
	  tracer en glissant sur le plan, le déplacer ou le redimensionner.
	  Le contour du jardin se trace point par point.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import GardenPlan from '#lib/components/GardenPlan.svelte';
	import {
		loadPlan,
		savePlanSize,
		savePlanOutline,
		saveShape,
		isIndoor,
		type GardenPlanData,
		type PlanItem,
		type PlanItemKind,
		type PlanLocation,
		type PlanZone
	} from '#lib/data/plan.ts';
	import { moveLocation, kindLabels } from '#lib/data/locations.ts';
	import { exposureLabels } from '#lib/data/zones.ts';
	import { statusLabels } from '#lib/data/plantings.ts';
	import {
		bounds,
		center,
		clampRect,
		contains,
		toRelative,
		type Point,
		type Shape
	} from '#lib/plan-geometry.ts';
	import { today } from '#lib/format.ts';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);

	let plan = $state<GardenPlanData | null>(null);
	let message = $state('');

	// L'élément choisi, sous forme de texte « table:id » (ex. « zones:4f2a… »),
	// pratique pour le menu déroulant ; 'outline' = le contour ; '' = rien de choisi
	let selectedKey = $state('');
	let editing = $state(false);
	let drawAs = $state<'rect' | 'circle'>('rect');
	// La forme sur laquelle la vue se centre. On en met toujours une COPIE ({ ...forme }) :
	// un nouvel objet, pour que le plan zoome même si c'est la même forme qu'avant.
	let focus = $state<Shape | null>(null);
	// Le contour en cours de tracé, point par point (null : on ne trace pas de contour)
	let outlineDraft = $state<Point[] | null>(null);

	// Formulaire des dimensions
	let widthInput = $state<number | null>(null);
	let lengthInput = $state<number | null>(null);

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
	// En édition, un simple clic pose un petit rond : un pied pour une plantation,
	// un pot de 40 cm pour un emplacement rond ; rien pour le reste
	const clickRadius = $derived(
		selectedPlanting ? 0.1 : selectedLocation && drawAs === 'circle' ? 0.2 : null
	);

	// Choisir un élément (depuis le menu ou en touchant le plan)
	function choose(key: string) {
		selectedKey = key;
		pendingMove = null;
		// Le contour : on le trace s'il n'existe pas encore
		outlineDraft = key === 'outline' && !plan?.outline ? [] : null;
		// Forme proposée : celle qu'il a déjà, sinon un cercle pour un pot, un rectangle sinon
		const location = plan?.locations.find((l) => `locations:${l.id}` === key);
		if (location) {
			drawAs = location.shape?.type ?? (location.kind === 'pot' ? 'circle' : 'rect');
		} else {
			drawAs = 'rect'; // zones et plantations : on glisse un rectangle
		}
	}

	// Choisir dans le menu de la barre d'édition : pour une plantation, on zoome sur son bac
	function chooseFromList(key: string) {
		choose(key);
		if (selectedPlanting && plantingLocation?.shape) focus = { ...plantingLocation.shape };
	}

	// La forme sur laquelle zoomer pour l'élément touché
	function zoomOnSelection() {
		const shape = selectedPlanting ? plantingLocation?.shape : selectedShape;
		if (shape) focus = { ...shape };
	}

	function startEditing() {
		editing = true;
		message = '';
		if (selectedKey === 'outline') choose('outline');
	}

	function stopEditing() {
		editing = false;
		outlineDraft = null;
		if (selectedKey === 'outline') selectedKey = '';
	}

	// --- Ce qui reste à placer ---
	// Les zones et emplacements du jardin (pas ceux de l'intérieur)
	const outdoorZones = $derived(plan ? plan.zones.filter((zone) => zone.exposure !== 'indoor') : []);
	const outdoorLocations = $derived(
		plan ? plan.locations.filter((location) => !isIndoor(location, plan!.zones)) : []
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
			// par rapport à lui (voir plan-geometry.ts)
			const location = plantingLocation;
			if (!location?.shape) return;
			const fitted =
				shape.type === 'rect'
					? clampRect(shape, bounds(location.shape))
					: contains(location.shape, center(shape))
						? shape
						: null;
			if (!fitted) {
				message = "La plantation doit rester dans son emplacement.";
				return;
			}
			await storeShape('plantings', selected.id, toRelative(fitted, location.shape));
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

	// --- Le contour du jardin ---
	// Un clic pendant le tracé : un sommet de plus, ou la fermeture du contour
	// si l'on a recliqué sur le premier point
	function handlePoint(point: Point) {
		if (!outlineDraft) return;
		const first = outlineDraft[0];
		if (first && outlineDraft.length >= 3 && point.x === first.x && point.y === first.y) {
			closeOutline();
			return;
		}
		outlineDraft = [...outlineDraft, point];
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

	async function closeOutline() {
		if (!outlineDraft || outlineDraft.length < 3) return;
		const points = outlineDraft;
		outlineDraft = null; // fini de tracer : les poignées apparaissent
		await saveOutline(points);
	}

	async function backToRectangle() {
		await saveOutline(null);
		outlineDraft = []; // on peut en tracer un nouveau tout de suite
	}

	load();
</script>

<p><a href={resolve('/jardins/[id]', { id: gardenId })}>← Au jardin aujourd'hui</a></p>
<h1>Plan du jardin</h1>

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
								disabled={!location?.shape || isIndoor(location, plan.zones)}
							>
								{planting.label} ({location?.name}){planting.shape ? '' : " · tout l'emplacement"}
							</option>
						{/each}
					</optgroup>
				</select>
			</label>

			{#if selected?.kind === 'outline'}
				{#if outlineDraft}
					<p class="hint">
						Clique chaque angle du jardin, dans l'ordre, en faisant le tour. Pour finir, clique sur le
						premier point (rose) ou sur « Fermer le contour ».
					</p>
					<div class="buttons">
						<button type="button" onclick={closeOutline} disabled={outlineDraft.length < 3}>
							Fermer le contour
						</button>
						<button
							type="button"
							class="secondary"
							onclick={() => (outlineDraft = outlineDraft!.slice(0, -1))}
							disabled={outlineDraft.length === 0}
						>
							Annuler le dernier point
						</button>
					</div>
				{:else}
					<p class="hint">
						Tire un rond blanc pour déplacer un angle ; tire un petit rond rouge, au milieu d'un côté,
						pour ajouter un angle.
					</p>
					<div class="buttons">
						<button type="button" class="secondary" onclick={() => (outlineDraft = [])}>
							Recommencer le contour
						</button>
						<button type="button" class="secondary" onclick={backToRectangle}>Revenir au rectangle</button>
					</div>
				{/if}
			{:else if selected}
				{#if selectedLocation}
					<fieldset>
						<legend>Forme</legend>
						<label class="inline"><input type="radio" value="rect" bind:group={drawAs} /> Rectangle</label>
						<label class="inline"><input type="radio" value="circle" bind:group={drawAs} /> Cercle</label>
					</fieldset>
				{/if}
				<p class="hint">
					{#if selectedPlanting}
						Clique là où la plante est (un rond de 20 cm), ou glisse pour tracer un rang.
					{:else if drawAs === 'circle'}
						Appuie au centre et glisse jusqu'au bord. Un simple clic pose un pot de 40 cm.
					{:else}
						Glisse d'un coin à l'autre pour tracer le rectangle.
					{/if}
					{#if selectedShape}
						Pour le déplacer, fais glisser la forme rouge ; pour changer sa taille, tire un rond blanc.
					{/if}
				</p>
				{#if selectedShape}
					<div class="buttons">
						<button type="button" class="secondary" onclick={() => storeShape(selected.kind as PlanItemKind, selected.id, null)}>
							Retirer du plan
						</button>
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
	{:else}
		<p>
			<button type="button" onclick={startEditing}>Modifier le plan</button>
			{#if notPlacedCount > 0}
				<small>{notPlacedCount} zone(s) ou emplacement(s) pas encore placé(s).</small>
			{/if}
		</p>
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

	<!-- Le plan, plus large que la colonne de texte sur un grand écran -->
	<div class="plan-wide">
		<GardenPlan
			width={plan.width!}
			length={plan.length!}
			outline={plan.outline}
			zones={plan.zones}
			locations={plan.locations}
			plantings={plan.plantings}
			{selected}
			{editing}
			{drawAs}
			{clickRadius}
			{focus}
			{outlineDraft}
			onselect={(item) => choose(item ? `${item.kind}:${item.id}` : '')}
			ondraw={handleDraw}
			onpoint={handlePoint}
			onoutline={saveOutline}
		/>
	</div>

	<p class="legend">
		<span class="swatch sun"></span> Plein soleil
		<span class="swatch part_shade"></span> Mi-ombre
		<span class="swatch shade"></span> Ombre
		<span class="swatch active"></span> En place
		<span class="swatch planned"></span> Prévue
		· 1 carreau = 1 m
	</p>

	<!-- Ce qu'on a touché sur le plan (hors édition) -->
	{#if !editing && selected && selected.kind !== 'outline'}
		<section class="toolbar">
			{#if selectedZone}
				<h2>{selectedZone.name}</h2>
				{#if selectedZone.exposure}<p>{exposureLabels[selectedZone.exposure]}</p>{/if}
			{:else if selectedLocation}
				<h2>{selectedLocation.name} <small>({kindLabels[selectedLocation.kind]})</small></h2>
				<ul>
					{#each plan.plantings.filter((p) => p.location_id === selectedLocation.id) as planting (planting.id)}
						<li>
							<a href={resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId: planting.id })}>
								{planting.label}
							</a>
							· {statusLabels[planting.status]}
						</li>
					{:else}
						<li>Rien pour l'instant.</li>
					{/each}
				</ul>
				<p>
					<a href={resolve(`/jardins/[id]/plantations/nouvelle?emplacement=${selectedLocation.id}`, { id: gardenId })}>
						+ Planter ici
					</a>
				</p>
			{:else if selectedPlanting}
				<h2>{selectedPlanting.label}</h2>
				<p>{statusLabels[selectedPlanting.status]} · {plantingLocation?.name}</p>
				<p>
					<a href={resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId: selectedPlanting.id })}>
						Ouvrir la fiche
					</a>
				</p>
			{/if}
			<div class="buttons">
				{#if selectedShape || plantingLocation?.shape}
					<button type="button" class="secondary" onclick={zoomOnSelection}>Zoomer ici</button>
				{/if}
				<button type="button" class="secondary" onclick={startEditing}>Modifier sur le plan</button>
			</div>
		</section>
	{/if}

	{#if indoorLocations.length > 0}
		<p>
			<small>
				À l'intérieur, donc absents du plan :
				{indoorLocations.map((location) => location.name).join(', ')}. Pour les ressortir, enregistre
				leur déplacement dans les <a href={resolve('/jardins/[id]/reglages', { id: gardenId })}>réglages</a>.
			</small>
		</p>
	{/if}

	<details>
		<summary>Taille du cadre</summary>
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
	.plan-wide {
		width: min(95vw, 64rem);
		margin-left: calc(50% - min(47.5vw, 32rem));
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
		gap: 0.5rem;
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

	.legend {
		font-size: 0.85rem;
		color: var(--muted);
	}
	.swatch {
		display: inline-block;
		width: 0.9rem;
		height: 0.9rem;
		border: 1px solid var(--border);
		vertical-align: middle;
		margin-left: 0.4rem;
	}
	.swatch.sun {
		background: #f6e7ae;
	}
	.swatch.part_shade {
		background: #e3e9c9;
	}
	.swatch.shade {
		background: #cfdcd2;
	}
	.swatch.active {
		background: rgba(63, 107, 58, 0.55);
	}
	.swatch.planned {
		background: rgba(63, 107, 58, 0.15);
		border: 1.5px dashed var(--accent);
	}
</style>
