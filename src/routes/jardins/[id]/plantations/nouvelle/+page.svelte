<!--
	Nouvelle plantation : le formulaire « ajout rapide ».
	Une plante pas encore dans le catalogue ? Le bouton « + Nouvelle plante »
	ouvre l'ajout express (QuickPlant) juste au-dessus : la plante est créée,
	puis choisie d'office, sans quitter la page.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import { listLocations, type GardenLocation } from '#lib/data/locations.ts';
	import { listPlantableVarieties, varietyLabel, type Variety } from '#lib/data/catalog.ts';
	import {
		createPlanting,
		originLabels,
		type PlantingStatus,
		type PlantingOrigin
	} from '#lib/data/plantings.ts';
	import { today } from '#lib/format.ts';
	import { getSeed, setUsedUp, seedLabel, type Seed } from '#lib/data/seeds.ts';
	import PlantingPlacer from '#lib/components/PlantingPlacer.svelte';
	import QuickPlant from '#lib/components/QuickPlant.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { Shape } from '#lib/plan-geometry.ts';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);

	let locations = $state<GardenLocation[]>([]);
	let varieties = $state<Variety[]>([]);
	let loaded = $state(false); // passe à true quand les listes sont chargées
	let addingPlant = $state(false); // l'ajout express d'une plante est-il ouvert ?
	let message = $state('');
	let busy = $state(false);

	// --- Les champs du formulaire ---
	// L'emplacement peut être prérempli par l'adresse de la page :
	// le lien « + Planter ici » ouvre …/nouvelle?emplacement=<id de l'emplacement>.
	// page.url.searchParams lit ce qui suit le « ? » dans l'adresse.
	let locationId = $state<string | null>(page.url.searchParams.get('emplacement'));
	let varietyId = $state<string | null>(null);
	let status = $state<PlantingStatus>('active'); // « en place » par défaut
	let plantedOn = $state(today()); // aujourd'hui par défaut
	let origin = $state<PlantingOrigin | null>(null);
	let plantCount = $state<number | null>(null);
	// La place sur le plan (facultative), relative à l'emplacement
	let plantingShape = $state<Shape | null>(null);

	// Venue de la page Graines (bouton « Semer ») : …/nouvelle?graines=<id du sachet>
	const seedId = page.url.searchParams.get('graines');
	let seed = $state<Seed | null>(null);
	let seedUsedUp = $state(false); // « sachet épuisé après ce semis »

	// Le nom affiché sur le plan : l'espèce, et la variété sauf si c'est « Commune »
	const chosenVariety = $derived(varieties.find((variety) => variety.id === varietyId));
	const plantingLabel = $derived(
		!chosenVariety
			? ''
			: chosenVariety.name === 'Commune'
				? chosenVariety.species_name
				: `${chosenVariety.species_name} ${chosenVariety.name}`
	);

	async function load() {
		try {
			locations = await listLocations(gardenId);
			varieties = await listPlantableVarieties();
			// Un semis depuis le stock : variété et origine déjà remplies
			if (seedId) {
				seed = await getSeed(seedId);
				varietyId = seed.variety_id;
				origin = seed.sow_method === 'direct' ? 'direct_sown' : 'home_sown';
			}
		} catch (error) {
			message = (error as Error).message;
		} finally {
			loaded = true;
		}
	}

	// Une plante vient d'être ajoutée au catalogue : on relit la liste et on la choisit
	async function handleQuickAdded(newVarietyId: string) {
		varieties = await listPlantableVarieties();
		varietyId = newVarietyId;
		addingPlant = false;
		message = `${plantingLabel} : ajoutée au catalogue et choisie.`;
	}

	async function handleCreate(event: SubmitEvent) {
		event.preventDefault();
		if (!varietyId || !locationId) {
			message = 'Choisis une variété et un emplacement.';
			return;
		}
		busy = true;
		message = '';
		try {
			const plantingId = await createPlanting(gardenId, {
				location_id: locationId,
				variety_id: varietyId,
				status,
				planted_on: plantedOn,
				origin,
				// Une case nombre vidée peut donner `undefined` : `?? null` le remplace par null
				plant_count: plantCount ?? null,
				shape: plantingShape
			});
			if (seed && seedUsedUp) await setUsedUp(seed.id, true);
			// goto change de page depuis le code, comme un clic sur un lien :
			// on ouvre directement la fiche de la plantation qu'on vient de créer.
			await goto(resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId }));
		} catch (error) {
			message = (error as Error).message;
		} finally {
			busy = false;
		}
	}

	load();
