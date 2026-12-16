<script lang="ts">
	// L'apparence de toute l'appli (couleurs, polices, formulaires…)
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';
	import { session, watchSession } from '#lib/session.svelte.ts';
	import { myGardens, refreshGardens } from '#lib/gardens.svelte.ts';
	import { signOut } from '#lib/data/auth.ts';
	import Login from '#lib/components/Login.svelte';

	let { children }: LayoutProps = $props();

	watchSession();

	// Recharge la liste des jardins (les onglets de l'en-tête) à chaque connexion.
	// $effect relance son contenu chaque fois qu'une valeur lue dedans change :
	// ici session.user, qui passe de null à la personne connectée.
	$effect(() => {
		if (session.user) refreshGardens();
	});

	// Quel onglet de l'en-tête correspond à la page affichée ?
	// page.url.pathname : l'adresse de la page, sans le nom du site
	const path = $derived(page.url.pathname);
	const home = resolve('/');
	const homeActive = $derived(path === home || `${path}/` === home);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<!-- .page : la colonne centrée définie dans app.css -->
<div class="page">
	{#if !session.ready}
		<p>Chargement…</p>
	{:else if session.user}
		<header>
			<div class="account">
				<span>{session.user.email}</span>
				<button onclick={signOut}>Se déconnecter</button>
			</div>
			<!-- Les onglets présents sur toutes les pages : l'accueil, chaque jardin, les graines, le catalogue -->
			<nav class="pills" aria-label="Navigation principale">
				<a class="pill" class:active={homeActive} href={home}>Accueil</a>
				{#each myGardens.list as garden (garden.id)}
					{@const href = resolve('/jardins/[id]', { id: garden.id })}
					<a class="pill" class:active={path.startsWith(href)} {href}>{garden.name}</a>
				{/each}
				<a class="pill" class:active={path.startsWith(resolve('/graines'))} href={resolve('/graines')}>Graines</a>
				<a class="pill" class:active={path.startsWith(resolve('/catalogue'))} href={resolve('/catalogue')}>
					Catalogue
				</a>
			</nav>
		</header>
		{@render children()}
	{:else}
		<Login />
	{/if}
</div>
