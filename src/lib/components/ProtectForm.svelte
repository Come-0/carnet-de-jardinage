<!--
	« Protégée du froid » : comment, et jusqu'à quand. Pendant ce temps, plus
	d'alerte de gel pour cette plante (ni sur le plan, ni dans la notification).
	S'il y a plusieurs pieds de la même variété, on coche ceux qui sont protégés.
	Utilisation : <ProtectForm plants={[{ id, place }]} onsaved={…} oncancel={…} />
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { protect, protectionChoices, endOfFrostSeason } from '#lib/data/protection.ts';
	import { addDays } from '#lib/schedule.ts';
	import { today } from '#lib/format.ts';

	let {
		plants,
		onsaved,
		oncancel
	}: { plants: { id: string; place: string }[]; onsaved: () => void; oncancel: () => void } = $props();

	let choice = $state(protectionChoices[0]);
	let other = $state(''); // « Autre » : la protection écrite à la main
	let until = $state(endOfFrostSeason(today()));
	// Au départ, tous les pieds sont cochés (on recopie la liste reçue une fois)
	let chosen = $state<string[]>(untrack(() => plants.map((p) => p.id)));
	let busy = $state(false);
	let message = $state('');

	async function save(event: SubmitEvent) {
		event.preventDefault();
		const protection = choice === 'Autre' ? other.trim() : choice;
		if (!protection || chosen.length === 0) return;
		busy = true;
		message = '';
		try {
			await protect(chosen, protection, until, today());
			onsaved();
		} catch (error) {
			message = (error as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<form class="protect" onsubmit={save}>
	<div class="pills" role="group" aria-label="Protection">
		{#each [...protectionChoices, 'Autre'] as option (option)}
			<button type="button" class="pill" class:active={choice === option} onclick={() => (choice = option)}>{option}</button>
		{/each}
	</div>
	{#if choice === 'Autre'}
		<input bind:value={other} placeholder="ex. : carton, serre froide…" required />
	{/if}
	{#if plants.length > 1}
		<fieldset>
			<legend>Lesquelles ?</legend>
			{#each plants as plant (plant.id)}
				<label class="check"><input type="checkbox" value={plant.id} bind:group={chosen} /> {plant.place || 'sans emplacement'}</label>
			{/each}
		</fieldset>
	{/if}
	<label>
		Jusqu'au
		<input type="date" bind:value={until} min={today()} required />
	</label>
	<div class="quick-dates">
		<button type="button" class="pill" class:active={until === addDays(today(), 15)} onclick={() => (until = addDays(today(), 15))}>
			15 jours
		</button>
		<button type="button" class="pill" class:active={until === endOfFrostSeason(today())} onclick={() => (until = endOfFrostSeason(today()))}>
			Fin des gelées (15 mai)
		</button>
	</div>
	{#if message}<p role="alert">{message}</p>{/if}
	<div class="buttons">
		<button type="submit" disabled={busy}>Enregistrer</button>
		<button type="button" class="secondary" onclick={oncancel}>Annuler</button>
	</div>
</form>

<style>
	.protect {
		display: grid;
		gap: 0.5rem;
		margin: 0.4rem 0 0.6rem;
		padding: 0.6rem;
		color: var(--ink);
		background: var(--card);
		border-radius: var(--radius);
	}
	.quick-dates,
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	fieldset {
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 36px;
	}
</style>
