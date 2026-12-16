<!--
	Mise en page commune à toutes les pages d'un jardin : les onglets
	Aujourd'hui, Plan, À clôturer, Réglages, et le raccourci « + Planter ».
	Un +layout.svelte entoure les pages de son dossier et de ses sous-dossiers :
	{@render children()} affiche la page demandée à l'endroit voulu.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { children, params }: LayoutProps = $props();
	const gardenId = $derived(params.id);

	// Les onglets. exact : actif seulement sur cette adresse précise (sinon, aussi
	// sur les adresses qui commencent par elle)
	const tabs = $derived([
		{ label: "Aujourd'hui", href: resolve('/jardins/[id]', { id: gardenId }), exact: true },
		{ label: 'Plan', href: resolve('/jardins/[id]/plan', { id: gardenId }), exact: false },
		{ label: 'À clôturer', href: resolve('/jardins/[id]/a-cloturer', { id: gardenId }), exact: false },
		{ label: 'Réglages', href: resolve('/jardins/[id]/reglages', { id: gardenId }), exact: false }
	]);
	const newPlanting = $derived(resolve('/jardins/[id]/plantations/nouvelle', { id: gardenId }));

	// page.url.pathname : l'adresse de la page affichée, sans le nom du site
	function isActive(href: string, exact: boolean): boolean {
		const path = page.url.pathname;
		return exact ? path === href : path.startsWith(href);
	}
</script>

<nav class="tabs" aria-label="Sections du jardin">
	{#each tabs as tab (tab.href)}
		<!-- aria-current="page" signale aux lecteurs d'écran l'onglet de la page affichée -->
		<a
			class="tab"
			class:active={isActive(tab.href, tab.exact)}
			aria-current={isActive(tab.href, tab.exact) ? 'page' : undefined}
			href={tab.href}>{tab.label}</a
		>
	{/each}
	<a class="tab planter" class:active={isActive(newPlanting, true)} href={newPlanting}>+ Planter</a>
</nav>

{@render children()}
