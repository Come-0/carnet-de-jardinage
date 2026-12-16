<!--
	Fiche variété : toutes les plantations de cette variété, côte à côte,
	avec leurs conditions et leurs résultats. C'est elle qui répond à
	« qu'est-ce qui a marché, et dans quelles conditions ? ».
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import { getVariety, type Variety } from '#lib/data/catalog.ts';
	import {
		listVarietyPlantings,
		statusLabels,
		originLabels,
		type PlantingWithContext
	} from '#lib/data/plantings.ts';
	import { kindLabels } from '#lib/data/locations.ts';
	import { exposureLabels } from '#lib/data/zones.ts';
	import { totalsByUnit } from '#lib/data/harvests.ts';
	import { formatDate, formatNumber } from '#lib/format.ts';

	let { params }: PageProps = $props();
	const varietyId = $derived(params.varietyId);

	let variety = $state<Variety | null>(null);
	let plantings = $state<PlantingWithContext[]>([]);
	let message = $state('');

	// --- Le résumé, recalculé dès que `plantings` change ---

	// Nombre de plantations mortes
	const deadCount = $derived(plantings.filter((p) => p.status === 'dead').length);

	// Les notes données (on écarte les plantations non notées)
	const ratings = $derived(
		plantings.map((p) => p.rating).filter((rating) => rating !== null)
	);

	// La note moyenne, ou null s'il n'y a aucune note.
	// `.reduce` parcourt la liste en accumulant : ici, la somme des notes.
	const averageRating = $derived(
		ratings.length > 0 ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : null
	);

	async function load() {
		try {
			variety = await getVariety(varietyId);
			plantings = await listVarietyPlantings(varietyId);
		} catch (error) {
			message = (error as Error).message;
		}
	}

	load();
</script>

<p><a href={resolve('/catalogue')}>← Mon catalogue</a></p>

{#if variety}
	<h1>{variety.species_name} {variety.name}</h1>
	{#if variety.notes}
		<p>{variety.notes}</p>
	{/if}

	<h2>En résumé</h2>
	<ul>
		<li>Plantations : {plantings.length}</li>
		<li>Mortes : {deadCount}</li>
		<li>
			Note moyenne :
			{averageRating === null
				? 'aucune note'
				: `${formatNumber(averageRating)}/5 (sur ${ratings.length} bilan(s))`}
		</li>
	</ul>

	<h2>Toutes les plantations</h2>
	{#each plantings as planting (planting.id)}
		<!-- On calcule les totaux de chaque plantation, comme sur sa fiche -->
		{@const totals = totalsByUnit(planting.harvests)}
		<h3>
			<a
				href={resolve('/jardins/[id]/plantations/[plantingId]', {
					id: planting.garden_id,
					plantingId: planting.id
				})}
			>
				{formatDate(planting.planted_on)} · {planting.garden_name}
			</a>
		</h3>
		<p>
			<strong>Conditions :</strong>
			{planting.location_name} ({kindLabels[planting.location_kind]})
			{#if planting.zone_name}
				· {planting.zone_name}
				{#if planting.zone_exposure}({exposureLabels[planting.zone_exposure]}){/if}
			{/if}
			{#if planting.location_substrate}· {planting.location_substrate}{/if}
			{#if planting.origin}· {originLabels[planting.origin]}{/if}
			{#if planting.plant_count}· {planting.plant_count} pied(s){/if}
		</p>
		<p>
			<strong>Résultat :</strong>
			{statusLabels[planting.status]}
			{#if planting.end_cause}({planting.end_cause}){/if}
			{#if planting.rating}· {planting.rating}/5{/if}
			{#if planting.redo !== null}· à refaire : {planting.redo ? 'oui' : 'non'}{/if}
			{#each totals as total (total.unit)}
				· {formatNumber(total.total)} {total.unit}
				{#if planting.plant_count}
					({formatNumber(total.total / planting.plant_count)} {total.unit} par pied)
				{/if}
			{/each}
		</p>
		{#if planting.review}
			<p><em>{planting.review}</em></p>
		{/if}
	{:else}
		<p>Cette variété n'a encore jamais été plantée.</p>
	{/each}

	<p>
		<small>
			La zone indiquée est la zone actuelle de l'emplacement. Pour un pot déplacé depuis, ce
			n'est pas forcément celle où il se trouvait pendant la culture.
		</small>
	</p>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}
