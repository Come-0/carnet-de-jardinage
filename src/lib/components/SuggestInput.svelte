<!--
	Une case de texte avec des propositions en petites bulles en dessous.
	Toucher une bulle remplit la case ; on peut aussi écrire une valeur nouvelle.
	(Remplace <datalist>, que certains navigateurs de téléphone n'affichent pas.)
-->
<script lang="ts">
	type Props = {
		value: string; // bind:value côté page
		suggestions: string[];
		placeholder?: string;
		label?: string; // pour les lecteurs d'écran, si la case n'est pas dans un <label>
	};
	let { value = $bindable(), suggestions, placeholder = '', label }: Props = $props();

	// Les propositions qui contiennent ce qu'on a tapé (toutes si la case est vide),
	// sauf la valeur exacte déjà écrite ; 8 au plus
	const matches = $derived.by(() => {
		const typed = value.trim().toLowerCase();
		return suggestions
			.filter((s) => s.toLowerCase().includes(typed) && s.toLowerCase() !== typed)
			.slice(0, 8);
	});
</script>

<input type="text" bind:value {placeholder} aria-label={label} />
{#if matches.length > 0}
	<span class="suggestions">
		{#each matches as suggestion (suggestion)}
			<button type="button" class="chip" onclick={() => (value = suggestion)}>{suggestion}</button>
		{/each}
	</span>
{/if}

<style>
	.suggestions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin-top: 0.3rem;
	}
	.chip {
		min-height: 32px;
		padding: 0.1rem 0.65rem;
		border-radius: 999px;
		border: 1px dashed var(--accent);
		background: var(--card);
		color: var(--accent);
		font-weight: 500;
		font-size: 0.85rem;
	}
</style>
