<script lang="ts">
	// L'apparence de toute l'appli (couleurs, polices, formulaires…)
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import { session, watchSession } from '#lib/session.svelte.ts';
	import { refreshGardens } from '#lib/gardens.svelte.ts';
	import Login from '#lib/components/Login.svelte';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import UndoBar from '#lib/components/UndoBar.svelte';

	let { children }: LayoutProps = $props();

	watchSession();

	// Recharge la liste des jardins à chaque connexion.
	// $effect relance son contenu chaque fois qu'une valeur lue dedans change :
	// ici session.user, qui passe de null à la personne connectée.
	$effect(() => {
		if (session.user) refreshGardens();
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
