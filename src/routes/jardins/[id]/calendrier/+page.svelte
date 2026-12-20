<!--
	Le calendrier du jardin : ce qu'il y a à faire, et quand. Les tâches répétées
	y apparaissent à chacune de leurs dates sur les 8 semaines à venir (en
	supposant qu'elles sont faites le jour prévu) ; les plantations prévues, elles,
	y sont toutes, même dans plusieurs mois.
	En haut, ce qui est en retard ou pour aujourd'hui, avec « Fait ».
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import { listTasks, markDone, type Task } from '#lib/data/tasks.ts';
	import { occurrences, addDays, repeatText } from '#lib/schedule.ts';
	import { listCurrentPlantings, type Planting } from '#lib/data/plantings.ts';
	import { today } from '#lib/format.ts';
	import Icon from '#lib/components/Icon.svelte';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);

	const WEEKS = 8;
	let tasks = $state<Task[]>([]);
	let plantings = $state<Planting[]>([]);
	let message = $state('');
	let busyId = $state('');

	const plantName = (p: Planting) =>
		p.variety_name === 'Commune' ? p.species_name : `${p.species_name} ${p.variety_name}`;
	const names = $derived(Object.fromEntries(plantings.map((p) => [p.id, plantName(p)])));

	// Une ligne du calendrier : une tâche à une date, ou une plantation prévue
	type Entry =
		| { kind: 'task'; day: string; task: Task }
		| { kind: 'planting'; day: string; planting: Planting };

	// Toutes les lignes jusqu'à dans 8 semaines, rangées par jour
	const days = $derived.by(() => {
		const until = addDays(today(), WEEKS * 7);
		const entries: Entry[] = [];
		for (const task of tasks) {
			for (const day of occurrences(task, until)) entries.push({ kind: 'task', day, task });
		}
		for (const planting of plantings) {
			// Toutes les plantations prévues, quelle que soit leur date (au printemps…)
			if (planting.status === 'planned') {
				entries.push({ kind: 'planting', day: planting.planted_on, planting });
			}
		}
		// Ce qui est en retard est regroupé sous « aujourd'hui »
		const byDay = new Map<string, Entry[]>();
		for (const entry of entries.sort((a, b) => a.day.localeCompare(b.day))) {
			const key = entry.day < today() ? today() : entry.day;
			byDay.set(key, [...(byDay.get(key) ?? []), entry]);
		}
		return [...byDay].sort(([a], [b]) => a.localeCompare(b));
	});

	// « aujourd'hui », « demain », « lundi 22 décembre »
	function dayTitle(day: string): string {
		if (day === today()) return "Aujourd'hui";
		if (day === addDays(today(), 1)) return 'Demain';
		const text = new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
		return text.charAt(0).toUpperCase() + text.slice(1);
	}

	async function load() {
		try {
			[tasks, plantings] = await Promise.all([listTasks(gardenId), listCurrentPlantings(gardenId)]);
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function done(task: Task) {
		busyId = task.id;
		message = '';
		try {
			await markDone(task, today());
			tasks = tasks.map((t) => (t.id === task.id ? { ...t, last_done_on: today() } : t));
			message = task.planting_id ? `« ${task.title} » : fait, noté au journal.` : `« ${task.title} » : fait.`;
		} catch (error) {
			message = (error as Error).message;
		} finally {
			busyId = '';
		}
	}

	load();
</script>

<h1 class="sr-only">Calendrier du jardin</h1>

{#if message}<p class="message" role="status">{message}</p>{/if}

<div class="actions">
	<a class="add-button" href={resolve('/jardins/[id]/taches', { id: gardenId }) + '?nouvelle=1'}>
		<Icon name="plus" size={18} /> Planifier une tâche
	</a>
	<a href={resolve('/jardins/[id]/taches', { id: gardenId })}>Toutes les tâches</a>
</div>

{#each days as [day, entries] (day)}
	<section class="day">
		<h2>{dayTitle(day)}</h2>
		<ul>
			{#each entries as entry, i (i)}
				<li>
					{#if entry.kind === 'task'}
						<span class="what">
							<strong>{entry.task.title}</strong>
							· {entry.task.planting_id ? (names[entry.task.planting_id] ?? 'plantation terminée') : 'tout le jardin'}
							<small>
								{entry.day < today() ? 'en retard · ' : ''}{repeatText(entry.task.every_days)}
							</small>
						</span>
						{#if day === today()}
							<button type="button" class="secondary small" disabled={busyId === entry.task.id} onclick={() => done(entry.task)}>
								<Icon name="check" size={16} /> Fait
							</button>
						{/if}
					{:else}
						<span class="what">
							<strong>Planter</strong> ·
							<a href={resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId: entry.planting.id })}>
								{plantName(entry.planting)}
							</a>
							<small>{entry.day < today() ? 'prévu, date passée · ' : 'prévu · '}{entry.planting.location_name}</small>
						</span>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{:else}
	<p class="hint">
		Rien de prévu pour l'instant. Planifie une tâche (engrais, arrosage, traitement…) ou une
		plantation : elle apparaîtra ici à sa date.
	</p>
{/each}

<style>
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem 1rem;
		margin-bottom: 0.5rem;
	}
	.day h2 {
		margin: 1rem 0 0.3rem;
		font-size: 1.35rem;
	}
	.day ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.day li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		min-height: 44px;
		padding: 0.35rem 0;
		border-bottom: 1px solid var(--border);
	}
	.what small {
		display: block;
		color: var(--muted);
	}
	.hint {
		color: var(--muted);
	}
</style>
