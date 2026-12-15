<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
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

{#if !session.ready}
	<p>Chargement…</p>
{:else if session.user}
	<header>
		<span>{session.user.email}</span>
		<button onclick={signOut}>Se déconnecter</button>
	</header>
	{@render children()}
{:else}
	<Login />
{/if}