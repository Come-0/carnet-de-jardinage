<!--
	Formulaire « nouveau jardin » : sert pour le tout premier jardin (accueil)
	et pour en ajouter un autre (page Plus). Une fois créé, on ouvre son plan.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { createGarden } from '#lib/data/gardens.ts';
	import { refreshGardens, setCurrentGarden } from '#lib/gardens.svelte.ts';

	type Props = { oncancel?: () => void };
	let { oncancel }: Props = $props();

	let name = $state('');
	let town = $state('');
	let busy = $state(false);
	let error = $state('');

	async function handleCreate(event: SubmitEvent) {
		event.preventDefault(); // empêche le navigateur de recharger la page
		busy = true;
		error = '';
		try {
			const garden = await createGarden(name, town);
			await refreshGardens(); // la barre du bas connaît le nouveau jardin
			setCurrentGarden(garden.id);
			await goto(resolve('/jardins/[id]', { id: garden.id }));
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<form onsubmit={handleCreate}>
	<label>
		Nom du jardin
		<input type="text" bind:value={name} required />
	</label>
	<label>
		Commune
		<input type="text" bind:value={town} />
	</label>
	{#if error}<p class="error">{error}</p>{/if}
	<div class="buttons">
		<button type="submit" disabled={busy}>Créer le jardin</button>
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
	.error {
		margin: 0;
		color: var(--danger);
	}
</style>
