<!--
	Mes graines : le stock, ce qu'il faut semer ce mois-ci, et le bouton « Semer »
	qui ouvre une nouvelle plantation déjà remplie.
-->
<script lang="ts">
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
	import ConfirmButton from '#lib/components/ConfirmButton.svelte';

	let seeds = $state<Seed[]>([]);
	let varieties = $state<Variety[]>([]);
	let message = $state('');
	let editingId = $state<string | null>(null);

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
			await load();
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleDelete(seed: Seed) {
		try {
			await deleteSeed(seed.id);
			await load();
			message = 'Graines supprimées.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// L'adresse du formulaire de plantation, prérempli avec ces graines
	function sowLink(gardenId: string, seed: Seed): string {
		return resolve(`/jardins/[id]/plantations/nouvelle?graines=${seed.id}`, { id: gardenId });
	}

	load();
</script>

<h1>Mes graines</h1>
<p>
	Ton stock de graines, avec quand et comment les semer. « Semer » ouvre une nouvelle plantation déjà
	remplie.
</p>

<!-- Un morceau réutilisé deux fois : la description d'un sachet -->
{#snippet seedDetails(seed: Seed)}
	<p class="facts">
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
	</p>
	{#if seed.notes}<p class="notes">{seed.notes}</p>{/if}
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
{#each inStock as seed (seed.id)}
	<section class="seed">
		{#if editingId === seed.id}
			<SeedForm
				{seed}
				{varieties}
				submitLabel="Enregistrer"
				onsave={(fields) => handleUpdate(seed.id, fields)}
				oncancel={() => (editingId = null)}
			/>
		{:else}
			<h3>{seedLabel(seed)}</h3>
			{@render seedDetails(seed)}
			<div class="buttons">
				{@render sowButtons(seed)}
				<button type="button" class="secondary small" onclick={() => (editingId = seed.id)}>Modifier</button>
				<button type="button" class="secondary small" onclick={() => toggleUsedUp(seed)}>Sachet épuisé</button>
				<ConfirmButton question="Supprimer ces graines ?" onconfirm={() => handleDelete(seed)} />
			</div>
		{/if}
	</section>
{:else}
	<p>Aucune graine en stock pour l'instant.</p>
{/each}

<h2>Ajouter des graines</h2>
{#if varieties.length === 0}
	<p>
		Les graines se rattachent à une plante de <a href={resolve('/catalogue')}>ton catalogue</a> :
		ajoute d'abord l'espèce, puis reviens ici.
	</p>
{:else}
	<SeedForm {varieties} submitLabel="Ajouter au stock" onsave={handleCreate} />
{/if}

{#if usedUp.length > 0}
	<details class="used-up">
		<summary>Sachets épuisés ({usedUp.length})</summary>
		{#each usedUp as seed (seed.id)}
			<section class="seed">
				<h3>{seedLabel(seed)}</h3>
				{@render seedDetails(seed)}
				<span class="buttons">
					<button type="button" class="secondary small" onclick={() => toggleUsedUp(seed)}>
						Remettre en stock
					</button>
					<ConfirmButton question="Supprimer ces graines ?" onconfirm={() => handleDelete(seed)} />
				</span>
			</section>
		{/each}
	</details>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	.now {
		padding: 0.5rem 1rem;
		margin: 1rem 0;
		background: #e1ead9;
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
	.seed {
		padding: 0.3rem 0 0.6rem;
		border-bottom: 1px solid var(--border);
	}
	.seed h3 {
		margin: 0.5rem 0 0.2rem;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 0.8rem;
		margin: 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.expired {
		color: #a32a14;
		font-weight: 600;
	}
	.notes {
		margin: 0.2rem 0 0;
		font-size: 0.9rem;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-top: 0.4rem;
		align-items: center;
	}
	.used-up {
		margin: 1.5rem 0;
	}
	.used-up summary {
		cursor: pointer;
		font-weight: 600;
		min-height: 44px;
		display: flex;
		align-items: center;
	}
</style>
