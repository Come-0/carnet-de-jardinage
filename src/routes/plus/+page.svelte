<!--
	« Plus » : tout ce qui sert rarement, rangé à l'écart des gestes de tous
	les jours (c'est l'« affichage progressif ») :
	réglages et dessin du jardin, catalogue, mes jardins, sauvegarde, compte.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ComponentProps } from 'svelte';
	import { session } from '#lib/session.svelte.ts';
	import { myGardens, currentGardenId } from '#lib/gardens.svelte.ts';
	import { signOut } from '#lib/data/auth.ts';
	import { exportAllData, downloadJson } from '#lib/data/export.ts';
	import { today } from '#lib/format.ts';
	import Icon from '#lib/components/Icon.svelte';
	import NewGardenForm from '#lib/components/NewGardenForm.svelte';
	import { theme, setTheme, type ThemeChoice } from '#lib/theme.svelte.ts';

	const themeChoices: { value: ThemeChoice; label: string }[] = [
		{ value: 'auto', label: 'Automatique' },
		{ value: 'light', label: 'Clair' },
		{ value: 'dark', label: 'Sombre' }
	];

	const gardenId = $derived(currentGardenId());
	const garden = $derived(myGardens.list.find((g) => g.id === gardenId));

	let creating = $state(false); // le formulaire « nouveau jardin » est-il ouvert ?
	let message = $state('');

	// Sauvegarde : télécharge toutes mes données dans un fichier JSON
	let exportBusy = $state(false);
	async function handleExport() {
		exportBusy = true;
		message = '';
		try {
			const data = await exportAllData();
			downloadJson(data, `carnet-de-jardinage-${today()}.json`);
			message = 'Sauvegarde téléchargée.';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			exportBusy = false;
		}
	}

	async function handleSignOut() {
		try {
			await signOut();
		} catch (error) {
			message = (error as Error).message;
		}
	}
</script>

<h1>Plus</h1>

<!--
	Une ligne de la liste : icône, texte, chevron. Un snippet, car il revient souvent.
	ComponentProps<typeof Icon>['name'] : « le type du champ name des propriétés
	d'Icon », c'est-à-dire un des noms d'icônes existants.
-->
{#snippet row(href: string, icon: ComponentProps<typeof Icon>['name'], label: string, detail = '')}
	<li>
		<a class="row-link" {href}>
			<Icon name={icon} />
			<span class="grow">{label}{#if detail}<small>{detail}</small>{/if}</span>
			<span class="chevron"><Icon name="chevron" /></span>
		</a>
	</li>
{/snippet}

{#if gardenId && garden}
	<h2>{garden.name}</h2>
	<ul class="rows">
		{@render row(
			resolve('/jardins/[id]/reglages', { id: gardenId }),
			'settings',
			'Réglages du jardin',
			'zones, emplacements, pots, membres'
		)}
		{@render row(
			resolve('/jardins/[id]?modifier=1', { id: gardenId }),
			'map',
			'Dessiner le plan',
			'contour, zones, bacs et pots'
		)}
		{@render row(
			resolve('/jardins/[id]/a-cloturer', { id: gardenId }),
			'check',
			'À clôturer',
			'plantations prévues, bilans'
		)}
	</ul>
{/if}

<h2>Plantes</h2>
<ul class="rows">
	{@render row(resolve('/graines'), 'seed', 'Mes graines', 'stock, à semer ce mois-ci')}
</ul>

<h2>Mes jardins</h2>
<ul class="rows">
	{#each myGardens.list as g (g.id)}
		{@render row(resolve('/jardins/[id]', { id: g.id }), 'garden', g.name, g.town ?? '')}
	{/each}
</ul>
{#if creating}
	<NewGardenForm oncancel={() => (creating = false)} />
{:else}
	<button type="button" class="secondary add-button" onclick={() => (creating = true)}>
		<Icon name="plus" size={18} /> Nouveau jardin
	</button>
{/if}

<h2>Sauvegarde</h2>
<p>
	Télécharge toutes tes données (jardins, plantations, journal, récoltes…) dans un fichier, à garder
	en lieu sûr. Pense à le faire de temps en temps.
</p>
<button type="button" class="add-button" onclick={handleExport} disabled={exportBusy}>
	<Icon name="download" size={18} /> Télécharger mes données
</button>

<h2>Apparence</h2>
<!--
	Trois boutons radio présentés en bulles : un seul choix à la fois.
	« Automatique » suit le réglage du téléphone ou de l'ordinateur.
-->
<div class="pills" role="radiogroup" aria-label="Thème">
	{#each themeChoices as choice (choice.value)}
		<label class="pill" class:active={theme.choice === choice.value}>
			<input
				type="radio"
				name="theme"
				class="sr-only"
				value={choice.value}
				checked={theme.choice === choice.value}
				onchange={() => setTheme(choice.value)}
			/>
			{choice.label}
		</label>
	{/each}
</div>

<h2>Compte</h2>
<p class="account"><Icon name="user" /> {session.user?.email}</p>
<button type="button" class="secondary" onclick={handleSignOut}>Se déconnecter</button>

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	.account {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--muted);
	}
</style>
