<!-- Mon catalogue : les espèces et les variétés que je cultive -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { session } from '#lib/session.svelte.ts';
	import {
		listMySpecies,
		createSpecies,
		updateSpecies,
		createVariety,
		categorySuggestions,
		type Species
	} from '#lib/data/catalog.ts';

	let speciesList = $state<Species[]>([]);
	let message = $state('');

	// Les catégories proposées dans la liste : recalculées quand le catalogue change
	const categories = $derived(categorySuggestions(speciesList));

	// --- Formulaire « nouvelle espèce » ---
	let speciesName = $state('');
	let speciesCategory = $state('');
	let speciesBusy = $state(false);

	// --- Modification d'une espèce ---
	let editingSpeciesId = $state<string | null>(null);
	let editName = $state('');
	let editCategory = $state('');

	// --- Formulaire « nouvelle variété » ---
	let varietySpeciesId = $state<string | null>(null);
	let varietyName = $state('');
	let varietyNotes = $state('');
	let varietyLink = $state('');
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

	function startEditingSpecies(species: Species) {
		editingSpeciesId = species.id;
		editName = species.name;
		editCategory = species.category ?? '';
	}

	async function handleUpdateSpecies(event: SubmitEvent) {
		event.preventDefault();
		if (!editingSpeciesId) return;
		message = '';
		try {
			await updateSpecies(editingSpeciesId, editName, editCategory);
			await load();
			editingSpeciesId = null;
			message = `${editName} a été modifiée.`;
		} catch (error) {
			message = (error as Error).message;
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
			await createVariety(varietySpeciesId, {
				name: varietyName,
				notes: varietyNotes || null,
				link: varietyLink || null
			});
			await load();
			message = `${varietyName} a été ajoutée.`;
			// On garde l'espèce choisie : pratique pour ajouter plusieurs variétés d'affilée
			varietyName = '';
			varietyNotes = '';
			varietyLink = '';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			varietyBusy = false;
		}
	}

	load();
</script>

<h1>Mon catalogue</h1>
<p>
	Les espèces et variétés que tu cultives. Le catalogue est attaché à ton compte, pas à un jardin.
	Chaque nouvelle espèce reçoit une variété « Commune », à choisir quand tu ne connais pas la
	variété ; elle disparaît dès que tu ajoutes une vraie variété, si aucune plantation ne l'utilise.
</p>

<!-- La liste des catégories, partagée par les deux formulaires d'espèce -->
<datalist id="categories">
	{#each categories as value (value)}
		<option {value}></option>
	{/each}
</datalist>

{#each speciesList as species (species.id)}
	{#if editingSpeciesId === species.id}
		<h2>{species.name}</h2>
		<form onsubmit={handleUpdateSpecies}>
			<label>
				Nom
				<input type="text" bind:value={editName} required />
			</label>
			<label>
				Catégorie
				<input type="text" bind:value={editCategory} list="categories" placeholder="choisir ou écrire" />
			</label>
			<div class="buttons">
				<button type="submit">Enregistrer</button>
				<button type="button" class="secondary" onclick={() => (editingSpeciesId = null)}>Annuler</button>
			</div>
		</form>
	{:else}
		<div class="species-title">
			<h2>
				{species.name}
				{#if species.category}<small>({species.category})</small>{/if}
			</h2>
			<button type="button" class="secondary small" onclick={() => startEditingSpecies(species)}>
				Modifier
			</button>
		</div>
	{/if}
	<ul>
		{#each species.varieties as variety (variety.id)}
			<li>
				<!-- Chaque variété mène à sa fiche, qui compare toutes ses plantations -->
				<a href={resolve('/catalogue/[varietyId]', { varietyId: variety.id })}>{variety.name}</a>
				{#if variety.notes}: {variety.notes}{/if}
				{#if variety.link}
					<!-- target="_blank" ouvre le site dans un nouvel onglet -->
					· <a href={variety.link} target="_blank" rel="noreferrer">conseils ↗</a>
				{/if}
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
		<!-- list="categories" : le navigateur propose les catégories déjà utilisées -->
		<input type="text" bind:value={speciesCategory} list="categories" placeholder="choisir ou écrire" />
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
		<label>
			Lien vers des conseils de culture (facultatif)
			<!-- type="url" : le navigateur vérifie que c'est une adresse web complète -->
			<input type="url" bind:value={varietyLink} placeholder="https://…" />
		</label>
		<button type="submit" disabled={varietyBusy}>Ajouter la variété</button>
	</form>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	/* Le nom de l'espèce à gauche, le bouton Modifier à droite */
	.species-title {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
</style>
