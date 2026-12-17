<!--
	Choisir des tags (usages d'une espèce) : chaque tag connu est une petite
	bulle qu'on touche pour l'ajouter ou l'enlever ; la case du bas en crée un nouveau.
	`tags` est « bindable » : la page écrit bind:tags={…} et récupère la liste choisie.
-->
<script lang="ts">
	import { uniqueSorted } from '#lib/data/locations.ts';

	type Props = {
		tags: string[]; // les tags choisis
		suggestions: string[]; // les tags proposés
	};
	let { tags = $bindable(), suggestions }: Props = $props();

	let newTag = $state('');

	// Les bulles à afficher : les tags proposés et ceux déjà choisis, sans doublons
	const all = $derived(uniqueSorted([...suggestions, ...tags]));

	// Le tag est-il choisi ? (sans tenir compte des majuscules)
	function isChosen(tag: string): boolean {
		return tags.some((t) => t.toLowerCase() === tag.toLowerCase());
	}

	function toggle(tag: string) {
		tags = isChosen(tag) ? tags.filter((t) => t.toLowerCase() !== tag.toLowerCase()) : [...tags, tag];
	}

	function addNew() {
		const clean = newTag.trim();
		if (clean && !isChosen(clean)) tags = [...tags, clean];
		newTag = '';
	}

	// Entrée dans la case : ajoute le tag au lieu d'envoyer tout le formulaire
	function handleKey(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			addNew();
		}
	}
</script>

<div class="tags">
	{#each all as tag (tag)}
		<!-- aria-pressed : un lecteur d'écran annonce le bouton comme « enfoncé » ou non -->
		<button type="button" class="chip" class:on={isChosen(tag)} aria-pressed={isChosen(tag)} onclick={() => toggle(tag)}>
			{tag}
		</button>
	{/each}
</div>
<div class="new">
	<input type="text" bind:value={newTag} onkeydown={handleKey} placeholder="nouvel usage" aria-label="Nouvel usage" />
	<button type="button" class="secondary small" onclick={addNew} disabled={!newTag.trim()}>Ajouter</button>
</div>

<style>
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-bottom: 0.4rem;
	}
	.chip {
		min-height: 34px;
		padding: 0.15rem 0.7rem;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--card);
		color: var(--ink);
		font-weight: 500;
		font-size: 0.9rem;
	}
	.chip.on {
		background: var(--accent-fill);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.new {
		display: flex;
		gap: 0.4rem;
		align-items: center;
	}
	.new input {
		flex: 1;
	}
</style>
