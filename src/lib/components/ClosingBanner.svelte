<!--
	Le bandeau « à clôturer », en haut du plan et de la liste : il n'apparaît
	que s'il y a quelque chose à faire (une plantation prévue dont la date est
	passée). Sinon, rien : pas de bruit inutile à l'écran.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { listCurrentPlantings } from '#lib/data/plantings.ts';
	import { today } from '#lib/format.ts';
	import Icon from './Icon.svelte';

	let { gardenId }: { gardenId: string } = $props();

	let overdue = $state(0);

	// Relancé à chaque changement de jardin ($effect relit gardenId)
	$effect(() => {
		const id = gardenId;
		overdue = 0;
		listCurrentPlantings(id)
			.then((plantings) => {
				// Les dates 'AAAA-MM-JJ' se comparent comme du texte
				overdue = plantings.filter((p) => p.status === 'planned' && p.planted_on < today()).length;
			})
			.catch(() => {
				// Sans réseau, pas de bandeau : la page affiche déjà ses propres erreurs
			});
	});
</script>

{#if overdue > 0}
	<a class="banner" href={resolve('/jardins/[id]/a-cloturer', { id: gardenId })}>
		<span>
			{overdue}
			{overdue > 1 ? 'plantations prévues attendent' : 'plantation prévue attend'} : c'est planté ?
		</span>
		<Icon name="chevron" />
	</a>
{/if}

<style>
	.banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		min-height: 48px;
		margin: 0 0 0.75rem;
		padding: 0.4rem 0.9rem;
		color: var(--warn-ink);
		background: var(--warn-bg);
		border: 1px solid var(--warn-border);
		border-radius: var(--radius);
		font-weight: 600;
		text-decoration: none;
	}
</style>
