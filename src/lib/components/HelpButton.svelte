<!--
	Le bouton « ? » d'une page : il ouvre un panneau « Sur cette page » qui dit,
	bouton par bouton, à quoi sert chaque chose (le contenu est dans help.ts).
	Utilisation : <HelpButton topic="plan" />
-->
<script lang="ts">
	import { help } from '#lib/help.ts';
	import Icon from './Icon.svelte';

	let { topic }: { topic: string } = $props();
	const content = $derived(help[topic]);

	// <dialog> : une fenêtre par-dessus la page, que le navigateur sait fermer
	// tout seul (touche Échap, bouton Retour sur Android avec showModal)
	let dialog = $state<HTMLDialogElement>();
</script>

{#if content}
	<button type="button" class="help" aria-label="Aide : {content.title}" onclick={() => dialog?.showModal()}>
		<Icon name="help" size={22} />
	</button>

	<!-- Un toucher à côté du panneau (sur le fond) le ferme aussi -->
	<dialog bind:this={dialog} onclick={(event) => event.target === dialog && dialog?.close()} aria-label="Sur cette page">
		<div class="sheet">
			<header>
				<p class="kicker">Sur cette page</p>
				<h2>{content.title}</h2>
				<button type="button" class="close" aria-label="Fermer" onclick={() => dialog?.close()}>
					<Icon name="close" size={22} />
				</button>
			</header>
			{#if content.intro}<p class="intro">{content.intro}</p>{/if}
			<ul>
				{#each content.items as item (item.title)}
					<li>
						<span class="badge" aria-hidden="true">
							{#if item.icon}<Icon name={item.icon} size={20} />{:else}{item.mark}{/if}
						</span>
						<span>
							<strong>{item.title}</strong>
							<span class="text">{item.text}</span>
						</span>
					</li>
				{/each}
			</ul>
		</div>
	</dialog>
{/if}

<style>
	.help {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		padding: 0;
		color: var(--muted);
		background: none;
		border: none;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.help:hover {
		color: var(--accent);
	}
	/* Le panneau monte du bas de l'écran, comme une feuille glissée sous la main */
	dialog {
		width: min(100%, 34rem);
		max-height: 85vh;
		margin: auto auto 0;
		padding: 0;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--sheet-border);
		border-radius: 14px 14px 0 0;
		box-shadow: var(--shadow);
	}
	@media (min-width: 700px) {
		dialog {
			margin: auto;
			border-radius: 14px;
		}
	}
	dialog::backdrop {
		background: var(--overlay);
	}
	dialog[open] {
		animation: rise 0.2s ease-out;
	}
	@keyframes rise {
		from {
			transform: translateY(30px);
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		dialog[open] {
			animation: none;
		}
	}
	.sheet {
		padding: 0.9rem 1.1rem calc(1rem + env(safe-area-inset-bottom));
	}
	header {
		position: relative;
		padding-right: 2.5rem;
	}
	.kicker {
		margin: 0;
		color: var(--muted);
		font-size: 0.85rem;
	}
	h2 {
		margin: 0;
	}
	.close {
		position: absolute;
		top: -0.3rem;
		right: -0.6rem;
		width: 44px;
		height: 44px;
		padding: 0;
		color: var(--muted);
		background: none;
		border: none;
	}
	.intro {
		margin: 0.5rem 0;
	}
	ul {
		margin: 0.4rem 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 0.55rem 0;
		border-top: 1px solid var(--border);
	}
	.badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		min-width: 36px;
		height: 36px;
		padding: 0 0.3rem;
		color: var(--accent);
		font-weight: 700;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 10px;
	}
	.text {
		display: block;
		color: var(--muted);
	}
</style>
