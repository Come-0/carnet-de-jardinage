<!-- Fiche d'une plantation : conditions de départ, récoltes et journal -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import {
		getPlanting,
		statusLabels,
		originLabels,
		type Planting
	} from '#lib/data/plantings.ts';
	import {
		listJournal,
		addJournalEntry,
		journalKindLabels,
		type JournalEntry,
		type JournalKind
	} from '#lib/data/journal.ts';
	import { listHarvests, addHarvest, totalsByUnit, type Harvest } from '#lib/data/harvests.ts';
	import { today, formatDate, formatNumber } from '#lib/format.ts';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);
	const plantingId = $derived(params.plantingId); // le [plantingId] de l'adresse

	let planting = $state<Planting | null>(null);
	let journal = $state<JournalEntry[]>([]);
	let harvests = $state<Harvest[]>([]);
	let message = $state('');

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

	async function load() {
		try {
			planting = await getPlanting(plantingId);
			harvests = await listHarvests(plantingId);
			journal = await listJournal(plantingId);
		} catch (error) {
			message = (error as Error).message;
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
			await addJournalEntry(plantingId, {
				entry_on: entryDate,
				kind: entryKind,
				body: entryBody || null
			});
			journal = await listJournal(plantingId);
			message = 'Entrée ajoutée au journal.';
			entryKind = 'note';
			entryBody = '';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			entryBusy = false;
		}
	}

	load();
</script>

<p><a href={resolve('/jardins/[id]', { id: gardenId })}>← Retour au jardin</a></p>

{#if planting}
	<h1>{planting.species_name} {planting.variety_name}</h1>
	<p>{statusLabels[planting.status]}</p>

	<h2>Conditions de départ</h2>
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
		<button type="submit" disabled={entryBusy}>Ajouter au journal</button>
	</form>

	<ul>
		{#each journal as entry (entry.id)}
			<li>
				<strong>{formatDate(entry.entry_on)}</strong> · {journalKindLabels[entry.kind]}
				{#if entry.body}<br />{entry.body}{/if}
			</li>
		{:else}
			<li>Le journal est vide.</li>
		{/each}
	</ul>
{/if}

{#if message}
	<p>{message}</p>
{/if}
