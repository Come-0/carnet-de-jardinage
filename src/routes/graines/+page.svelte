<!--
	Mes graines : le stock, ce qu'il faut semer ce mois-ci, et le bouton « Semer »
	qui ouvre une nouvelle plantation déjà remplie.
	Chaque sachet est une ligne : « Semer » reste visible (c'est le geste
	fréquent) ; toucher la ligne ouvre le reste (modifier, épuisé, supprimer).
-->
<script lang="ts">
	import HelpButton from '#lib/components/HelpButton.svelte';
	import { resolve } from '$app/paths';
	import { session } from '#lib/session.svelte.ts';
	import { myGardens } from '#lib/gardens.svelte.ts';
	import { listPlantableVarieties, type Variety } from '#lib/data/catalog.ts';
	import {
		listMySeeds,
		createSeed,
		updateSeed,
		setUsedUp,
		deleteSeed,
		isSowingTime,
		sowingText,
		sowMethodLabels,
		seedLabel,
		monthNames,
		type Seed,
		type SeedFields
	} from '#lib/data/seeds.ts';
	import { formatDate, today } from '#lib/format.ts';
	import SeedForm from '#lib/components/SeedForm.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { deleteWithUndo } from '#lib/undo.svelte.ts';

	let seeds = $state<Seed[]>([]);
	let varieties = $state<Variety[]>([]);
	let message = $state('');
	let editingId = $state<string | null>(null); // le sachet ouvert
	let adding = $state(false); // le formulaire d'ajout est-il ouvert ?

	// Le mois en cours, de 1 à 12 (getMonth() compte de 0 à 11, d'où le + 1)
	const month = new Date().getMonth() + 1;

	const inStock = $derived(seeds.filter((seed) => !seed.used_up));
	const usedUp = $derived(seeds.filter((seed) => seed.used_up));
	const sowNow = $derived(inStock.filter((seed) => isSowingTime(seed, month)));

	async function load() {
		if (!session.user) return;
		try {
			seeds = await listMySeeds(session.user.id);
			varieties = await listPlantableVarieties();
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleCreate(fields: SeedFields) {
		message = '';
		try {
			await createSeed(fields);
			await load();
			adding = false;
			message = 'Graines ajoutées.';
		} catch (error) {
			message = (error as Error).message;
			throw error;
		}
	}

	async function handleUpdate(id: string, fields: SeedFields) {
		message = '';
		try {
			await updateSeed(id, fields);
			await load();
			editingId = null;
			message = 'Graines modifiées.';
		} catch (error) {
			message = (error as Error).message;
			throw error;
		}
	}

	async function toggleUsedUp(seed: Seed) {
		try {
			await setUsedUp(seed.id, !seed.used_up);
			editingId = null;
			await load();
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Supprimé tout de suite, avec « Annuler » pendant quelques secondes
	function handleDelete(seed: Seed) {
		editingId = null;
		deleteWithUndo(
			'Graines supprimées',
			() => (seeds = seeds.filter((s) => s.id !== seed.id)),
			() => deleteSeed(seed.id),
			() => void load()
		);
	}

	// L'adresse du formulaire de plantation, prérempli avec ces graines
	function sowLink(gardenId: string, seed: Seed): string {
		return resolve(`/jardins/[id]/plantations/nouvelle?graines=${seed.id}`, { id: gardenId });
	}

	load();
</script>

<a class="back" href={resolve('/plus')}><Icon name="back" size={18} /> Plus</a>

<div class="title-row">
	<h1>Mes graines</h1>
	<HelpButton topic="graines" />
</div>

<!-- Le formulaire d'ajout reste fermé tant qu'on n'en a pas besoin -->
{#if adding}
	{#if varieties.length === 0}
		<p>
			Les graines se rattachent à une plante de <a href={resolve('/catalogue')}>ton catalogue</a> :
			ajoute d'abord l'espèce, puis reviens ici.
		</p>
	{:else}
		<SeedForm {varieties} submitLabel="Ajouter au stock" onsave={handleCreate} oncancel={() => (adding = false)} />
	{/if}
{:else}
	<button type="button" class="secondary add-button" onclick={() => (adding = true)}>
		<Icon name="plus" size={18} /> Ajouter des graines
	</button>
{/if}

<!-- Un morceau réutilisé deux fois : la description d'un sachet -->
{#snippet seedDetails(seed: Seed)}
	<span class="facts">
		{#if seed.quantity}<span>{seed.quantity}</span>{/if}
		{#if seed.sow_from}<span>semis {sowingText(seed)}</span>{/if}
		{#if seed.sow_method}<span>{sowMethodLabels[seed.sow_method].toLowerCase()}</span>{/if}
		{#if seed.best_before}
			<!-- Les dates AAAA-MM-JJ se comparent comme du texte -->
			<span class:expired={seed.best_before < today()}>
				{seed.best_before < today() ? 'périmées depuis le' : 'avant le'} {formatDate(seed.best_before)}
			</span>
		{/if}
		{#if seed.source}<span>{seed.source}</span>{/if}
	</span>
{/snippet}

<!-- Les liens « Semer », un par jardin -->
{#snippet sowButtons(seed: Seed)}
	{#each myGardens.list as garden (garden.id)}
		<a class="pill" href={sowLink(garden.id, seed)}>
			Semer{myGardens.list.length > 1 ? ` · ${garden.name}` : ''}
		</a>
	{/each}
{/snippet}

{#if sowNow.length > 0}
	<section class="now">
		<h2>À semer en {monthNames[month]}</h2>
		<ul>
			{#each sowNow as seed (seed.id)}
				<li>
					<strong>{seedLabel(seed)}</strong>
					{#if seed.sow_method}· {sowMethodLabels[seed.sow_method].toLowerCase()}{/if}
					<span class="buttons">{@render sowButtons(seed)}</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<h2>Mon stock ({inStock.length})</h2>
{#if inStock.length > 0}
	<p class="hint">Touche un sachet pour le modifier, le marquer épuisé ou le supprimer.</p>
	<ul class="rows">
		{#each inStock as seed (seed.id)}
			<li>
				<div class="seed-row">
					<!-- Toute la ligne ouvre (ou referme) le sachet. aria-expanded : ouvert ou non -->
					<button
						type="button"
						class="row-link"
						aria-expanded={editingId === seed.id}
						onclick={() => (editingId = editingId === seed.id ? null : seed.id)}
					>
						<span class="grow">
							<strong>{seedLabel(seed)}</strong>
							{@render seedDetails(seed)}
							{#if seed.notes}<small class="notes">{seed.notes}</small>{/if}
						</span>
					</button>
					<span class="sow">{@render sowButtons(seed)}</span>
				</div>
				{#if editingId === seed.id}
					<div class="details">
						<SeedForm
							{seed}
							{varieties}
							submitLabel="Enregistrer"
							onsave={(fields) => handleUpdate(seed.id, fields)}
							oncancel={() => (editingId = null)}
						/>
						<div class="buttons">
							<button type="button" class="secondary small" onclick={() => toggleUsedUp(seed)}>Sachet épuisé</button>
							<button type="button" class="small danger-outline" onclick={() => handleDelete(seed)}>Supprimer</button>
						</div>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{:else}
	<p>Aucune graine en stock pour l'instant.</p>
{/if}

{#if usedUp.length > 0}
	<details class="fold">
		<summary>Sachets épuisés ({usedUp.length})</summary>
		<div class="fold-body">
			{#each usedUp as seed (seed.id)}
				<section class="seed">
					<strong>{seedLabel(seed)}</strong>
					{@render seedDetails(seed)}
					<span class="buttons">
						<button type="button" class="secondary small" onclick={() => toggleUsedUp(seed)}>
							Remettre en stock
						</button>
						<button type="button" class="small danger-outline" onclick={() => handleDelete(seed)}>Supprimer</button>
					</span>
				</section>
			{/each}
		</div>
	</details>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	.now {
		padding: 0.5rem 1rem;
		margin: 1rem 0;
		background: var(--note-bg);
		border-radius: var(--radius);
	}
	.now h2 {
		margin-top: 0.4rem;
	}
	.now ul {
		list-style: none;
		padding: 0;
	}
	.now li {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.4rem;
		padding: 0.3rem 0;
	}
	.hint {
		margin: 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
	/* Une ligne de sachet : le texte (qui s'ouvre au toucher) et « Semer » à droite */
	.seed-row {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding-right: 0.6rem;
	}
	.sow {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.details {
		padding: 0 0.9rem 0.9rem;
	}
	.details :global(form) {
		margin-top: 0;
	}
	.seed {
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--border);
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.1rem 0.8rem;
		margin: 0.1rem 0 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.expired {
		color: var(--danger);
		font-weight: 600;
	}
	.notes {
		margin: 0.2rem 0 0;
		font-size: 0.9rem;
		color: var(--ink);
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-top: 0.4rem;
		align-items: center;
	}
</style>
