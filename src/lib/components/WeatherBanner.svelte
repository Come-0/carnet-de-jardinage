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
	import { weatherAlerts, dryStreak, type DayForecast, type PlantAlert } from '#lib/weather-alerts.ts';
	import { getWatering, markWatered } from '#lib/data/watering.ts';
	import { today } from '#lib/format.ts';
	import Icon from './Icon.svelte';
	import ProtectForm from './ProtectForm.svelte';

	let { gardenId }: { gardenId: string } = $props();

	let town = $state('');
	let days = $state<DayForecast[]>([]);
	let cold = $state<PlantAlert[]>([]);
	let heat = $state<PlantAlert[]>([]);
	let missingTown = $state(false);
	let unknownTown = $state(''); // la commune indiquée, introuvable
	let protectedAtRisk = $state<string[]>([]); // protégées du froid, qui auraient eu une alerte
	let protecting = $state(''); // la plante dont le formulaire « Protégée » est ouvert
	// Le rappel d'arrosage : null s'il n'y a rien à rappeler
	let dry = $state<{ streak: number; hottest: number } | null>(null);
	let wateredMessage = $state('');
	let wateringBusy = $state(false);

	async function load(id: string) {
		const position = await gardenPosition(id);
		if (!position) {
			missingTown = true;
			return;
		}
		town = position.town;
		const [all, plants, watering] = await Promise.all([
			forecast(position.latitude, position.longitude),
			plantLimits(id, today()),
			getWatering(id)
		]);
		// Les alertes regardent les jours à venir ; le rappel d'arrosage, les jours passés
		const week = all.filter((d) => d.day >= today());
		days = week;
		({ cold, heat } = weatherAlerts(week, plants));
		dry = null;
		if (watering?.watering_alert) {
			const found = dryStreak(all, today(), watering.last_watered_on, watering.watering_min_temp);
			if (found.streak >= watering.watering_days) dry = found;
		}
		// Les plantes protégées qui auraient eu froid : on le rappelle discrètement
		protectedAtRisk = [
			...new Set(plants.filter((p) => p.coldProtected && p.min !== null && week.some((d) => d.min < p.min!)).map((p) => p.name))
		];
	}

	$effect(() => {
		const id = gardenId;
		town = '';
		days = [];
		cold = [];
		heat = [];
		missingTown = false;
		unknownTown = '';
		dry = null;
		wateredMessage = '';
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

	// « J'ai arrosé » : noté pour le jardin, le rappel tombe pour tous ses membres
	async function watered() {
		wateringBusy = true;
		try {
			await markWatered(gardenId, today());
			dry = null;
			wateredMessage = "Arrosage noté : le rappel s'arrête pour tout le monde.";
		} catch (error) {
			wateredMessage = (error as Error).message;
		} finally {
			wateringBusy = false;
		}
	}
</script>

<!-- Le rappel d'arrosage, pour tout le jardin -->
{#if dry}
	<section class="alert watering" aria-label="Rappel d'arrosage">
		<p>
			<strong>Arrosage :</strong> {dry.streak} jours chauds et secs de suite (jusqu'à {deg(dry.hottest)}).
		</p>
		<button type="button" class="secondary small" disabled={wateringBusy} onclick={watered}>J'ai arrosé</button>
	</section>
{:else if wateredMessage}
	<p class="hint" role="status">{wateredMessage}</p>
{/if}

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
			<p><strong>Froid :</strong></p>
			<ul class="cold">
				{#each cold as alert (alert.name)}
					<li>
						<span>{alert.name} {dayName(alert.day)} ({deg(alert.temp)}, supporte {deg(alert.limit)})</span>
						{#if alert.plants.length > 0 && protecting !== alert.name}
							<!-- Déjà protégée ? Un toucher, et l'alerte s'arrête pour elle -->
							<button type="button" class="secondary small" onclick={() => (protecting = alert.name)}>Protégée</button>
						{/if}
					</li>
					{#if protecting === alert.name}
						<ProtectForm
							plants={alert.plants}
							oncancel={() => (protecting = '')}
							onsaved={() => {
								protecting = '';
								load(gardenId).catch(() => {});
							}}
						/>
					{/if}
				{/each}
			</ul>
		{/if}
		{#if heat.length > 0}
			<p>
				<strong>Chaleur :</strong>
				{#each heat as alert, i (alert.name)}{i > 0 ? ' ; ' : ''}{alert.name}
					{dayName(alert.day)} ({deg(alert.temp)}, supporte {deg(alert.limit)}){/each}.
			</p>
		{/if}
		{#if protectedAtRisk.length > 0}
			<p class="muted-note">Protégées, plus signalées : {protectedAtRisk.join(', ')}.</p>
		{/if}
		{#if todayForecast}{@render week()}{/if}
	</section>
{:else if todayForecast}
	{#if protectedAtRisk.length > 0}
		<p class="hint">Gel prévu, mais protégées : {protectedAtRisk.join(', ')}.</p>
	{/if}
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
	.watering {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
	}
	.cold {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.cold li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.2rem 0;
	}
	.muted-note {
		font-size: 0.9em;
		opacity: 0.85;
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
