<!--
	Mon catalogue : les espèces et les variétés que je cultive.
	En haut, les boutons d'ajout (qui ouvrent leur formulaire), des bulles pour
	filtrer par usage et un menu pour trier ; puis la liste ; tout en bas, la
	gestion des usages (tags).
	L'adresse /catalogue?nouvelle=espece ouvre directement le formulaire
	« Nouvelle espèce » (c'est ce que fait le bouton « + » de la barre du bas).
-->
<script lang="ts">
	import HelpButton from '#lib/components/HelpButton.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { session } from '#lib/session.svelte.ts';
	import {
		listMySpecies,
		createSpecies,
		updateSpecies,
		deleteSpecies,
		createVariety,
		tagCounts,
		tagSuggestions,
		renameTag,
		deleteTag,
		sortSpecies,
		isDangerous,
		sizeLabels,
		sunNeedLabels,
		toxicityLabels,
		type Species,
		type SpeciesFields,
		type SpeciesSort,
		type VarietyFields
	} from '#lib/data/catalog.ts';
	import { capitalizeFirst } from '#lib/format.ts';
	import SpeciesForm from '#lib/components/SpeciesForm.svelte';
	import VarietyForm from '#lib/components/VarietyForm.svelte';
	import ConfirmButton from '#lib/components/ConfirmButton.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { matches } from '#lib/search.ts';

	let speciesList = $state<Species[]>([]);
	let message = $state('');

	// --- Filtres et tri ---
	let selectedTags = $state<string[]>([]); // les usages cochés (une espèce doit les avoir tous)
	let onlyPerennial = $state(false);
	let sortBy = $state<SpeciesSort>('name');
	let query = $state(''); // la recherche par écrit (espèce, variété ou usage)

	const tags = $derived(tagCounts(speciesList));
	const suggestions = $derived(tagSuggestions(speciesList));
	const perennialCount = $derived(speciesList.filter((s) => s.perennial).length);
	// Les espèces affichées : filtrées, puis triées. `.every` : « toutes » les conditions
	const shown = $derived(
		sortSpecies(
			speciesList.filter(
				(s) =>
					selectedTags.every((tag) => s.tags.includes(tag)) &&
					(!onlyPerennial || s.perennial) &&
					// Le nom de l'espèce, de ses variétés et ses usages, mis bout à bout
					matches([s.name, ...s.varieties.map((v) => v.name), ...s.tags].join(' '), query)
			),
			sortBy
		)
	);

	function toggleTag(tag: string) {
		selectedTags = selectedTags.includes(tag)
			? selectedTags.filter((t) => t !== tag)
			: [...selectedTags, tag];
	}

	function clearFilters() {
		selectedTags = [];
		onlyPerennial = false;
		query = '';
	}

	// Une espèce dont on ne connaît pas encore la variété (seulement « Commune »)
	function withoutVariety(species: Species): boolean {
		return species.varieties.every((variety) => variety.name === 'Commune');
	}

	// --- Le formulaire d'ajout ouvert en haut de page (un seul à la fois) ---
	let creating = $state<'espece' | 'variete' | null>(
		page.url.searchParams.get('nouvelle') === 'espece' ? 'espece' : null
	);

	// --- Modification d'une espèce, choix de l'espèce d'une nouvelle variété ---
	let editingSpeciesId = $state<string | null>(null);
	let varietySpeciesId = $state<string | null>(null);

	// --- Gestion des usages ---
	let renaming = $state<string | null>(null); // le tag en cours de renommage
	let renameValue = $state('');
	let confirmDelete = $state<string | null>(null); // le tag dont on confirme la suppression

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

	async function handleCreateSpecies(fields: SpeciesFields) {
		message = '';
		try {
			const id = await createSpecies(fields);
			await load();
			// La nouvelle espèce est choisie d'office dans « Nouvelle variété », qui s'ouvre
			varietySpeciesId = id;
			creating = 'variete';
			message = `${capitalizeFirst(fields.name)} a été ajoutée. Si tu connais sa variété, ajoute-la ici.`;
		} catch (error) {
			message = (error as Error).message;
			throw error; // le formulaire garde ce qui a été tapé
		}
	}

	async function handleUpdateSpecies(id: string, fields: SpeciesFields) {
		message = '';
		try {
			await updateSpecies(id, fields);
			await load();
			editingSpeciesId = null;
			message = `${capitalizeFirst(fields.name)} a été modifiée.`;
		} catch (error) {
			message = (error as Error).message;
			throw error;
		}
	}

	async function handleDeleteSpecies(species: Species) {
		message = '';
		try {
			await deleteSpecies(species.id);
			editingSpeciesId = null;
			await load();
			message = `${species.name} a été supprimée du catalogue.`;
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleCreateVariety(fields: VarietyFields) {
		message = '';
		if (!varietySpeciesId) {
			message = 'Choisis une espèce.';
			throw new Error(message);
		}
		try {
			await createVariety(varietySpeciesId, fields);
			await load();
			creating = null;
			message = `${capitalizeFirst(fields.name)} a été ajoutée.`;
		} catch (error) {
			message = (error as Error).message;
			throw error;
		}
	}

	async function handleRename(event: SubmitEvent) {
		event.preventDefault();
		if (!renaming || !renameValue.trim()) return;
		try {
			await renameTag(renaming, renameValue);
			selectedTags = [];
			renaming = null;
			await load();
			message = 'Usage renommé.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleDeleteTag(tag: string) {
		try {
			await deleteTag(tag);
			selectedTags = selectedTags.filter((t) => t !== tag);
			confirmDelete = null;
			await load();
			message = `« ${tag} » a été retiré de toutes les espèces.`;
		} catch (error) {
			message = (error as Error).message;
		}
	}

	load();
</script>

<div class="title-row">
	<h1>Mon catalogue</h1>
	<HelpButton topic="catalogue" />
</div>

<!-- Les ajouts : des boutons qui ouvrent leur formulaire, plutôt que des formulaires toujours affichés -->
{#if creating === 'espece'}
	<h2>Nouvelle espèce</h2>
	<SpeciesForm
		tagSuggestions={suggestions}
		submitLabel="Ajouter l'espèce"
		onsave={handleCreateSpecies}
		oncancel={() => (creating = null)}
	/>
{:else if creating === 'variete'}
	<h2>Nouvelle variété</h2>
	<VarietyForm submitLabel="Ajouter la variété" onsave={handleCreateVariety} oncancel={() => (creating = null)}>
		<!-- Ce <label> est le `children` du formulaire : il s'affiche en haut -->
		<label>
			Espèce
			<select bind:value={varietySpeciesId}>
				<option value={null}>Choisir…</option>
				{#each speciesList as species (species.id)}
					<!-- Les espèces dont on ne connaît pas encore la variété sont signalées -->
					<option value={species.id}>{species.name}{withoutVariety(species) ? ' · sans variété' : ''}</option>
				{/each}
			</select>
		</label>
	</VarietyForm>
{:else}
	<div class="add-row">
		<button type="button" class="secondary add-button" onclick={() => (creating = 'espece')}>
			<Icon name="plus" size={18} /> Nouvelle espèce
		</button>
		{#if speciesList.length > 0}
			<button type="button" class="secondary add-button" onclick={() => (creating = 'variete')}>
				<Icon name="plus" size={18} /> Nouvelle variété
			</button>
		{/if}
	</div>
{/if}

<!-- Recherche par écrit, puis filtres : un toucher coche ou décoche un usage -->
{#if speciesList.length > 0}
	<input
		class="search"
		type="search"
		bind:value={query}
		placeholder="Chercher une plante, une variété, un usage…"
		aria-label="Chercher dans le catalogue"
		autocomplete="off"
	/>
	<div class="pills scroll" role="group" aria-label="Filtrer par usage">
		<button
			type="button"
			class="pill"
			class:active={selectedTags.length === 0 && !onlyPerennial && !query.trim()}
			onclick={clearFilters}>Tout ({speciesList.length})</button
		>
		{#each tags as { tag, count } (tag)}
			<button
				type="button"
				class="pill"
				class:active={selectedTags.includes(tag)}
				aria-pressed={selectedTags.includes(tag)}
				onclick={() => toggleTag(tag)}>{tag} ({count})</button
			>
		{/each}
		{#if perennialCount > 0}
			<button
				type="button"
				class="pill"
				class:active={onlyPerennial}
				aria-pressed={onlyPerennial}
				onclick={() => (onlyPerennial = !onlyPerennial)}>Vivaces ({perennialCount})</button
			>
		{/if}
	</div>
	<div class="toolbar">
		<span class="count">{shown.length} espèce{shown.length > 1 ? 's' : ''}</span>
		<label class="sort">
			Trier par
			<select bind:value={sortBy}>
				<option value="name">nom</option>
				<option value="size">taille</option>
				<option value="recent">ajout récent</option>
			</select>
		</label>
	</div>
{/if}

{#each shown as species (species.id)}
	<section class="species">
		{#if editingSpeciesId === species.id}
			<SpeciesForm
				{species}
				tagSuggestions={suggestions}
				submitLabel="Enregistrer"
				onsave={(fields) => handleUpdateSpecies(species.id, fields)}
				oncancel={() => (editingSpeciesId = null)}
			/>
			<p class="delete-row">
				<ConfirmButton
					label="Supprimer l'espèce"
					question="Supprimer {species.name} et ses variétés ?"
					confirmLabel="Supprimer l'espèce"
					onconfirm={() => handleDeleteSpecies(species)}
				/>
			</p>
		{:else}
			<div class="species-title">
				<h2>{species.name}</h2>
				<button type="button" class="secondary small" onclick={() => (editingSpeciesId = species.id)}>
					Modifier
				</button>
			</div>
			<p class="facts">
				{#if species.size_range}<span class="fact">{sizeLabels[species.size_range]}</span>{/if}
				{#if species.perennial}<span class="fact">vivace</span>{/if}
				{#each species.tags as tag (tag)}<span class="tag">{tag}</span>{/each}
			</p>
		{/if}
		<ul>
			{#each species.varieties as variety (variety.id)}
				<li>
					<!-- Chaque variété mène à sa fiche, qui compare toutes ses plantations -->
					<a href={resolve('/catalogue/[varietyId]', { varietyId: variety.id })}>
						{variety.name === 'Commune' ? 'Commune (variété non précisée)' : variety.name}
					</a>
					{#if isDangerous(variety.toxicity)}
						<span class="danger-tag">⚠ {toxicityLabels[variety.toxicity!]}</span>
					{/if}
					{#if variety.exposure}· {sunNeedLabels[variety.exposure]}{/if}
					{#if variety.notes}· {variety.notes}{/if}
					{#if variety.link}
						· <a href={variety.link} target="_blank" rel="noreferrer">conseils ↗</a>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{:else}
	{#if speciesList.length === 0}
		<p>
			Ton catalogue est vide : commence par ajouter une espèce, par exemple « Tomate ». Une espèce
			dont tu ne connais pas la variété garde la variété « Commune ».
		</p>
	{:else}
		<p>Aucune espèce ne correspond à la recherche et aux usages choisis.</p>
	{/if}
{/each}

{#if speciesList.length > 0}
	<details class="manage">
		<summary>Gérer les usages ({tags.length})</summary>
		<p class="hint">
			Renommer un usage le change dans toutes les espèces ; deux usages renommés pareil n'en font plus
			qu'un.
		</p>
		<ul class="items">
			{#each tags as { tag, count } (tag)}
				<li>
					{#if renaming === tag}
						<form onsubmit={handleRename} class="inline-form">
							<input type="text" bind:value={renameValue} aria-label="Nouveau nom" required />
							<button type="submit" class="small">Renommer</button>
							<button type="button" class="secondary small" onclick={() => (renaming = null)}>Annuler</button>
						</form>
					{:else}
						<span>{tag} <small>({count})</small></span>
						<span class="row-buttons">
							<button
								type="button"
								class="secondary small"
								onclick={() => {
									renaming = tag;
									renameValue = tag;
								}}>Renommer</button
							>
							{#if confirmDelete === tag}
								<button type="button" class="small danger-button" onclick={() => handleDeleteTag(tag)}>
									Confirmer
								</button>
							{:else}
								<button type="button" class="secondary small" onclick={() => (confirmDelete = tag)}>
									Supprimer
								</button>
							{/if}
						</span>
					{/if}
				</li>
			{/each}
		</ul>
	</details>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	.search {
		width: 100%;
		margin-bottom: 0.6rem;
	}
	.add-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.toolbar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		margin: 0.6rem 0;
	}
	.count {
		color: var(--muted);
	}
	.sort {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-weight: normal;
	}
	.sort select {
		width: auto;
	}

	.species {
		padding: 0.4rem 0 0.2rem;
		border-bottom: 1px solid var(--border);
	}
	.species-title {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.5rem;
	}
	/* Le nom de l'espèce : écrit à la main, mais sans le trait de stylo des
	   titres de section (il en faudrait un par espèce : trop chargé) */
	.species-title h2 {
		margin: 0.4rem 0 0.2rem;
		font-size: 1.7rem;
		background: none;
		padding-bottom: 0;
	}
	.species ul {
		margin: 0.2rem 0 0.5rem;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin: 0;
	}
	.fact,
	.tag {
		font-size: 0.8rem;
		padding: 0.05rem 0.5rem;
		border-radius: 999px;
	}
	.fact {
		background: var(--chip-bg);
		color: var(--ink);
	}
	.tag {
		background: var(--note-bg);
		color: var(--accent);
	}
	.danger-tag {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--danger);
	}

	.delete-row {
		margin: 0.4rem 0 0.8rem;
	}
	.manage {
		margin: 1.5rem 0;
	}
	.manage summary {
		cursor: pointer;
		font-weight: 600;
		min-height: 44px;
		display: flex;
		align-items: center;
	}
	.hint {
		color: var(--muted);
		font-size: 0.9rem;
	}
	.items {
		list-style: none;
		padding: 0;
	}
	.items li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.4rem;
		padding: 0.3rem 0;
		border-bottom: 1px solid var(--border);
	}
	.row-buttons,
	.inline-form {
		display: flex;
		gap: 0.4rem;
		align-items: center;
	}
	/* Un formulaire en ligne : pas d'encadré comme les grands formulaires */
	.inline-form {
		padding: 0;
		border: none;
		background: none;
		flex: 1;
	}
</style>
