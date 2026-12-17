<!--
	« Liste » : le même jardin que le plan, sous forme de liste.
	Ce qui pousse, emplacement par emplacement (chaque ligne s'ouvre sur la fiche),
	puis les emplacements libres, en bulles : un toucher pour y planter.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import { listZones, type Zone } from '#lib/data/zones.ts';
	import { listLocations, kindLabels, type GardenLocation } from '#lib/data/locations.ts';
	import { listCurrentPlantings, type Planting } from '#lib/data/plantings.ts';
	import { formatDate } from '#lib/format.ts';
	import Icon from '#lib/components/Icon.svelte';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);

	let zones = $state<Zone[]>([]);
	let locations = $state<GardenLocation[]>([]);
	let plantings = $state<Planting[]>([]); // seulement les plantations prévues ou en place
	let loaded = $state(false);
	let message = $state('');

	async function load() {
		try {
			zones = await listZones(gardenId);
			locations = await listLocations(gardenId);
			plantings = await listCurrentPlantings(gardenId);
		} catch (error) {
			message = (error as Error).message;
		} finally {
			loaded = true;
		}
	}

	// Les plantations en cours d'un emplacement
	function plantingsIn(locationId: string): Planting[] {
		return plantings.filter((planting) => planting.location_id === locationId);
	}

	// Le nom d'une zone, pour le sous-titre d'un emplacement
	function zoneName(zoneId: string | null): string {
		return zones.find((zone) => zone.id === zoneId)?.name ?? '';
	}

	// Les emplacements occupés, puis les libres : `.filter` garde ceux qui
	// remplissent la condition
	const occupied = $derived(locations.filter((l) => plantingsIn(l.id).length > 0));
	const free = $derived(locations.filter((l) => plantingsIn(l.id).length === 0));

	load();
</script>

<h1 class="sr-only">Liste du jardin</h1>

{#each occupied as location (location.id)}
	<h2>
		{location.name}
		<small>
			{location.covers_garden ? 'tout le jardin' : kindLabels[location.kind]}{location.zone_id
				? ` · ${zoneName(location.zone_id)}`
				: ''}
		</small>
	</h2>
	<ul class="rows">
		{#each plantingsIn(location.id) as planting (planting.id)}
			<li>
				<a
					class="row-link"
					href={resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId: planting.id })}
				>
					<span class="grow">
						{planting.variety_name === 'Commune'
							? planting.species_name
							: `${planting.species_name} ${planting.variety_name}`}
						<small>
							{planting.status === 'planned' ? 'prévue le' : 'depuis le'}
							{formatDate(planting.planted_on)}{planting.plant_count ? ` · ${planting.plant_count} pied(s)` : ''}
						</small>
					</span>
					<span class="chevron"><Icon name="chevron" /></span>
				</a>
			</li>
		{/each}
	</ul>
{/each}

{#if free.length > 0}
	<h2>Emplacements libres</h2>
	<p class="hint">Touche un emplacement pour y planter.</p>
	<div class="pills">
		{#each free as location (location.id)}
			<a
				class="pill"
				href={resolve(`/jardins/[id]/plantations/nouvelle?emplacement=${location.id}`, { id: gardenId })}
				>{location.name}</a
			>
		{/each}
	</div>
{/if}

{#if loaded && locations.length === 0}
	<p>
		Aucun emplacement pour l'instant : commence par créer tes zones et tes emplacements dans les
		<a href={resolve('/jardins/[id]/reglages', { id: gardenId })}>réglages du jardin</a>.
	</p>
{/if}

{#if loaded}
	<p class="closing">
		<a href={resolve('/jardins/[id]/a-cloturer', { id: gardenId })}>Clôturer une plantation (bilan)</a>
	</p>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	h2 small {
		font-family: var(--font-body);
		font-size: 0.85rem;
	}
	.hint {
		margin: 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.closing {
		margin-top: 2rem;
	}
	.closing a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
</style>
