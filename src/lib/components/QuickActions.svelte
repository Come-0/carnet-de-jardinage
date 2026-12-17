<!--
	Le menu du bouton « + » de la barre du bas : les gestes qu'on fait au jardin,
	téléphone en main. Il monte du bas de l'écran (on appelle ça une « feuille »).
	- Sur la fiche d'une plantation, Noter / Photo / Récolte s'appliquent à elle.
	- Ailleurs, on passe d'abord par la page « choisir la plante ».
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from './Icon.svelte';

	type Props = {
		open: boolean; // bind:open : la barre du bas ouvre, le menu se ferme lui-même
		gardenId: string | null; // le jardin en cours (null : aucun jardin)
		plantingId: string | null; // la plantation affichée, s'il y en a une
	};
	let { open = $bindable(), gardenId, plantingId }: Props = $props();

	// L'adresse d'une action sur une plante : directement sa fiche si on y est,
	// sinon la page de choix. ?action=… dit à la fiche quel formulaire ouvrir.
	function plantAction(action: 'noter' | 'photo' | 'recolte'): string {
		if (!gardenId) return resolve('/plus');
		if (plantingId) {
			return resolve(`/jardins/[id]/plantations/[plantingId]?action=${action}`, { id: gardenId, plantingId });
		}
		return resolve(`/jardins/[id]/choisir?action=${action}`, { id: gardenId });
	}

	const plantLink = $derived(
		gardenId ? resolve('/jardins/[id]/plantations/nouvelle', { id: gardenId }) : resolve('/plus')
	);

	function close() {
		open = false;
	}

	// La touche Échap ferme le menu (au clavier, sur ordinateur)
	function onKeydown(event: KeyboardEvent) {
		if (open && event.key === 'Escape') close();
	}

	// À l'ouverture, on place le « focus » (l'élément actif au clavier) sur le
	// premier choix : au clavier ou avec un lecteur d'écran, on est déjà dans le menu.
	let firstLink = $state<HTMLAnchorElement>();
	$effect(() => {
		if (open) firstLink?.focus();
	});
</script>

<svelte:window onkeydown={onKeydown} />

{#if open}
	<!-- Le voile gris derrière le menu : le toucher ferme le menu -->
	<button type="button" class="backdrop" aria-label="Fermer le menu" onclick={close}></button>

	<div class="sheet" role="dialog" aria-label="Ajouter">
		{#if !gardenId}
			<p class="hint">Crée d'abord un jardin, dans « Plus ».</p>
		{/if}
		<!-- onclick={close} : le lien change de page ET ferme le menu -->
		<a bind:this={firstLink} href={plantAction('noter')} onclick={close}>
			<Icon name="pencil" /> Noter une observation
		</a>
		<a href={plantAction('photo')} onclick={close}><Icon name="camera" /> Prendre une photo</a>
		<a href={plantAction('recolte')} onclick={close}><Icon name="basket" /> Noter une récolte</a>
		<a href={plantLink} onclick={close}><Icon name="trowel" /> Planter</a>
		<a href={resolve('/graines')} onclick={close}><Icon name="seed" /> Semer mes graines</a>
		<a href={resolve('/catalogue?nouvelle=espece')} onclick={close}>
			<Icon name="book" /> Ajouter une plante au catalogue
		</a>
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0; /* top, right, bottom et left à 0 : tout l'écran */
		z-index: 40;
		min-height: 0;
		padding: 0;
		background: rgb(0 0 0 / 0.35);
		border-radius: 0;
		cursor: default;
	}
	.sheet {
		position: fixed;
		left: 0;
		right: 0;
		bottom: var(--nav-height);
		z-index: 41;
		display: grid;
		gap: 0.3rem;
		max-width: 40rem;
		margin: 0 auto;
		padding: 0.75rem 1rem 1rem;
		background: var(--card);
		border-radius: 14px 14px 0 0;
		box-shadow: 0 -4px 16px rgb(0 0 0 / 0.15);
	}
	.sheet a {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		min-height: 52px; /* geste de terrain : de grandes cibles */
		padding: 0 0.8rem;
		color: var(--ink);
		font-weight: 600;
		text-decoration: none;
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	.sheet a:hover,
	.sheet a:focus-visible {
		border-color: var(--accent);
		color: var(--accent);
	}
	.hint {
		margin: 0 0 0.3rem;
		color: var(--muted);
	}
	/* Sur ordinateur, la barre est une colonne à gauche : le menu s'ouvre à côté */
	@media (min-width: 900px) {
		.sheet {
			left: var(--rail-width);
			right: auto;
			bottom: auto;
			top: 50%;
			transform: translateY(-50%); /* centré verticalement */
			width: 22rem;
			margin: 0 0 0 0.75rem;
			border-radius: 14px;
		}
	}
</style>
