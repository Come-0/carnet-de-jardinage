<!--
	La barre de navigation, en bas de l'écran sur téléphone (là où le pouce
	arrive sans effort), en colonne à gauche sur ordinateur.
	Quatre destinations et, au milieu, le bouton « + » des gestes de terrain.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { currentGardenId } from '#lib/gardens.svelte.ts';
	import Icon from './Icon.svelte';
	import QuickActions from './QuickActions.svelte';
	import { sectionOf } from '#lib/sections.ts';

	// Le jardin visé par Jardin et Journal : celui de la page affichée
	// (page.params.id existe sur les pages /jardins/[id]/…), sinon le jardin en cours
	const gardenId = $derived(page.params.id ?? currentGardenId());
	const plantingId = $derived(page.params.plantingId ?? null);

	let menuOpen = $state(false);

	const path = $derived(page.url.pathname);
	const gardenHref = $derived(gardenId ? resolve('/jardins/[id]', { id: gardenId }) : resolve('/'));
	const journalHref = $derived(
		gardenId ? resolve('/jardins/[id]/journal', { id: gardenId }) : resolve('/')
	);

	// Quel bouton est « allumé » ? Voir sections.ts
	const section = $derived(sectionOf(path));
</script>

<nav class="bottom-nav" aria-label="Navigation principale">
	<!-- aria-current="page" : signale aux lecteurs d'écran la section affichée -->
	<a href={gardenHref} class:active={section === 'jardin'} aria-current={section === 'jardin' ? 'page' : undefined}>
		<Icon name="plant" /> <span>Jardin</span>
	</a>
	<a href={journalHref} class:active={section === 'journal'} aria-current={section === 'journal' ? 'page' : undefined}>
		<Icon name="journal" /> <span>Journal</span>
	</a>
	<!-- aria-expanded : dit aux lecteurs d'écran si le menu est ouvert -->
	<button
		type="button"
		class="add"
		aria-label="Ajouter"
		aria-expanded={menuOpen}
		onclick={() => (menuOpen = !menuOpen)}
	>
		<Icon name={menuOpen ? 'close' : 'plus'} size={28} />
	</button>
	<a href={resolve('/catalogue')} class:active={section === 'catalogue'} aria-current={section === 'catalogue' ? 'page' : undefined}>
		<Icon name="book" /> <span>Catalogue</span>
	</a>
	<a href={resolve('/plus')} class:active={section === 'plus'} aria-current={section === 'plus' ? 'page' : undefined}>
		<Icon name="more" /> <span>Plus</span>
	</a>
</nav>

<QuickActions bind:open={menuOpen} {gardenId} {plantingId} />

<style>
	.bottom-nav {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 42; /* au-dessus du voile du menu : on peut refermer avec le « + » */
		display: flex;
		justify-content: space-around;
		align-items: center;
		/* env(safe-area-inset-bottom) : la marge sous la barre des gestes de l'iPhone */
		height: var(--nav-height);
		padding-bottom: env(safe-area-inset-bottom);
		/* Couleur kraft, comme la couverture du carnet */
		background: var(--kraft);
		/* view-transition-name : pendant un changement de page, la barre reste
		   immobile au lieu de glisser avec la page */
		view-transition-name: bottom-nav;
	}
	.bottom-nav a {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.1rem;
		min-width: 64px;
		min-height: 52px;
		color: var(--nav-ink);
		font-size: 0.75rem;
		font-weight: 600;
		text-decoration: none;
		border-radius: 10px;
	}
	/* La section affichée : un onglet clair qui ressort de la couverture */
	.bottom-nav a.active {
		color: var(--accent);
		background: var(--card);
	}
	/* Le « + » : un rond plein, qui dépasse un peu au-dessus de la barre */
	.add {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 56px;
		height: 56px;
		min-height: 0;
		padding: 0;
		margin-top: -18px;
		border-radius: 50%;
		box-shadow: 0 2px 6px rgb(0 0 0 / 0.25);
	}

	/* Ordinateur : une colonne fixe à gauche */
	@media (min-width: 900px) {
		.bottom-nav {
			top: 0;
			right: auto;
			width: var(--rail-width);
			height: auto;
			flex-direction: column;
			justify-content: flex-start;
			gap: 0.75rem;
			padding: 1.25rem 0;
			border-right: 1px solid var(--nav-edge);
		}
		.add {
			order: -1; /* le « + » passe en tête de colonne */
			margin: 0 0 0.75rem;
		}
	}
</style>
