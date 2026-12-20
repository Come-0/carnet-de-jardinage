<script lang="ts">
	// La police des titres, installée avec l'appli (paquet npm Fontsource) : elle
	// est servie par notre site, pas par Google (aucune adresse IP transmise).
	// Le fichier CSS du paquet ne fait télécharger que les caractères utiles.
	import '@fontsource-variable/caveat';
	// L'apparence de toute l'appli (couleurs, polices, formulaires…)
	import '../app.css';
	import { onNavigate } from '$app/navigation';
	import { SECTIONS, sectionOf } from '#lib/sections.ts';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import { session, watchSession } from '#lib/session.svelte.ts';
	import { watchInstall } from '#lib/install.svelte.ts';
	import { refreshGardens } from '#lib/gardens.svelte.ts';
	import Login from '#lib/components/Login.svelte';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import UndoBar from '#lib/components/UndoBar.svelte';

	let { children }: LayoutProps = $props();

	watchSession();
	watchInstall(); // retient l'invitation « Installer l'appli » de Chrome (voir Plus)

	// Recharge la liste des jardins à chaque connexion.
	// $effect relance son contenu chaque fois qu'une valeur lue dedans change :
	// ici session.user, qui passe de null à la personne connectée.
	$effect(() => {
		if (session.user) refreshGardens();
	});

	// --- L'animation de changement de page ---
	// onNavigate est appelé juste avant que SvelteKit affiche la nouvelle page.
	// document.startViewTransition (une fonction du navigateur) photographie
	// l'ancienne page, attend que la nouvelle soit là, puis anime de l'une à
	// l'autre (les animations sont décrites à la fin de app.css).
	onNavigate((navigation) => {
		// Navigateur trop ancien, ou téléphone réglé pour réduire les animations : rien
		if (!document.startViewTransition) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const from = navigation.from?.url;
		const to = navigation.to?.url;
		if (!from || !to || from.pathname === to.pathname) return; // même page (…?action=…)

		// Changer de section : la page glisse vers la gauche si on avance dans la
		// barre (Jardin → Journal), vers la droite si on recule ; sinon, un fondu
		const before = SECTIONS.indexOf(sectionOf(from.pathname));
		const after = SECTIONS.indexOf(sectionOf(to.pathname));
		document.documentElement.dataset.transition =
			after > before ? 'forward' : after < before ? 'back' : 'fade';

		// On rend une promesse : SvelteKit attend qu'elle soit tenue (resolve) pour
		// afficher la nouvelle page, c'est-à-dire une fois l'ancienne photographiée
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<!--
	.page : la colonne centrée définie dans app.css.
	Plus d'en-tête en haut : la navigation est dans la barre du bas (BottomNav),
	et le compte (e-mail, déconnexion) dans la page « Plus ».
-->
<div class="page">
	{#if !session.ready}
		<p>Chargement…</p>
	{:else if session.user}
		{@render children()}
	{:else}
		<Login />
	{/if}
</div>

{#if session.user}
	<BottomNav />
	<UndoBar />
{/if}
