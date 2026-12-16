<!-- Vue « Au jardin aujourd'hui » : ce qui pousse où, zone par zone -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import { getGarden, type Garden } from '#lib/data/gardens.ts';
	import { listZones, exposureLabels, type Zone } from '#lib/data/zones.ts';
	import { listLocations, kindLabels, type GardenLocation } from '#lib/data/locations.ts';
	import { listCurrentPlantings, type Planting } from '#lib/data/plantings.ts';
	import { formatDate } from '#lib/format.ts';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);

	let garden = $state<Garden | null>(null);
	let zones = $state<Zone[]>([]);
	let locations = $state<GardenLocation[]>([]);
	let plantings = $state<Planting[]>([]); // seulement les plantations prévues ou en place
	let message = $state('');

	async function load() {
		try {
			garden = await getGarden(gardenId);
			zones = await listZones(gardenId);
			locations = await listLocations(gardenId);
			plantings = await listCurrentPlantings(gardenId);
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Les emplacements d'une zone (zoneId = null : ceux qui n'ont pas de zone).
	// `.filter` garde les éléments qui remplissent la condition, comme `.find`,
	// mais renvoie TOUS ceux qui conviennent, sous forme de liste.
	function locationsIn(zoneId: string | null): GardenLocation[] {
		return locations.filter((location) => location.zone_id === zoneId);
	}

	// Les plantations en cours d'un emplacement
	function plantingsIn(locationId: string): Planting[] {
		return plantings.filter((planting) => planting.location_id === locationId);
	}

	load();
</script>

<!--
	Un « snippet » est un morceau de HTML réutilisable, un peu comme une fonction
	qui renverrait du HTML. On le définit une fois avec {#snippet nom(paramètres)}
	et on l'affiche où l'on veut avec {@render nom(valeurs)}.
	Ici, il affiche une liste d'emplacements avec leurs plantations : il sert
	pour chaque zone, puis pour les emplacements sans zone.
-->
{#snippet locationList(list: GardenLocation[])}
	{#each list as location (location.id)}
		<h3>{location.name} <small>({kindLabels[location.kind]})</small></h3>
		<ul>
			{#each plantingsIn(location.id) as planting (planting.id)}
				<li>
					<a
						href={resolve('/jardins/[id]/plantations/[plantingId]', {
							id: gardenId,
							plantingId: planting.id
						})}
					>
						{planting.species_name} {planting.variety_name}
					</a>
					{#if planting.plant_count} · {planting.plant_count} pied(s){/if}
					· {planting.status === 'planned' ? 'prévue le' : 'depuis le'}
					{formatDate(planting.planted_on)}
				</li>
			{:else}
				<li>Rien pour l'instant.</li>
			{/each}
			<li>
				<a
					href={resolve(`/jardins/[id]/plantations/nouvelle?emplacement=${location.id}`, {
						id: gardenId
					})}>+ Planter ici</a
				>
			</li>
		</ul>
	{:else}
		<p>Aucun emplacement dans cette zone.</p>
	{/each}
{/snippet}

<p><a href={resolve('/')}>← Mes jardins</a></p>

{#if garden}
	<h1>{garden.name}</h1>
	<p>
		<a href={resolve('/jardins/[id]/plan', { id: gardenId })}>Plan</a>
		·
		<a href={resolve('/jardins/[id]/plantations/nouvelle', { id: gardenId })}>+ Nouvelle plantation</a>
		·
		<a href={resolve('/jardins/[id]/a-cloturer', { id: gardenId })}>À clôturer</a>
		·
		<a href={resolve('/jardins/[id]/reglages', { id: gardenId })}>Réglages du jardin</a>
	</p>

	{#each zones as zone (zone.id)}
		<h2>
			{zone.name}
			{#if zone.exposure}<small>({exposureLabels[zone.exposure]})</small>{/if}
		</h2>
		{@render locationList(locationsIn(zone.id))}
	{/each}

	{#if locationsIn(null).length > 0}
		<h2>Sans zone</h2>
		{@render locationList(locationsIn(null))}
	{/if}

	{#if locations.length === 0}
		<p>
			Aucun emplacement pour l'instant : commence par créer tes zones et tes emplacements dans les
			<a href={resolve('/jardins/[id]/reglages', { id: gardenId })}>réglages du jardin</a>.
		</p>
	{/if}
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}
