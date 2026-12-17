<!--
	Un bouton qui demande confirmation avant d'agir : un premier toucher le
	transforme en « Confirmer ? Oui / Non ». Sert à toutes les suppressions,
	pour qu'un doigt qui glisse n'efface rien par erreur.
-->
<script lang="ts">
	type Props = {
		label?: string; // le texte du bouton : « Supprimer » par défaut
		question?: string; // la question de confirmation
		onconfirm: () => Promise<void> | void; // ce qu'il faut faire une fois confirmé
	};
	let { label = 'Supprimer', question = 'Supprimer pour de bon ?', onconfirm }: Props = $props();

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
	<!-- role="group" : les trois éléments vont ensemble (question, oui, non) -->
	<span class="confirm" role="group" aria-label={question}>
		<span class="question">{question}</span>
		<button type="button" class="small danger-button" onclick={confirm} disabled={busy}>Oui</button>
		<button type="button" class="small secondary" onclick={() => (asking = false)}>Non</button>
	</span>
{:else}
	<button type="button" class="small secondary delete" onclick={() => (asking = true)}>{label}</button>
{/if}

<style>
	.confirm {
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	.question {
		font-size: 0.9rem;
		font-weight: 600;
		color: #a32a14;
	}
	.delete {
		color: #a32a14;
		border-color: #a32a14;
	}
	.danger-button {
		background: #a32a14;
	}
</style>
