<!--
	Les tâches du jardin : « Engrais toutes les semaines à partir du 1er avril ».
	- en haut : ce qui est à faire aujourd'hui ou en retard, avec « Fait » ;
	- puis : les prochaines, avec leur date ;
	- puis, repliées : les tâches terminées.
	…/taches?plantation=<id> ouvre le formulaire, la plante déjà choisie
	(lien « + Ajouter une tâche » de la fiche d'une plantation).
-->
<script lang="ts">
	import HelpButton from '#lib/components/HelpButton.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import {
		listTasks,
		createTask,
		deleteTask,
		markDone,
		isDue,
		nextDue,
		repeatText,
		whenText,
		type Task
	} from '#lib/data/tasks.ts';
	import { journalKindLabels, type JournalKind } from '#lib/data/journal.ts';
	import { listCurrentPlantings, type Planting } from '#lib/data/plantings.ts';
	import { today, formatDate } from '#lib/format.ts';
	import { deleteWithUndo } from '#lib/undo.svelte.ts';
	import Icon from '#lib/components/Icon.svelte';

	let { params }: PageProps = $props();
	const gardenId = $derived(params.id);

	let tasks = $state<Task[]>([]);
	let plantings = $state<Planting[]>([]);
	let message = $state('');
	let busyId = $state('');

	// Le nom d'une plantation : « Lavande », « Tomate Cœur de bœuf »
	function plantName(p: Planting): string {
		return p.variety_name === 'Commune' ? p.species_name : `${p.species_name} ${p.variety_name}`;
	}
	const names = $derived(Object.fromEntries(plantings.map((p) => [p.id, plantName(p)])));

	// Les trois groupes, chacun trié par date
	const byNext = (a: Task, b: Task) => nextDue(a)!.localeCompare(nextDue(b)!);
	const due = $derived(tasks.filter((t) => isDue(t, today())).sort(byNext));
	const upcoming = $derived(tasks.filter((t) => nextDue(t) && !isDue(t, today())).sort(byNext));
	const finished = $derived(tasks.filter((t) => !nextDue(t)));

	// La ligne de détails d'une tâche, assemblée en texte (plus simple que des {#if}
	// en cascade, qui mangent les espaces) : « toutes les semaines · dans 3 jours (…) »
	function details(task: Task): string {
		const parts = [repeatText(task.every_days)];
		const next = nextDue(task);
		if (next) parts.push(isDue(task, today()) ? whenText(next, today()) : `${whenText(next, today())} (${formatDate(next)})`);
		if (task.ends_on) parts.push(`jusqu'au ${formatDate(task.ends_on)}`);
		if (task.last_done_on) parts.push(`fait le ${formatDate(task.last_done_on)}`);
		return parts.join(' · ');
	}

	// --- Le formulaire « nouvelle tâche » ---
	const askedPlanting = page.url.searchParams.get('plantation');
	// Le formulaire s'ouvre d'office depuis une fiche (?plantation=) ou le calendrier (?nouvelle=1)
	let formOpen = $state(!!askedPlanting || page.url.searchParams.has('nouvelle'));
	let title = $state('');
	let plantingId = $state<string | null>(askedPlanting);
	let journalKind = $state<JournalKind>('feeding');
	let startsOn = $state(today());
	// La répétition : une seule fois, ou tous les N jours / N semaines
	let repeat = $state<'once' | 'days' | 'weeks'>('weeks');
	let every = $state<number | null>(1);
	let endsOn = $state('');
	let notes = $state('');
	let saving = $state(false);

	// Quelques tâches courantes : un toucher remplit le titre et le type
	const presets: { title: string; kind: JournalKind }[] = [
		{ title: 'Engrais', kind: 'feeding' },
		{ title: 'Arroser', kind: 'watering' },
		{ title: 'Traitement', kind: 'treatment' },
		{ title: 'Tailler', kind: 'pruning' },
		{ title: 'Rempoter', kind: 'transplant' }
	];

	async function load() {
		try {
			[tasks, plantings] = await Promise.all([listTasks(gardenId), listCurrentPlantings(gardenId)]);
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleCreate(event: SubmitEvent) {
		event.preventDefault();
		if (!title.trim()) return;
		if (repeat !== 'once' && (!every || every < 1)) {
			message = 'Indique tous les combien.';
			return;
		}
		saving = true;
		message = '';
		try {
			await createTask({
				garden_id: gardenId,
				planting_id: plantingId,
				title: title.trim(),
				journal_kind: journalKind,
				starts_on: startsOn,
				every_days: repeat === 'once' ? null : repeat === 'weeks' ? every! * 7 : every,
				ends_on: endsOn || null,
				notes: notes.trim() || null
			});
			message = `Tâche « ${title.trim()} » ajoutée.`;
			title = '';
			notes = '';
			formOpen = false;
			await load();
		} catch (error) {
			message = (error as Error).message;
		} finally {
			saving = false;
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

	// Supprimer, avec « Annuler » pendant quelques secondes (comme ailleurs)
	function remove(task: Task) {
		deleteWithUndo(
			`Tâche « ${task.title} » supprimée.`,
			() => (tasks = tasks.filter((t) => t.id !== task.id)), // elle disparaît tout de suite
			() => deleteTask(task.id), // et n'est vraiment supprimée qu'après le délai
			() => load() // « Annuler » : on la fait revenir
		);
	}

	load();
</script>

<div class="title-row">
	<h1>Tâches</h1>
	<HelpButton topic="taches" />
</div>

{#if message}<p class="message" role="status">{message}</p>{/if}

{#if !formOpen}
	<button type="button" class="add-button" onclick={() => (formOpen = true)}>
		<Icon name="plus" size={18} /> Nouvelle tâche
	</button>
{:else}
	<form onsubmit={handleCreate} id="nouvelle">
		<div class="pills" role="group" aria-label="Tâches courantes">
			{#each presets as preset (preset.title)}
				<button
					type="button"
					class="pill"
					class:active={title === preset.title}
					onclick={() => {
						title = preset.title;
						journalKind = preset.kind;
					}}>{preset.title}</button
				>
			{/each}
		</div>
		<label>
			Quoi
			<input bind:value={title} required placeholder="Engrais, arroser les semis…" />
		</label>
		<label>
			Pour
			<select bind:value={plantingId}>
				<option value={null}>Tout le jardin</option>
				{#each plantings as p (p.id)}
					<option value={p.id}>{plantName(p)} ({p.location_name})</option>
				{/each}
			</select>
		</label>
		<div class="two">
			<label>
				À partir du
				<input type="date" bind:value={startsOn} required />
			</label>
			<label>
				Jusqu'au (facultatif)
				<input type="date" bind:value={endsOn} min={startsOn} />
			</label>
		</div>
		<fieldset>
			<legend>Répéter</legend>
			<label class="inline"><input type="radio" bind:group={repeat} value="once" /> Une seule fois</label>
			<label class="inline">
				<input type="radio" bind:group={repeat} value="weeks" /> Toutes les
				<input class="small-number" type="number" min="1" max="52" bind:value={every} disabled={repeat !== 'weeks'} /> semaine(s)
			</label>
			<label class="inline">
				<input type="radio" bind:group={repeat} value="days" /> Tous les
				<input class="small-number" type="number" min="1" max="366" bind:value={every} disabled={repeat !== 'days'} /> jour(s)
			</label>
		</fieldset>
		{#if plantingId}
			<label>
				Noté au journal comme
				<select bind:value={journalKind}>
					{#each Object.entries(journalKindLabels) as [code, kindLabel] (code)}
						<option value={code}>{kindLabel}</option>
					{/each}
				</select>
			</label>
		{/if}
		<label>
			Précision (facultatif)
			<input bind:value={notes} placeholder="ex. : engrais tomate, 1 bouchon pour 5 L" />
		</label>
		<div class="buttons">
			<button type="submit" disabled={saving}>Ajouter la tâche</button>
			<button type="button" class="secondary" onclick={() => (formOpen = false)}>Annuler</button>
		</div>
	</form>
{/if}

{#snippet taskRow(task: Task, showDone: boolean)}
	<li>
		<span class="what">
			<strong>{task.title}</strong>
			· {task.planting_id ? (names[task.planting_id] ?? 'plantation terminée') : 'tout le jardin'}
			<small>{details(task)}</small>
			{#if task.notes}<small>{task.notes}</small>{/if}
		</span>
		<span class="actions">
			{#if showDone}
				<button type="button" class="secondary small" disabled={busyId === task.id} onclick={() => done(task)}>
					<Icon name="check" size={16} /> Fait
				</button>
			{/if}
			<button type="button" class="icon-button" aria-label="Supprimer {task.title}" onclick={() => remove(task)}>
				<Icon name="close" size={18} />
			</button>
		</span>
	</li>
{/snippet}

<h2>À faire</h2>
{#if due.length === 0}
	<p class="hint">Rien pour aujourd'hui.</p>
{:else}
	<ul class="tasks">
		{#each due as task (task.id)}{@render taskRow(task, true)}{/each}
	</ul>
{/if}

{#if upcoming.length > 0}
	<h2>Prochainement</h2>
	<ul class="tasks">
		{#each upcoming as task (task.id)}{@render taskRow(task, false)}{/each}
	</ul>
{/if}

{#if finished.length > 0}
	<details class="fold">
		<summary>Terminées ({finished.length})</summary>
		<ul class="tasks">
			{#each finished as task (task.id)}{@render taskRow(task, false)}{/each}
		</ul>
	</details>
{/if}

<p class="hint">
	Les tâches apparaissent aussi en haut du plan le jour venu. « Fait » ajoute une note au journal de
	la plante.
</p>
<a class="back" href={resolve('/jardins/[id]', { id: gardenId })}><Icon name="back" size={18} /> Jardin</a>

<style>
	form {
		display: grid;
		gap: 0.7rem;
		margin-bottom: 1rem;
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.6rem;
	}
	fieldset {
		display: grid;
		gap: 0.4rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	.inline {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.small-number {
		width: 4.5rem;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.tasks {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.tasks li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--border);
	}
	.what small {
		display: block;
		color: var(--muted);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 0.2rem;
	}
	.icon-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		padding: 0;
		color: var(--muted);
		background: none;
		border: none;
	}
	.hint {
		color: var(--muted);
	}
</style>
