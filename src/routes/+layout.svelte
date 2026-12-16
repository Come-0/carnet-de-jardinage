<script lang="ts">
	// L'apparence de toute l'appli (couleurs, polices, formulaires…)
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { resolve } from '$app/paths';
	import type { LayoutProps } from './$types';
	import { session, watchSession } from '#lib/session.svelte.ts';
	import { signOut } from '#lib/data/auth.ts';
	import Login from '#lib/components/Login.svelte';

	let { children }: LayoutProps = $props();

	watchSession();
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
			<!-- Les liens présents sur toutes les pages -->
			<nav>
				<a href={resolve('/')}>Mes jardins</a>
				·
				<a href={resolve('/catalogue')}>Mon catalogue</a>
			</nav>
			<span>{session.user.email}</span>
			<button onclick={signOut}>Se déconnecter</button>
		</header>
		{@render children()}
	{:else}
		<Login />
	{/if}
</div>
