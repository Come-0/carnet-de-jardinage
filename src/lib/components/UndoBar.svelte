<!--
	Le bandeau « Note supprimée · Annuler », commun à toute l'appli
	(voir undo.svelte.ts pour le fonctionnement).
	Il vit dans la mise en page générale : il reste affiché même si la page change.
-->
<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { undoState, cancelUndo, flushUndo, dismissUndoError } from '#lib/undo.svelte.ts';

	// Quitter la page envoie la suppression en attente : l'annulation ne vaut
	// que sur la page où l'on a supprimé (ailleurs, l'élément n'est plus visible).
	beforeNavigate(() => flushUndo());

	// Fermer l'appli, changer d'onglet ou verrouiller le téléphone fait passer la
	// page en « cachée » (visibilitychange) : on envoie aussi la suppression,
	// tant que le navigateur nous laisse encore un instant pour le faire.
	$effect(() => {
		function onHide() {
			if (document.visibilityState === 'hidden') flushUndo();
		}
		document.addEventListener('visibilitychange', onHide);
		// La fonction renvoyée par $effect est appelée quand le composant disparaît :
		// on retire l'écouteur pour ne pas le laisser traîner
		return () => document.removeEventListener('visibilitychange', onHide);
	});
</script>

<!-- role="status" : un lecteur d'écran annonce le texte quand il change -->
<div class="undo-bar" role="status">
	{#if undoState.label}
		<p>
			<span>{undoState.label}</span>
			<button type="button" onclick={cancelUndo}>Annuler</button>
		</p>
	{:else if undoState.error}
		<p>
			<span>Suppression impossible : {undoState.error}</span>
			<button type="button" onclick={dismissUndoError}>OK</button>
		</p>
	{/if}
</div>

<style>
	/* Posé au-dessus de la barre du bas (voir --nav-height dans app.css) */
	.undo-bar {
		position: fixed;
		left: 0;
		right: 0;
		bottom: calc(var(--nav-height) + 0.75rem);
		z-index: 30;
		display: flex;
		justify-content: center;
		padding: 0 1rem;
		pointer-events: none; /* le vide autour ne bloque pas les touchers */
		view-transition-name: undo-bar; /* reste en place quand la page change */
	}
	p {
		pointer-events: auto;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		width: 100%;
		max-width: 38rem;
		margin: 0;
		padding: 0.4rem 0.5rem 0.4rem 1rem;
		color: var(--toast-ink);
		background: var(--toast-bg);
		border-radius: var(--radius);
		box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
	}
	button {
		color: var(--toast-action);
		background: none;
		border: 1px solid var(--toast-action);
	}
	@media (min-width: 900px) {
		.undo-bar {
			left: var(--rail-width);
			bottom: 1rem;
		}
	}
</style>
