<!--
	La météo du jardin, en haut du plan et de la liste :
	- une alerte quand une plante en place risque d'avoir trop froid ou trop chaud
	  dans les 7 jours (selon les températures renseignées sur sa variété) ;
	- sinon, une ligne discrète avec les températures du jour, qu'on peut déplier
	  pour voir la semaine.
	Rien ne s'affiche si le jardin n'a pas de commune, ou sans réseau.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { gardenPosition, forecast, plantLimits, TownNotFound } from '#lib/data/weather.ts';
	import { weatherAlerts, type DayForecast, type PlantAlert } from '#lib/weather-alerts.ts';
	import { today } from '#lib/format.ts';
	import Icon from './Icon.svelte';

	let { gardenId }: { gardenId: string } = $props();

	let town = $state('');
	let days = $state<DayForecast[]>([]);
	let cold = $state<PlantAlert[]>([]);
	let heat = $state<PlantAlert[]>([]);
	let missingTown = $state(false);
	let unknownTown = $state(''); // la commune indiquée, introuvable

	async function load(id: string) {
		const position = await gardenPosition(id);
		if (!position) {
			missingTown = true;
			return;
		}
		town = position.town;
		const [week, plants] = await Promise.all([forecast(position.latitude, position.longitude), plantLimits(id)]);
		days = week;
		({ cold, heat } = weatherAlerts(week, plants));
	}

	$effect(() => {
		const id = gardenId;
		town = '';
		days = [];
		cold = [];
		heat = [];
		missingTown = false;
		unknownTown = '';
		load(id).catch((error) => {
			if (error instanceof TownNotFound) unknownTown = error.message;
			// Sinon (sans réseau, ou avant le script 13) : pas de météo, sans message
		});
	});

	// « aujourd'hui », « demain », ou le jour de la semaine : « jeudi »
	function dayName(day: string): string {
		if (day === today()) return "aujourd'hui";
		const tomorrow = new Date(`${today()}T12:00:00`);
		tomorrow.setDate(tomorrow.getDate() + 1);
		if (day === tomorrow.toISOString().slice(0, 10)) return 'demain';
		return new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' });
	}
	// Un degré arrondi, avec le vrai signe moins : −3 °C
	// (\u00a0 : une espace insécable, pour que « °C » ne parte pas seul à la ligne)
	const deg = (t: number) => `${Math.round(t)}`.replace('-', '−') + '\u00a0°C';
	const todayForecast = $derived(days.find((d) => d.day === today()) ?? days[0]);
</script>

<!-- La semaine, repliée : un toucher la déplie (dans l'alerte s'il y en a une) -->
{#snippet week()}
	<details class="week">
		<summary>
			<Icon name="thermometer" size={16} />
			{town} : {deg(todayForecast!.min)} / {deg(todayForecast!.max)} aujourd'hui
		</summary>
		<ul>
			{#each days as d (d.day)}
				<li><span>{dayName(d.day)}</span> <span>{deg(d.min)} / {deg(d.max)}</span></li>
			{/each}
		</ul>
		<small>Prévisions Open-Meteo. Les alertes utilisent les températures renseignées sur chaque variété, dans le catalogue.</small>
	</details>
{/snippet}

{#if cold.length > 0 || heat.length > 0}
	<section class="alert" aria-label="Alerte météo">
		{#if cold.length > 0}
			<p>
				<strong>Froid :</strong>
				{#each cold as alert, i (alert.name)}{i > 0 ? ' ; ' : ''}{alert.name}
					{dayName(alert.day)} ({deg(alert.temp)}, supporte {deg(alert.limit)}){/each}.
			</p>
		{/if}
		{#if heat.length > 0}
			<p>
				<strong>Chaleur :</strong>
				{#each heat as alert, i (alert.name)}{i > 0 ? ' ; ' : ''}{alert.name}
					{dayName(alert.day)} ({deg(alert.temp)}, supporte {deg(alert.limit)}){/each}.
			</p>
		{/if}
		{#if todayForecast}{@render week()}{/if}
	</section>
{:else if todayForecast}
	{@render week()}
{:else if unknownTown}
	<p class="hint">
		Météo : la commune « {unknownTown} » est introuvable. Vérifie son nom, ou indique son code postal,
		dans les <a href={resolve('/jardins/[id]/reglages', { id: gardenId })}>réglages</a>.
	</p>
{:else if missingTown}
	<p class="hint">
		Pour la météo, indique la commune du jardin dans les
		<a href={resolve('/jardins/[id]/reglages', { id: gardenId })}>réglages</a>.
	</p>
{/if}

<style>
	.alert {
		margin: 0 0 0.6rem;
		padding: 0.5rem 0.9rem;
		color: var(--warn-ink);
		background: var(--warn-bg);
		border: 1px solid var(--warn-border);
		border-radius: var(--radius);
	}
	.alert p {
		margin: 0.2rem 0;
	}
	.week {
		margin: 0 0 0.6rem;
		color: var(--muted);
	}
	.alert .week {
		margin: 0.2rem 0 0;
		color: inherit;
	}
	.week summary {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 36px;
		cursor: pointer;
	}
	.week ul {
		margin: 0.2rem 0;
		padding: 0;
		list-style: none;
		max-width: 22rem;
	}
	.week li {
		display: flex;
		justify-content: space-between;
		padding: 0.15rem 0;
	}
	.hint {
		color: var(--muted);
		margin: 0 0 0.6rem;
	}
</style>
