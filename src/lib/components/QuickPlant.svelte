<!--
	« Nouvelle plante » express, depuis le formulaire de plantation : on est au
	jardin avec une plante qu'on n'a pas encore dans le catalogue. Deux cases
	seulement (espèce, et variété si on la connaît) ; le reste de la fiche se
	complète plus tard dans le catalogue.
	C'est un formulaire à part : un <form> ne peut pas en contenir un autre, la
	page l'affiche donc juste au-dessus du formulaire de plantation.
-->
<script lang="ts">
	import SuggestInput from './SuggestInput.svelte';
	import { quickAddPlant, type Variety } from '#lib/data/catalog.ts';
	import { session } from '#lib/session.svelte.ts';

	type Props = {
		varieties: Variety[]; // pour proposer les noms déjà connus
		onadded: (varietyId: string) => Promise<void> | void;
		oncancel?: () => void;
	};
	let { varieties, onadded, oncancel }: Props = $props();

	let speciesName = $state('');
	let varietyName = $state('');
	let busy = $state(false);
	let error = $state('');

	const same = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;

	// Les espèces connues, une seule fois chacune : un Set ne garde pas les doublons
	const speciesSuggestions = $derived(
		[...new Set(varieties.map((v) => v.species_name))].sort((a, b) => a.localeCompare(b, 'fr'))
	);
	// Les variétés déjà connues de l'espèce tapée
	const varietySuggestions = $derived(
		varieties.filter((v) => same(v.species_name, speciesName) && v.name !== 'Commune').map((v) => v.name)
	);

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!session.user) return;
		if (!speciesName.trim()) {
			error = "Indique au moins le nom de l'espèce.";
			return;
		}
		busy = true;
		error = '';
		try {
			const varietyId = await quickAddPlant(session.user.id, speciesName, varietyName);
			await onadded(varietyId);
			speciesName = '';
			varietyName = '';
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<form class="quick-plant" onsubmit={handleSubmit}>
	<p class="title">Nouvelle plante</p>
	<label>
		Espèce
		<SuggestInput bind:value={speciesName} suggestions={speciesSuggestions} placeholder="Tomate, lavande…" />
	</label>
	<label>
		Variété (facultatif)
		<SuggestInput
			bind:value={varietyName}
			suggestions={varietySuggestions}
			placeholder="Vide si tu ne la connais pas"
		/>
	</label>
	{#if error}<p class="error">{error}</p>{/if}
	<p class="hint">
		Elle rejoint ton catalogue, où tu pourras compléter sa fiche (taille, usages, exposition,
		toxicité).
	</p>
	<div class="buttons">
		<button type="submit" disabled={busy}>Ajouter et choisir</button>
		{#if oncancel}
			<button type="button" class="secondary" onclick={oncancel}>Annuler</button>
		{/if}
	</div>
</form>

<style>
	.quick-plant {
		border: 2px solid var(--accent);
	}
	.title {
		margin: 0;
		font-weight: 600;
		color: var(--accent);
	}
	.hint {
		margin: 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.error {
		margin: 0;
		color: var(--danger);
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
</style>
