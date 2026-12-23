<!--
	Mise en page commune à toutes les pages d'un jardin.
	Plus d'onglets : la navigation est dans la barre du bas. Ici, seulement :
	- retenir ce jardin comme « jardin en cours » (pour la barre du bas) ;
	- sur le plan, la liste, le journal et « à clôturer » : le nom du jardin
	  (un menu pour en changer s'il y en a plusieurs) et, sur le plan et la
	  liste, le choix Plan / Liste.
	Un +layout.svelte entoure les pages de son dossier et de ses sous-dossiers :
	{@render children()} affiche la page demandée à l'endroit voulu.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import type { LayoutProps } from './$types';
	import { myGardens, setCurrentGarden } from '#lib/gardens.svelte.ts';
	import ClosingBanner from '#lib/components/ClosingBanner.svelte';
	import TasksBanner from '#lib/components/TasksBanner.svelte';
	import HelpButton from '#lib/components/HelpButton.svelte';
	import Tour from '#lib/components/Tour.svelte';
	import { tourSteps, tourSeen, setTourSeen } from '#lib/tour.ts';
	import WeatherBanner from '#lib/components/WeatherBanner.svelte';
	import Icon from '#lib/components/Icon.svelte';

	let { children, params }: LayoutProps = $props();
	const gardenId = $derived(params.id);

	// Ouvrir une page de ce jardin en fait le jardin en cours
	$effect(() => setCurrentGarden(gardenId));

	// page.route.id : le modèle de l'adresse, avec [id] tel quel
	// (ex. '/jardins/[id]/liste') : pratique pour savoir quelle page est affichée
	const routeId = $derived(page.route.id);
	const isPlan = $derived(routeId === '/jardins/[id]');
	const isList = $derived(routeId === '/jardins/[id]/liste');
	const isCalendar = $derived(routeId === '/jardins/[id]/calendrier');
	// La visite guidée : à la première ouverture du plan sur cet appareil (ou après
	// « Revoir la visite » dans Plus). Un court délai laisse le plan se dessiner.
	let touring = $state(false);
	$effect(() => {
		if (!isPlan || tourSeen()) return;
		const timer = setTimeout(() => (touring = true), 900);
		return () => clearTimeout(timer);
	});
	function endTour() {
		touring = false;
		setTourSeen(true);
	}

	// Le sujet de l'aide (« ? ») selon la page affichée
	const helpTopic = $derived(
		isPlan ? 'plan' : isList ? 'liste' : isCalendar ? 'calendrier' : routeId === '/jardins/[id]/journal' ? 'journal' : ''
	);
	const showBar = $derived(
		isPlan ||
			isList ||
			isCalendar ||
			routeId === '/jardins/[id]/journal' ||
			routeId === '/jardins/[id]/a-cloturer'
	);

	const garden = $derived(myGardens.list.find((g) => g.id === gardenId));

	// Changer de jardin en restant sur la même page (plan, liste ou journal) :
	// on remplace l'identifiant du jardin dans l'adresse actuelle
	function switchGarden(id: string) {
		goto(page.url.pathname.replace(gardenId, id));
	}
</script>

{#if showBar}
	<div class="garden-bar">
		{#if myGardens.list.length > 1}
			<label class="switcher">
				<span class="sr-only">Jardin affiché</span>
				<select value={gardenId} onchange={(event) => switchGarden(event.currentTarget.value)}>
					{#each myGardens.list as g (g.id)}
						<option value={g.id}>{g.name}</option>
					{/each}
				</select>
			</label>
		{:else}
			<p class="garden-name">{garden?.name ?? ''}</p>
		{/if}
		<!-- L'aide de la page affichée -->
		<HelpButton topic={helpTopic} />

		{#if isPlan || isList || isCalendar}
			<!-- Trois façons de voir le même jardin : où (plan), quoi (liste), quand (calendrier) -->
			<nav class="segmented" aria-label="Affichage du jardin">
				<a
					href={resolve('/jardins/[id]', { id: gardenId })}
					class:active={isPlan}
					aria-current={isPlan ? 'page' : undefined}><Icon name="map" size={18} /> Plan</a
				>
				<a
					href={resolve('/jardins/[id]/liste', { id: gardenId })}
					class:active={isList}
					aria-current={isList ? 'page' : undefined}><Icon name="list" size={18} /> Liste</a
				>
				<a
					href={resolve('/jardins/[id]/calendrier', { id: gardenId })}
					class:active={isCalendar}
					aria-current={isCalendar ? 'page' : undefined}
					aria-label="Calendrier"><Icon name="calendar" size={18} /><span class="label">Calendrier</span></a
				>
			</nav>
		{/if}
	</div>
	{#if isPlan || isList}
		<ClosingBanner {gardenId} />
		<WeatherBanner {gardenId} />
		<TasksBanner {gardenId} />
	{/if}
{/if}

{@render children()}

{#if touring}
	<Tour steps={tourSteps} onfinish={endTour} />
{/if}

<style>
	.garden-bar {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0 0 0.75rem;
	}
	/* Le nom du jardin, en titre ; avec plusieurs jardins, c'est un menu déroulant */
	.garden-name,
	.switcher select {
		margin: 0;
		font-family: var(--font-title);
		font-weight: 700;
		font-size: 2.1rem;
		line-height: 1.1;
		color: var(--title-ink);
	}
	.switcher select {
		width: auto;
		max-width: 60vw;
		padding: 0.2rem 0.4rem;
		background: none;
		border-color: transparent;
	}
	.switcher select:hover {
		border-color: var(--border);
	}
	/* Le choix Plan / Liste : deux boutons collés, celui affiché en vert plein */
	/* Le « ? » suit le nom du jardin ; Plan / Liste / Calendrier partent à droite */
	.garden-bar .segmented {
		margin-left: auto;
	}
	.segmented {
		display: inline-flex;
		border: 1px solid var(--accent);
		border-radius: 999px;
		overflow: hidden; /* les coins arrondis coupent aussi les fonds */
	}
	.segmented a {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-height: 44px;
		padding: 0 0.9rem;
		color: var(--accent);
		font-weight: 600;
		text-decoration: none;
	}
	/* Sur un écran étroit, le calendrier n'a que son icône (le nom reste lu à voix haute) */
	@media (max-width: 430px) {
		.segmented a {
			padding: 0 0.75rem;
		}
		.segmented .label {
			display: none;
		}
	}
	.segmented a.active {
		color: var(--on-accent);
		background: var(--accent-fill);
	}
</style>
