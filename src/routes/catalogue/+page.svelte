<!-- Mon catalogue : les espèces et les variétés que je cultive -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { session } from '#lib/session.svelte.ts';
	import {
		listMySpecies,
		createSpecies,
		createVariety,
		type Species
	} from '#lib/data/catalog.ts';

	let speciesList = $state<Species[]>([]);
	let message = $state('');

	// --- Formulaire « nouvelle espèce » ---
	let speciesName = $state('');
	let speciesCategory = $state('');
	let speciesBusy = $state(false);

	// --- Formulaire « nouvelle variété » ---
	let varietySpeciesId = $state<string | null>(null);
	let varietyName = $state('');
	let varietyNotes = $state('');
	let varietyBusy = $state(false);

	async function load() {
		// Le layout n'affiche cette page qu'une fois connecté, donc session.user existe.
		// Ce test rassure TypeScript, qui ne peut pas le savoir.
		if (!session.user) return;
		try {
			speciesList = await listMySpecies(session.user.id);
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleCreateSpecies(event: SubmitEvent) {
		event.preventDefault();
		speciesBusy = true;
		message = '';
		try {
			await createSpecies(speciesName, speciesCategory);
			await load();
			message = `${speciesName} a été ajoutée au catalogue.`;
			speciesName = '';
			speciesCategory = '';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			speciesBusy = false;
		}
	}

	async function handleCreateVariety(event: SubmitEvent) {
		event.preventDefault();
		if (!varietySpeciesId) {
			message = 'Choisis une espèce.';
			return;
		}
		varietyBusy = true;
		message = '';
		try {
			await createVariety(varietySpeciesId, varietyName, varietyNotes);
			await load();
			message = `${varietyName} a été ajoutée.`;
			// On garde l'espèce choisie : pratique pour ajouter plusieurs variétés d'affilée
			varietyName = '';
			varietyNotes = '';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			varietyBusy = false;
		}
	}

	load();
</script>

<p><a href={resolve('/')}>← Mes jardins</a></p>

<h1>Mon catalogue</h1>
<p>
	Les espèces et variétés que tu cultives. Le catalogue est attaché à ton compte, pas à un jardin.
	Chaque espèce reçoit automatiquement une variété « Commune » : choisis-la quand tu ne connais pas
	la variété.
</p>

{#each speciesList as species (species.id)}
	<h2>
		{species.name}
		{#if species.category}<small>({species.category})</small>{/if}
	</h2>
	<ul>
		{#each species.varieties as variety (variety.id)}
			<li>
				<!-- Chaque variété mène à sa fiche, qui compare toutes ses plantations -->
				<a href={resolve('/catalogue/[varietyId]', { varietyId: variety.id })}>{variety.name}</a>
				{#if variety.notes}: {variety.notes}{/if}
			</li>
		{:else}
			<li>Aucune variété pour l'instant.</li>
		{/each}
	</ul>
{:else}
	<p>Ton catalogue est vide : commence par ajouter une espèce, par exemple « Tomate ».</p>
{/each}

<h2>Nouvelle espèce</h2>
<form onsubmit={handleCreateSpecies}>
	<label>
		Nom
		<input type="text" bind:value={speciesName} required />
	</label>
	<label>
		Catégorie
		<input type="text" bind:value={speciesCategory} placeholder="légume, aromatique, fleur…" />
	</label>
	<button type="submit" disabled={speciesBusy}>Ajouter l'espèce</button>
</form>

<!-- On ne peut ajouter une variété que s'il existe au moins une espèce -->
{#if speciesList.length > 0}
	<h2>Nouvelle variété</h2>
	<form onsubmit={handleCreateVariety}>
		<label>
			Espèce
			<select bind:value={varietySpeciesId}>
				<option value={null}>Choisir…</option>
				{#each speciesList as species (species.id)}
					<option value={species.id}>{species.name}</option>
				{/each}
			</select>
		</label>
		<label>
			Variété
			<input type="text" bind:value={varietyName} required />
		</label>
		<label>
			Notes
			<input type="text" bind:value={varietyNotes} placeholder="précoce, résistante au mildiou…" />
		</label>
		<button type="submit" disabled={varietyBusy}>Ajouter la variété</button>
	</form>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}
