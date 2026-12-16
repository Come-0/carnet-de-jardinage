<!--
	Formulaire d'une zone : sert à la créer ET à la modifier.
	- Sans `zone` : formulaire vide, pour une nouvelle zone.
	- Avec `zone` : prérempli, avec un bouton Annuler.
	Le composant ne parle pas à la base : il donne les valeurs à la page (onsave).
-->
<script lang="ts">
	import type { Zone, Exposure } from '#lib/data/zones.ts';

	type Props = {
		zone?: Zone | null; // la zone à modifier (rien : nouvelle zone)
		submitLabel: string; // le texte du bouton : « Créer la zone », « Enregistrer »
		onsave: (name: string, exposure: Exposure | null) => Promise<void>;
		oncancel?: () => void;
	};
	let { zone = null, submitLabel, onsave, oncancel }: Props = $props();

	// Les cases du formulaire, préremplies avec la zone à modifier.
	// (Elles ne suivent pas `zone` ensuite : le formulaire garde ce qu'on tape.)
	// svelte-ignore state_referenced_locally
	let name = $state(zone?.name ?? '');
	// svelte-ignore state_referenced_locally
	let exposure = $state<Exposure | null>(zone?.exposure ?? null);
	let busy = $state(false);

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		try {
			await onsave(name, exposure);
			// Une nouvelle zone : on vide le formulaire pour la suivante
			if (!zone) {
				name = '';
				exposure = null;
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
		<input type="text" bind:value={name} required />
	</label>
	<label>
		Exposition
		<select bind:value={exposure}>
			<option value={null}>Non précisée</option>
			<option value="sun">Plein soleil</option>
			<option value="part_shade">Mi-ombre</option>
			<option value="shade">Ombre</option>
			<option value="indoor">Intérieur</option>
		</select>
	</label>
	<div class="buttons">
		<button type="submit" disabled={busy}>{submitLabel}</button>
		{#if oncancel}
			<button type="button" class="secondary" onclick={oncancel}>Annuler</button>
		{/if}
	</div>
</form>

<style>
	.buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
</style>
