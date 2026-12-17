<!-- Fiche d'une plantation : conditions de départ, récoltes, journal et bilan -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import {
		getPlanting,
		markAsPlanted,
		saveReview,
		updatePlantingConditions,
		deletePlanting,
		statusLabels,
		originLabels,
		type Planting,
		type PlantingOrigin
	} from '#lib/data/plantings.ts';
	import {
		listPlantableVarieties,
		varietyLabel,
		isDangerous,
		toxicityLabels,
		type Variety
	} from '#lib/data/catalog.ts';
	import { listLocations, type GardenLocation } from '#lib/data/locations.ts';
	import {
		listJournal,
		addJournalEntry,
		deleteJournalEntry,
		journalKindLabels,
		type JournalEntry,
		type JournalKind
	} from '#lib/data/journal.ts';
	import { listHarvests, addHarvest, deleteHarvest, totalsByUnit, type Harvest } from '#lib/data/harvests.ts';
	import ConfirmButton from '#lib/components/ConfirmButton.svelte';
	import { goto } from '$app/navigation';
	import { uploadPhoto, photoUrls } from '#lib/data/photos.ts';
	import { compressImage } from '#lib/image.ts';
	import { saveShape } from '#lib/data/plan.ts';
	import PlantingPlacer from '#lib/components/PlantingPlacer.svelte';
	import type { Shape } from '#lib/plan-geometry.ts';
	import { today, formatDate, formatNumber } from '#lib/format.ts';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);
	const plantingId = $derived(params.plantingId); // le [plantingId] de l'adresse

	let planting = $state<Planting | null>(null);
	let journal = $state<JournalEntry[]>([]);
	let harvests = $state<Harvest[]>([]);
	let message = $state('');

	// Enregistre la place de la plantation sur le plan, dès qu'on la change
	async function savePosition(shape: Shape | null) {
		try {
			await saveShape('plantings', plantingId, shape);
			message = 'Place sur le plan enregistrée.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Les totaux récoltés, unité par unité, recalculés dès que `harvests` change
	const totals = $derived(totalsByUnit(harvests));

	// --- Formulaire « nouvelle récolte » ---
	let harvestDate = $state(today());
	let harvestQuantity = $state<number | null>(null);
	let harvestUnit = $state('');
	let harvestQuality = $state<number | null>(null);
	let harvestNote = $state('');
	let harvestBusy = $state(false);

	// --- Formulaire « nouvelle entrée de journal » ---
	let entryDate = $state(today());
	let entryKind = $state<JournalKind>('note');
	let entryBody = $state('');
	let entryBusy = $state(false);
	// La case « photo » elle-même : bind:this range l'élément HTML dans cette variable,
	// pour lire le fichier choisi (photoInput.files) et vider la case après l'envoi.
	let photoInput = $state<HTMLInputElement>();

	// Les adresses affichables des photos du journal : chemin → adresse
	let urls = $state<Record<string, string>>({});

	// --- Formulaire « marquer comme plantée » (pour une plantation prévue) ---
	let plantedDate = $state(today());
	let plantedBusy = $state(false);

	// --- Modification des conditions de départ ---
	let editingConditions = $state(false);
	let varietyOptions = $state<Variety[]>([]); // chargées à l'ouverture du formulaire
	let locationOptions = $state<GardenLocation[]>([]);
	let condVarietyId = $state('');
	let condLocationId = $state('');
	let condDate = $state('');
	let condOrigin = $state<PlantingOrigin | null>(null);
	let condCount = $state<number | null>(null);

	// --- Formulaire du bilan ---
	let reviewStatus = $state<'finished' | 'dead'>('finished');
	let reviewEndedOn = $state(today());
	let reviewEndCause = $state('');
	let reviewRating = $state<number | null>(null);
	let reviewRedo = $state<boolean | null>(null);
	let reviewText = $state('');
	let reviewBusy = $state(false);

	async function load() {
		try {
			planting = await getPlanting(plantingId);
			fillReviewForm(planting);
			harvests = await listHarvests(plantingId);
			await loadJournal();
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Charge le journal, puis les adresses de ses photos
	async function loadJournal() {
		journal = await listJournal(plantingId);
		// Les chemins des entrées qui ont une photo.
		// `.filter((path) => path !== null)` écarte les entrées sans photo.
		const paths = journal.map((entry) => entry.photo_path).filter((path) => path !== null);
		urls = await photoUrls(paths);
	}

	// Préremplit le formulaire du bilan avec ce qui est déjà enregistré,
	// pour pouvoir le corriger. Sans bilan, on part de valeurs par défaut.
	function fillReviewForm(p: Planting) {
		reviewStatus = p.status === 'dead' ? 'dead' : 'finished';
		reviewEndedOn = p.ended_on ?? today();
		reviewEndCause = p.end_cause ?? '';
		reviewRating = p.rating;
		reviewRedo = p.redo;
		reviewText = p.review ?? '';
	}

	// Ouvre le formulaire, prérempli avec les conditions actuelles
	async function startEditingConditions() {
		if (!planting) return;
		message = '';
		try {
			varietyOptions = await listPlantableVarieties();
			locationOptions = await listLocations(gardenId);
		} catch (error) {
			message = (error as Error).message;
			return;
		}
		condVarietyId = planting.variety_id;
		condLocationId = planting.location_id;
		condDate = planting.planted_on;
		condOrigin = planting.origin;
		condCount = planting.plant_count;
		editingConditions = true;
	}

	async function handleSaveConditions(event: SubmitEvent) {
		event.preventDefault();
		if (!planting) return;
		message = '';
		try {
			await updatePlantingConditions(
				plantingId,
				{
					variety_id: condVarietyId,
					location_id: condLocationId,
					planted_on: condDate,
					origin: condOrigin,
					plant_count: condCount || null
				},
				condLocationId !== planting.location_id // changement d'emplacement ?
			);
			planting = await getPlanting(plantingId);
			editingConditions = false;
			message = 'Conditions modifiées.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// --- Suppressions ---
	async function handleDeleteEntry(entry: JournalEntry) {
		try {
			await deleteJournalEntry(entry);
			await loadJournal();
			message = 'Entrée supprimée.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleDeleteHarvest(harvest: Harvest) {
		try {
			await deleteHarvest(harvest.id);
			harvests = await listHarvests(plantingId);
			message = 'Récolte supprimée.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleDeletePlanting() {
		try {
			await deletePlanting(plantingId);
			await goto(resolve('/jardins/[id]', { id: gardenId }));
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleMarkPlanted(event: SubmitEvent) {
		event.preventDefault();
		plantedBusy = true;
		message = '';
		try {
			await markAsPlanted(plantingId, plantedDate);
			planting = await getPlanting(plantingId);
			message = 'La plantation est maintenant en place.';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			plantedBusy = false;
		}
	}

	async function handleSaveReview(event: SubmitEvent) {
		event.preventDefault();
		reviewBusy = true;
		message = '';
		try {
			await saveReview(plantingId, {
				status: reviewStatus,
				ended_on: reviewEndedOn,
				end_cause: reviewEndCause || null,
				rating: reviewRating,
				redo: reviewRedo,
				review: reviewText || null
			});
			planting = await getPlanting(plantingId);
			message = 'Bilan enregistré.';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			reviewBusy = false;
		}
	}

	async function handleAddHarvest(event: SubmitEvent) {
		event.preventDefault();
		harvestBusy = true;
		message = '';
		try {
			await addHarvest(plantingId, {
				harvested_on: harvestDate,
				quantity: harvestQuantity ?? null,
				unit: harvestUnit || null,
				quality: harvestQuality,
				note: harvestNote || null
			});
			harvests = await listHarvests(plantingId);
			message = 'Récolte enregistrée.';
			// On garde la date et l'unité : pratique pour noter plusieurs récoltes d'affilée
			harvestQuantity = null;
			harvestQuality = null;
			harvestNote = '';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			harvestBusy = false;
		}
	}

	async function handleAddEntry(event: SubmitEvent) {
		event.preventDefault();
		entryBusy = true;
		message = '';
		try {
			// Une photo a-t-elle été choisie ? `?.[0]` : le premier fichier, s'il y en a un
			const file = photoInput?.files?.[0];
			let photoPath: string | null = null;
			if (file) {
				message = 'Envoi de la photo…';
				const compressed = await compressImage(file);
				photoPath = await uploadPhoto(gardenId, plantingId, compressed);
			}
			await addJournalEntry(plantingId, {
				entry_on: entryDate,
				kind: entryKind,
				body: entryBody || null,
				photo_path: photoPath
			});
			await loadJournal();
			message = 'Entrée ajoutée au journal.';
			entryKind = 'note';
			entryBody = '';
			if (photoInput) photoInput.value = ''; // vide la case photo
		} catch (error) {
			message = (error as Error).message;
		} finally {
			entryBusy = false;
		}
	}

	load();
</script>


{#if planting}
	<h1>
		<!-- Le nom mène à la fiche variété, qui compare toutes ses plantations -->
		<a href={resolve('/catalogue/[varietyId]', { varietyId: planting.variety_id })}>
			{planting.variety_name === 'Commune'
				? planting.species_name
				: `${planting.species_name} ${planting.variety_name}`}
		</a>
	</h1>
	<p>{statusLabels[planting.status]}</p>

	<!-- La zone de danger de la variété, si elle est toxique ou irritante -->
	{#if isDangerous(planting.variety_toxicity)}
		<aside class="danger" role="note">
			<strong>⚠ {toxicityLabels[planting.variety_toxicity!]}</strong>
			{#if planting.variety_toxicity_notes}<p>{planting.variety_toxicity_notes}</p>{/if}
		</aside>
	{/if}

	<h2>Conditions de départ</h2>
	{#if editingConditions}
		<form onsubmit={handleSaveConditions}>
			<label>
				Variété
				<select bind:value={condVarietyId}>
					{#each varietyOptions as variety (variety.id)}
						<option value={variety.id}>{varietyLabel(variety)}</option>
					{/each}
				</select>
			</label>
			<label>
				Emplacement
				<select bind:value={condLocationId}>
					{#each locationOptions as location (location.id)}
						<option value={location.id}>{location.name}</option>
					{/each}
				</select>
			</label>
			{#if condLocationId !== planting.location_id}
				<p class="hint">Changer d'emplacement efface la place de la plantation sur le plan.</p>
			{/if}
			<label>
				{planting.status === 'planned' ? 'Prévue le' : 'Plantée le'}
				<input type="date" bind:value={condDate} required />
			</label>
			<label>
				Origine
				<select bind:value={condOrigin}>
					<option value={null}>Non précisée</option>
					{#each Object.entries(originLabels) as [code, label] (code)}
						<option value={code}>{label}</option>
					{/each}
				</select>
			</label>
			<label>
				Nombre de pieds
				<input type="number" min="1" bind:value={condCount} />
			</label>
			<div class="buttons">
				<button type="submit">Enregistrer</button>
				<button type="button" class="secondary" onclick={() => (editingConditions = false)}>Annuler</button>
			</div>
		</form>
	{:else}
		<ul>
			<li>Emplacement : {planting.location_name}</li>
			<li>
				{planting.status === 'planned' ? 'Prévue le' : 'Plantée le'}
				{formatDate(planting.planted_on)}
			</li>
			{#if planting.origin}
				<li>Origine : {originLabels[planting.origin]}</li>
			{/if}
			{#if planting.plant_count}
				<li>Nombre de pieds : {planting.plant_count}</li>
			{/if}
		</ul>
		<div class="buttons">
			{#if planting.variety_link}
				<!-- Le lien de la variété (catalogue), ouvert dans un nouvel onglet -->
				<a class="pill" href={planting.variety_link} target="_blank" rel="noreferrer">Conseils de culture ↗</a>
			{/if}
			<button type="button" class="secondary small" onclick={startEditingConditions}>Modifier</button>
		</div>
	{/if}

	<!-- Une plantation prévue : on peut indiquer qu'elle est faite -->
	{#if planting.status === 'planned'}
		<form onsubmit={handleMarkPlanted}>
			<label>
				Plantée le
				<input type="date" bind:value={plantedDate} required />
			</label>
			<button type="submit" disabled={plantedBusy}>C'est planté !</button>
		</form>
	{/if}

	<!-- La place sur le plan, tant que la plantation est prévue ou en place -->
	{#if planting.status === 'planned' || planting.status === 'active'}
		<h2>Sur le plan</h2>
		<!--
			{#key …} recrée ce qu'il contient quand la valeur change : si l'emplacement
			de la plantation change, le plan repart de zéro avec le nouvel emplacement.
		-->
		{#key planting.location_id}
			<PlantingPlacer
			{gardenId}
			{plantingId}
			locationId={planting.location_id}
			shape={null}
			label={planting.variety_name === 'Commune'
				? planting.species_name
				: `${planting.species_name} ${planting.variety_name}`}
			status={planting.status}
			allowLocationChange={false}
			onchange={savePosition}
		/>
		{/key}
	{/if}

	<h2>Récoltes</h2>
	{#if totals.length > 0}
		<p>Total récolté :</p>
		<ul>
			{#each totals as total (total.unit)}
				<!-- Avec le nombre de pieds, on ramène aussi la récolte à un rendement par pied -->
				<li>
					<strong>{formatNumber(total.total)} {total.unit}</strong>
					{#if planting.plant_count}
						({formatNumber(total.total / planting.plant_count)} {total.unit} par pied)
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	<ul>
		{#each harvests as harvest (harvest.id)}
			<li>
				{formatDate(harvest.harvested_on)} :
				{#if harvest.quantity !== null}{formatNumber(harvest.quantity)} {harvest.unit ?? ''}{/if}
				{#if harvest.quality} · qualité {harvest.quality}/5{/if}
				{#if harvest.note} · {harvest.note}{/if}
				<ConfirmButton question="Supprimer la récolte ?" onconfirm={() => handleDeleteHarvest(harvest)} />
			</li>
		{:else}
			<li>Aucune récolte pour l'instant.</li>
		{/each}
	</ul>

	<form onsubmit={handleAddHarvest}>
		<label>
			Date
			<input type="date" bind:value={harvestDate} required />
		</label>
		<label>
			Quantité
			<!-- step="any" autorise les décimales (1,5 kg) -->
			<input type="number" min="0" step="any" bind:value={harvestQuantity} />
		</label>
		<label>
			Unité
			<input type="text" bind:value={harvestUnit} placeholder="kg, pièces, bottes…" />
		</label>
		<label>
			Qualité
			<select bind:value={harvestQuality}>
				<option value={null}>Non notée</option>
				<option value={1}>1 – décevante</option>
				<option value={2}>2</option>
				<option value={3}>3 – correcte</option>
				<option value={4}>4</option>
				<option value={5}>5 – excellente</option>
			</select>
		</label>
		<label>
			Note
			<input type="text" bind:value={harvestNote} />
		</label>
		<button type="submit" disabled={harvestBusy}>Ajouter la récolte</button>
	</form>

	<h2>Journal</h2>
	<form onsubmit={handleAddEntry}>
		<label>
			Date
			<input type="date" bind:value={entryDate} required />
		</label>
		<label>
			Type
			<select bind:value={entryKind}>
				{#each Object.entries(journalKindLabels) as [code, label] (code)}
					<option value={code}>{label}</option>
				{/each}
			</select>
		</label>
		<label>
			Texte
			<!-- <textarea> : une case de texte sur plusieurs lignes -->
			<textarea bind:value={entryBody} rows="3"></textarea>
		</label>
		<label>
			Photo
			<!-- accept="image/*" : le téléphone propose l'appareil photo ou la galerie -->
			<input type="file" accept="image/*" bind:this={photoInput} />
		</label>
		<button type="submit" disabled={entryBusy}>Ajouter au journal</button>
	</form>

	<ul>
		{#each journal as entry (entry.id)}
			<li>
				<strong>{formatDate(entry.entry_on)}</strong> · {journalKindLabels[entry.kind]}
				{#if entry.body}<br />{entry.body}{/if}
				{#if entry.photo_path && urls[entry.photo_path]}
					<!-- Toucher la photo l'ouvre en grand dans un nouvel onglet -->
					<a href={urls[entry.photo_path]} target="_blank" rel="noreferrer">
						<img class="journal-photo" src={urls[entry.photo_path]} alt="Photo du {formatDate(entry.entry_on)}" />
					</a>
				{/if}
				<ConfirmButton question="Supprimer l'entrée ?" onconfirm={() => handleDeleteEntry(entry)} />
			</li>
		{:else}
			<li>Le journal est vide.</li>
		{/each}
	</ul>

	<!-- Le bilan, comme la conclusion d'une manip. Pas de bilan pour une plantation prévue. -->
	{#if planting.status !== 'planned'}
		<h2>Bilan</h2>

		{#if planting.status === 'finished' || planting.status === 'dead'}
			<ul>
				{#if planting.ended_on}<li>Fin le {formatDate(planting.ended_on)}</li>{/if}
				{#if planting.end_cause}<li>Cause : {planting.end_cause}</li>{/if}
				{#if planting.rating}<li>Note : {planting.rating}/5</li>{/if}
				{#if planting.redo !== null}<li>À refaire : {planting.redo ? 'oui' : 'non'}</li>{/if}
				{#if planting.review}<li>{planting.review}</li>{/if}
			</ul>
			<h3>Modifier le bilan</h3>
		{:else}
			<p>
				Quand la plantation est terminée (arrachée en fin de saison) ou morte, note ici
				comment elle s'est passée.
			</p>
		{/if}

		<form onsubmit={handleSaveReview}>
			<label>
				Issue
				<select bind:value={reviewStatus}>
					<option value="finished">Terminée normalement</option>
					<option value="dead">Morte</option>
				</select>
			</label>
			<label>
				Fin le
				<input type="date" bind:value={reviewEndedOn} required />
			</label>
			<label>
				Cause probable
				<input
					type="text"
					bind:value={reviewEndCause}
					placeholder="fin de saison, gel, mildiou, limaces…"
				/>
			</label>
			<label>
				Note
				<select bind:value={reviewRating}>
					<option value={null}>Non notée</option>
					<option value={1}>1 – échec</option>
					<option value={2}>2</option>
					<option value={3}>3 – correct</option>
					<option value={4}>4</option>
					<option value={5}>5 – excellent</option>
				</select>
			</label>
			<label>
				À refaire ?
				<select bind:value={reviewRedo}>
					<option value={null}>Je ne sais pas encore</option>
					<option value={true}>Oui</option>
					<option value={false}>Non</option>
				</select>
			</label>
			<label>
				Commentaire
				<textarea bind:value={reviewText} rows="3"></textarea>
			</label>
			<button type="submit" disabled={reviewBusy}>Enregistrer le bilan</button>
		</form>
	{/if}

	<!-- Supprimer la plantation : une erreur de saisie, un doublon… -->
	<p class="delete-planting">
		<ConfirmButton
			label="Supprimer cette plantation"
			question="Supprimer la plantation, son journal, ses récoltes et ses photos ?"
			onconfirm={handleDeletePlanting}
		/>
	</p>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	.buttons {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.hint {
		color: var(--muted);
		font-size: 0.9rem;
		margin: 0;
	}
	.delete-planting {
		margin: 2.5rem 0 1rem;
	}
</style>