</script>


<h1>Nouvelle plantation</h1>

{#if seed}
	<!-- Un semis depuis le stock de graines -->
	<p class="seed-note">
		Semis de tes graines : <strong>{seedLabel(seed)}</strong>{seed.quantity ? ` (${seed.quantity})` : ''}.
	</p>
{/if}

{#if loaded && locations.length === 0}
	<p>
		Ce jardin n'a encore aucun emplacement. Crée-en un dans les
		<a href={resolve('/jardins/[id]/reglages', { id: gardenId })}>réglages du jardin</a>.
	</p>
{:else if loaded}
	<!-- Catalogue vide, ou bouton « + Nouvelle plante » : l'ajout express -->
	{#if addingPlant || varieties.length === 0}
		<QuickPlant
			{varieties}
			onadded={handleQuickAdded}
			oncancel={varieties.length > 0 ? () => (addingPlant = false) : undefined}
		/>
	{/if}
	<form onsubmit={handleCreate}>
		<label>
			Variété
			<select bind:value={varietyId}>
				<option value={null}>Choisir…</option>
				{#each varieties as variety (variety.id)}
					<option value={variety.id}>{varietyLabel(variety)}</option>
				{/each}
			</select>
		</label>
		{#if !addingPlant && varieties.length > 0}
			<button type="button" class="secondary small add-button new-plant" onclick={() => (addingPlant = true)}>
				<Icon name="plus" size={18} /> Nouvelle plante
			</button>
		{/if}

		<label>
			Emplacement
			<!-- Changer d'emplacement efface la place choisie sur le plan dans l'ancien -->
			<select bind:value={locationId} onchange={() => (plantingShape = null)}>
				<option value={null}>Choisir…</option>
				{#each locations as location (location.id)}
					<option value={location.id}>{location.name}</option>
				{/each}
			</select>
		</label>

		<!--
			Un <fieldset> regroupe des éléments d'un formulaire sous un titre (<legend>).
			Le plan peut aussi choisir l'emplacement : bind:locationId relie les deux.
		-->
		<fieldset>
			<legend>Où exactement ? (facultatif)</legend>
			<PlantingPlacer
				{gardenId}
				bind:locationId
				bind:shape={plantingShape}
				label={plantingLabel}
				{status}
			/>
		</fieldset>

		<label>
			Statut
			<select bind:value={status}>
				<option value="active">En place (déjà planté)</option>
				<option value="planned">Prévue (à planter)</option>
			</select>
		</label>

		<label>
			<!-- Le texte de l'étiquette change selon le statut choisi -->
			{status === 'planned' ? 'Date prévue' : 'Date de plantation'}
			<input type="date" bind:value={plantedOn} required />
		</label>

		<label>
			Origine du plant
			<select bind:value={origin}>
				<option value={null}>Non précisée</option>
				<!--
					Object.entries(originLabels) transforme le dictionnaire en liste de paires
					[code, texte] : [['home_sown', 'Semis en godet'], ['direct_sown', …], …].
					`as [code, label]` range chaque paire dans deux variables.
				-->
				{#each Object.entries(originLabels) as [code, label] (code)}
					<option value={code}>{label}</option>
				{/each}
			</select>
		</label>

		<label>
			Nombre de pieds
			<input type="number" min="1" bind:value={plantCount} />
		</label>

		{#if seed}
			<label>
				<input type="checkbox" bind:checked={seedUsedUp} /> Plus de graines après ce semis (sachet épuisé)
			</label>
		{/if}
		<button type="submit" disabled={busy}>Enregistrer la plantation</button>
	</form>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	fieldset {
		border: none;
		padding: 0;
		margin: 0;
		min-width: 0; /* sinon un fieldset refuse de rétrécir sous la largeur du plan */
	}
	.seed-note {
		padding: 0.5rem 0.8rem;
		background: var(--note-bg);
		border-radius: var(--radius);
	}
	.new-plant {
		justify-self: start;
		margin-top: -0.4rem;
	}
	legend {
		font-weight: 600;
		font-size: 0.95rem;
		margin-bottom: 0.25rem;
	}
</style>
