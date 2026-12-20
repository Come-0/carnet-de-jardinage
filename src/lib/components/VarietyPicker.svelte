<!--
	Choisir une variété du catalogue, avec une case de recherche au-dessus de la liste.
	Taper quelques lettres (« lav », « coeur boeuf ») ne garde que les plantes qui
	correspondent ; s'il n'en reste qu'une, elle est choisie d'office.
	Utilisation : <VarietyPicker {varieties} bind:value={varietyId} />
-->
<script lang="ts">
	import { varietyLabel, type Variety } from '#lib/data/catalog.ts';
	import { matches } from '#lib/search.ts';

	let {
		varieties,
		value = $bindable(null), // l'id de la variété choisie ($bindable : la page le voit changer)
		label = 'Variété'
	}: { varieties: Variety[]; value?: string | null; label?: string } = $props();

	let query = $state('');
	// Les variétés qui correspondent ; la variété choisie reste toujours dans la liste
	const shown = $derived(
		varieties.filter((variety) => variety.id === value || matches(varietyLabel(variety), query))
	);
	// Les correspondances seules (sans la variété déjà choisie), pour le message
	const found = $derived(query.trim() ? varieties.filter((v) => matches(varietyLabel(v), query)) : []);

	function onSearch() {
		// Une seule plante correspond : on la choisit, inutile d'ouvrir la liste
		if (found.length === 1) value = found[0].id;
	}
</script>

<div class="picker">
	<label>
		{label}
		<!-- type="search" : le clavier du téléphone propose « Rechercher », et une croix pour effacer -->
		<input type="search" bind:value={query} oninput={onSearch} placeholder="Chercher (ex. : lavande)" autocomplete="off" />
	</label>
	{#if query.trim()}
		<small class="count">
			{found.length === 0 ? 'Aucune plante ne correspond.' : found.length === 1 ? '1 plante trouvée, choisie.' : `${found.length} plantes trouvées.`}
		</small>
	{/if}
	<select bind:value aria-label={label}>
		<option value={null}>Choisir…</option>
		{#each shown as variety (variety.id)}
			<option value={variety.id}>{varietyLabel(variety)}</option>
		{/each}
	</select>
</div>

<style>
	.picker {
		display: grid;
		gap: 0.35rem;
	}
	.count {
		color: var(--muted);
	}
</style>
