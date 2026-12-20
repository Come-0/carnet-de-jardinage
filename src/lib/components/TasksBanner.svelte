<!--
	Le bandeau « À faire », en haut du plan et de la liste : les tâches du jour
	(et celles en retard), avec un bouton « Fait » pour chacune.
	Rien ne s'affiche s'il n'y a rien à faire.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { listTasks, markDone, isDue, nextDue, whenText, type Task } from '#lib/data/tasks.ts';
	import { listCurrentPlantings } from '#lib/data/plantings.ts';
	import { today } from '#lib/format.ts';
	import Icon from './Icon.svelte';

	let { gardenId }: { gardenId: string } = $props();

	let tasks = $state<Task[]>([]);
	let names = $state<Record<string, string>>({}); // id de plantation → son nom
	let busyId = $state(''); // la tâche en cours d'enregistrement
	let message = $state('');

	// Les tâches à faire aujourd'hui ou en retard, les plus en retard d'abord
	const due = $derived(
		tasks.filter((task) => isDue(task, today())).sort((a, b) => nextDue(a)!.localeCompare(nextDue(b)!))
	);

	async function load(id: string) {
		const [list, plantings] = await Promise.all([listTasks(id), listCurrentPlantings(id)]);
		tasks = list;
		names = Object.fromEntries(
			plantings.map((p) => [p.id, p.variety_name === 'Commune' ? p.species_name : `${p.species_name} ${p.variety_name}`])
		);
	}

	// Relancé à chaque changement de jardin
	$effect(() => {
		const id = gardenId;
		tasks = [];
		load(id).catch(() => {
			// Sans réseau (ou avant le script 13), pas de bandeau
		});
	});

	async function done(task: Task) {
		busyId = task.id;
		message = '';
		try {
			await markDone(task, today());
			// On met la liste à jour sur place : la tâche disparaît du bandeau
			tasks = tasks.map((t) => (t.id === task.id ? { ...t, last_done_on: today() } : t));
			message = task.planting_id ? `« ${task.title} » : fait, noté au journal.` : `« ${task.title} » : fait.`;
		} catch (error) {
			message = (error as Error).message;
		} finally {
			busyId = '';
		}
	}
</script>

{#if due.length > 0 || message}
	<section class="todo" aria-label="À faire">
		{#if due.length > 0}
			<h3><Icon name="bell" size={18} /> À faire</h3>
			<ul>
				{#each due as task (task.id)}
					<li>
						<span class="what">
							<strong>{task.title}</strong>
							{#if task.planting_id && names[task.planting_id]}· {names[task.planting_id]}{/if}
							<small>{whenText(nextDue(task)!, today())}</small>
						</span>
						<button type="button" class="secondary small" disabled={busyId === task.id} onclick={() => done(task)}>
							<Icon name="check" size={16} /> Fait
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		{#if message}<p class="done" role="status">{message}</p>{/if}
		<a href={resolve('/jardins/[id]/taches', { id: gardenId })}>Toutes les tâches</a>
	</section>
{/if}

<style>
	.todo {
		margin: 0 0 0.75rem;
		padding: 0.5rem 0.9rem;
		background: var(--note-bg);
		border-radius: var(--radius);
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin: 0.2rem 0 0.4rem;
		font-size: 1rem;
		font-family: inherit;
	}
	ul {
		margin: 0 0 0.4rem;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.3rem 0;
		border-top: 1px solid var(--border);
	}
	li:first-child {
		border-top: none;
	}
	.what small {
		display: block;
		color: var(--muted);
	}
	.done {
		margin: 0.2rem 0 0.4rem;
	}
	a {
		display: inline-block;
		padding: 0.3rem 0;
	}
</style>
