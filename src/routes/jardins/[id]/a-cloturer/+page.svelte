<!--
	« À clôturer » : les plantations qui attendent quelque chose de toi.
	- les plantations prévues dont la date est passée : sont-elles plantées ?
	- les plantations en place, de la plus ancienne à la plus récente :
	  celles qui sont finies attendent leur bilan.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import { getGarden, type Garden } from '#lib/data/gardens.ts';
	import { listCurrentPlantings, type Planting } from '#lib/data/plantings.ts';
	import { today, formatDate } from '#lib/format.ts';
	import Icon from '#lib/components/Icon.svelte';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);

	let garden = $state<Garden | null>(null);
	let plantings = $state<Planting[]>([]); // prévues ou en place, triées par date
	let message = $state('');

	// Les dates au format 'AAAA-MM-JJ' se comparent comme du texte :
	// '2026-03-15' < '2026-12-16' est vrai, dans le bon ordre chronologique.
	const overdue = $derived(
		plantings.filter((p) => p.status === 'planned' && p.planted_on < today())
	);
	const active = $derived(plantings.filter((p) => p.status === 'active'));

	async function load() {
		try {
			garden = await getGarden(gardenId);
			plantings = await listCurrentPlantings(gardenId);
		} catch (error) {
			message = (error as Error).message;
		}
	}

	load();
</script>

<!-- L'affichage d'une plantation dans les deux listes : même format, donc un snippet -->
{#snippet plantingLine(planting: Planting, dateLabel: string)}
	<li>
		<!-- Toute la ligne est le lien : une grande cible pour le doigt -->
		<a
			class="row-link"
			href={resolve('/jardins/[id]/plantations/[plantingId]', {
				id: gardenId,
				plantingId: planting.id
			})}
		>
			<span class="grow">
				{planting.species_name} {planting.variety_name === 'Commune' ? '' : planting.variety_name}
				<small>{planting.location_name} · {dateLabel} {formatDate(planting.planted_on)}</small>
			</span>
			<span class="chevron"><Icon name="chevron" /></span>
		</a>
	</li>
{/snippet}


{#if garden}
	<!-- Le nom du jardin est déjà affiché au-dessus (mise en page du jardin) -->
	<h1>À clôturer</h1>

	<h2>Prévues, date passée</h2>
	<p>Ces plantations devaient être faites : ouvre-les pour indiquer qu'elles sont plantées.</p>
	{#if overdue.length > 0}
		<ul class="rows">
			{#each overdue as planting (planting.id)}
				{@render plantingLine(planting, 'prévue le')}
			{/each}
		</ul>
	{:else}
		<p>Aucune.</p>
	{/if}

	<h2>En place</h2>
	<p>
		De la plus ancienne à la plus récente. Celles qui sont arrachées ou mortes attendent leur
		bilan ; les vivaces restent en place tant qu'elles vivent.
	</p>
	{#if active.length > 0}
		<ul class="rows">
			{#each active as planting (planting.id)}
				{@render plantingLine(planting, 'depuis le')}
			{/each}
		</ul>
	{:else}
		<p>Aucune.</p>
	{/if}
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}
