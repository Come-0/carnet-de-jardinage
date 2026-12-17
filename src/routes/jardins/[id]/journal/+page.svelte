<!--
	Journal du jardin : tout ce qui s'est passé, toutes plantes confondues
	(notes, photos, récoltes, plantations, fins), du plus récent au plus ancien.
	Un menu permet de ne garder qu'une plante.
-->
<script lang="ts">
	import type { PageProps } from './$types';
	import { listGardenHistory, type HistoryEvent } from '#lib/data/history.ts';
	import { photoUrls } from '#lib/data/photos.ts';
	import HistoryList from '#lib/components/HistoryList.svelte';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);

	let events = $state<HistoryEvent[]>([]);
	let urls = $state<Record<string, string>>({});
	let loaded = $state(false);
	let message = $state('');
	let plantFilter = $state(''); // '' = toutes les plantes

	// Les plantes présentes dans l'historique, pour le menu (une seule fois chacune).
	// Une Map garde un seul élément par clé : ici, par plantation.
	const plants = $derived.by(() => {
		const map = new Map<string, string>();
		for (const event of events) map.set(event.plantingId, event.plantLabel);
		// [...map] transforme la Map en liste de paires [id, nom], triées par nom
		return [...map].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
	});

	const shown = $derived(plantFilter ? events.filter((e) => e.plantingId === plantFilter) : events);

	async function load(id: string) {
		loaded = false;
		message = '';
		try {
			events = await listGardenHistory(id);
			// Les adresses des photos (les chemins des notes qui en ont une)
			const paths = events.flatMap((e) => (e.kind === 'journal' && e.entry.photo_path ? [e.entry.photo_path] : []));
			urls = await photoUrls(paths);
		} catch (error) {
			message = (error as Error).message;
		} finally {
			loaded = true;
		}
	}

	// Recharge si l'on change de jardin depuis le menu du haut
	$effect(() => {
		plantFilter = '';
		load(gardenId);
	});
</script>

<h1>Journal</h1>

{#if plants.length > 1}
	<label class="filter">
		Plante
		<select bind:value={plantFilter}>
			<option value="">Toutes les plantes</option>
			{#each plants as [id, label] (id)}
				<option value={id}>{label}</option>
			{/each}
		</select>
	</label>
{/if}

{#if loaded && events.length === 0}
	<p>
		Le journal est vide. Note une observation, une photo ou une récolte avec le bouton « + » en bas
		de l'écran.
	</p>
{/if}

<HistoryList events={shown} {urls} {gardenId} showPlant />

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	.filter {
		max-width: 24rem;
	}
</style>
