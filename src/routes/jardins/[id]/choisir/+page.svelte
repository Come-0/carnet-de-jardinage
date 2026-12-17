<!--
	« Quelle plante ? » : l'étape entre le bouton « + » et la fiche, quand on
	note quelque chose sans être sur la fiche d'une plante.
	L'adresse dit ce qu'on veut faire : …/choisir?action=noter (ou photo, recolte).
	Toucher une plante ouvre sa fiche avec le bon formulaire déjà ouvert.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { PageProps } from './$types';
	import { listCurrentPlantings, type Planting } from '#lib/data/plantings.ts';
	import { formatDate } from '#lib/format.ts';
	import Icon from '#lib/components/Icon.svelte';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);

	// L'action demandée ; une valeur inconnue devient « noter »
	const actions = {
		noter: 'Noter une observation',
		photo: 'Prendre une photo',
		recolte: 'Noter une récolte'
	};
	type Action = keyof typeof actions;
	const asked = page.url.searchParams.get('action');
	const action: Action = asked === 'photo' || asked === 'recolte' ? asked : 'noter';

	let plantings = $state<Planting[]>([]);
	let loaded = $state(false);
	let message = $state('');
	let search = $state('');

	function label(p: Planting): string {
		return p.variety_name === 'Commune' ? p.species_name : `${p.species_name} ${p.variety_name}`;
	}

	// Les plus récentes d'abord ; la recherche garde celles dont le nom ou
	// l'emplacement contient le texte tapé (sans tenir compte des majuscules)
	const shown = $derived.by(() => {
		const typed = search.trim().toLowerCase();
		return [...plantings]
			.sort((a, b) => b.planted_on.localeCompare(a.planted_on))
			.filter((p) => !typed || `${label(p)} ${p.location_name}`.toLowerCase().includes(typed));
	});

	async function load() {
		try {
			plantings = await listCurrentPlantings(gardenId);
		} catch (error) {
			message = (error as Error).message;
		} finally {
			loaded = true;
		}
	}

	load();
</script>

<h1>{actions[action]}</h1>
<p class="question">Quelle plante ?</p>

{#if plantings.length > 6}
	<input type="search" bind:value={search} placeholder="Chercher une plante ou un emplacement" />
{/if}

{#if shown.length > 0}
	<ul class="rows">
		{#each shown as planting (planting.id)}
			<li>
				<a
					class="row-link"
					href={resolve(`/jardins/[id]/plantations/[plantingId]?action=${action}`, {
						id: gardenId,
						plantingId: planting.id
					})}
				>
					<span class="grow">
						{label(planting)}
						<small>{planting.location_name} · {planting.status === 'planned' ? 'prévue le' : 'depuis le'} {formatDate(planting.planted_on)}</small>
					</span>
					<span class="chevron"><Icon name="chevron" /></span>
				</a>
			</li>
		{/each}
	</ul>
{:else if loaded && plantings.length === 0}
	<p>Aucune plantation en cours dans ce jardin.</p>
	<a class="pill" href={resolve('/jardins/[id]/plantations/nouvelle', { id: gardenId })}>+ Planter</a>
{:else if loaded}
	<p>Aucune plante ne correspond.</p>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	.question {
		margin: -0.5rem 0 0.75rem;
		color: var(--muted);
	}
</style>
