<!--
	Formulaire d'une espèce : sert à la créer ET à la modifier (comme ZoneForm).
	Nom, taille adulte (par fourchette), vivace ou non, usages (tags).
-->
<script lang="ts">
	import TagPicker from './TagPicker.svelte';
	import { sizeLabels, type Species, type SpeciesFields, type SizeRange } from '#lib/data/catalog.ts';

	type Props = {
		species?: Species | null; // l'espèce à modifier (rien : nouvelle espèce)
		tagSuggestions: string[];
		submitLabel: string;
		onsave: (fields: SpeciesFields) => Promise<void>;
		oncancel?: () => void;
	};
	let { species = null, tagSuggestions, submitLabel, onsave, oncancel }: Props = $props();

	// svelte-ignore state_referenced_locally
	const initial = species;
	let name = $state(initial?.name ?? '');
	let sizeRange = $state<SizeRange | null>(initial?.size_range ?? null);
	let perennial = $state(initial?.perennial ?? false);
	let tags = $state<string[]>(initial ? [...initial.tags] : []);
	let busy = $state(false);

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		try {
			await onsave({ name, size_range: sizeRange, perennial, tags });
			if (!initial) {
				name = '';
				sizeRange = null;
				perennial = false;
				tags = [];
			}
		} catch {
			// La page a déjà affiché l'erreur : on garde ce qui a été tapé
		} finally {
			busy = false;
		}
	}
</script>

<form onsubmit={handleSubmit}>
	<label>
		Nom
		<!-- autocapitalize : le clavier du téléphone met la première lettre en majuscule -->
		<input type="text" bind:value={name} autocapitalize="sentences" required />
	</label>
	<label>
		Taille adulte
		<select bind:value={sizeRange}>
			<option value={null}>Non précisée</option>
			{#each Object.entries(sizeLabels) as [code, label] (code)}
				<option value={code}>{label}</option>
			{/each}
		</select>
	</label>
	<label>
		<input type="checkbox" bind:checked={perennial} /> Vivace (repousse chaque année)
	</label>
	<!-- Un <fieldset> plutôt qu'un <label> : il contient plusieurs boutons -->
	<fieldset>
		<legend>Usages</legend>
		<TagPicker bind:tags suggestions={tagSuggestions} />
	</fieldset>
	<div class="buttons">
		<button type="submit" disabled={busy}>{submitLabel}</button>
		{#if oncancel}
			<button type="button" class="secondary" onclick={oncancel}>Annuler</button>
		{/if}
	</div>
</form>

<style>
	fieldset {
		border: none;
		padding: 0;
		margin: 0;
		min-width: 0;
	}
	legend {
		font-weight: 600;
		font-size: 0.95rem;
		margin-bottom: 0.3rem;
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
</style>
