<!--
	Un bouton qui demande confirmation avant d'agir, pour les suppressions
	lourdes et rares (une plantation, une zone, une espèce…). Les petites
	suppressions (une note, une récolte, un sachet) utilisent plutôt le
	bandeau « Annuler » (undo.svelte.ts).
	Un premier toucher affiche la question, avec un bouton qui dit exactement
	ce qu'il fait (« Supprimer la zone ») plutôt qu'un « Oui » vague.
-->
<script lang="ts">
	type Props = {
		label?: string; // le texte du bouton : « Supprimer » par défaut
		question?: string; // la question de confirmation
		confirmLabel?: string; // le bouton qui confirme (par défaut : le même texte que label)
		onconfirm: () => Promise<void> | void; // ce qu'il faut faire une fois confirmé
	};
	let { label = 'Supprimer', question = 'Supprimer pour de bon ?', confirmLabel, onconfirm }: Props = $props();

	const confirmText = $derived(confirmLabel ?? label);

	let asking = $state(false); // la question est-elle affichée ?
	let busy = $state(false);

	async function confirm() {
		busy = true;
		try {
			await onconfirm();
		} finally {
			busy = false;
			asking = false;
		}
	}
</script>

{#if asking}
	<!-- role="group" : les éléments vont ensemble (la question et ses deux réponses) -->
	<span class="confirm" role="group" aria-label={question}>
		<span class="question">{question}</span>
		<span class="choices">
			<button type="button" class="small danger-button" onclick={confirm} disabled={busy}>{confirmText}</button>
			<button type="button" class="small secondary" onclick={() => (asking = false)}>Annuler</button>
		</span>
	</span>
{:else}
	<button type="button" class="small danger-outline" onclick={() => (asking = true)}>{label}</button>
{/if}

<style>
	.confirm {
		display: inline-flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.question {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--danger);
	}
</style>
