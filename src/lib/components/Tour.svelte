<!--
	La visite guidée : quelques étapes qui éclairent chacune un vrai élément de
	l'écran (le reste est assombri), avec une bulle d'explication.
	Une étape sans cible (target) s'affiche au milieu de l'écran.
	Utilisation : <Tour steps={[{ target: '.segmented', title, text }]} onfinish={…} />
-->
<script lang="ts">
	type Step = { target?: string; title: string; text: string };
	let { steps, onfinish }: { steps: Step[]; onfinish: () => void } = $props();

	let index = $state(0);
	let rect = $state<DOMRect | null>(null); // la place de l'élément éclairé à l'écran
	let bubbleHeight = $state(0);
	let viewport = $state({ w: 0, h: 0 });
	const step = $derived(steps[index]);
	const last = $derived(index === steps.length - 1);
	const PAD = 6; // la marge éclairée autour de l'élément

	// Trouve l'élément de l'étape et mesure sa place (null s'il n'existe pas ici)
	function measure() {
		viewport = { w: window.innerWidth, h: window.innerHeight };
		const element = step.target ? document.querySelector(step.target) : null;
		if (!element) {
			rect = null;
			return;
		}
		element.scrollIntoView({ block: 'nearest' });
		rect = element.getBoundingClientRect();
	}

	// À chaque étape, et si l'écran tourne ou change de taille
	$effect(() => {
		void index;
		measure();
		window.addEventListener('resize', measure);
		return () => window.removeEventListener('resize', measure);
	});

	// La bulle : sous l'élément s'il y a la place, sinon au-dessus ; au milieu sans élément
	const bubbleTop = $derived.by(() => {
		if (!rect) return Math.max(16, (viewport.h - bubbleHeight) / 2);
		const below = rect.bottom + PAD + 12;
		if (below + bubbleHeight < viewport.h - 12) return below;
		return Math.max(12, rect.top - PAD - 12 - bubbleHeight);
	});

	function next() {
		if (last) onfinish();
		else index++;
	}

	// Échap : on quitte la visite
	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') onfinish();
		if (event.key === 'ArrowRight') next();
		if (event.key === 'ArrowLeft' && index > 0) index--;
	}
</script>

<svelte:window {onkeydown} />

<!-- Le fond attrape les touchers : on ne touche pas l'appli pendant la visite -->
<div class="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">
	{#if rect}
		<!-- Le « trou de lumière » : une ombre immense autour assombrit tout le reste -->
		<div
			class="spot"
			style="top: {rect.top - PAD}px; left: {rect.left - PAD}px; width: {rect.width + PAD * 2}px; height: {rect.height + PAD * 2}px"
		></div>
	{:else}
		<div class="dim"></div>
	{/if}

	<div class="bubble" style="top: {bubbleTop}px" bind:clientHeight={bubbleHeight}>
		<p class="count">{index + 1} / {steps.length}</p>
		<h2 id="tour-title">{step.title}</h2>
		<p>{step.text}</p>
		<div class="buttons">
			{#if !last}
				<button type="button" class="skip" onclick={onfinish}>Passer la visite</button>
			{/if}
			{#if index > 0}
				<button type="button" class="secondary" onclick={() => index--}>Retour</button>
			{/if}
			<button type="button" onclick={next}>{last ? "C'est parti !" : 'Suivant'}</button>
		</div>
	</div>
</div>

<style>
	.tour {
		position: fixed;
		inset: 0;
		z-index: 1000;
	}
	.dim {
		position: absolute;
		inset: 0;
		background: rgba(20, 16, 10, 0.6);
	}
	.spot {
		position: absolute;
		border-radius: 12px;
		box-shadow: 0 0 0 9999px rgba(20, 16, 10, 0.6);
		outline: 2px solid var(--kraft);
		transition: all 0.25s ease;
		pointer-events: none;
	}
	.bubble {
		position: absolute;
		left: 50%;
		transform: translateX(-50%);
		width: min(22rem, calc(100vw - 24px));
		padding: 0.8rem 1rem;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--sheet-border);
		border-radius: 12px;
		box-shadow: var(--shadow);
		transition: top 0.25s ease;
	}
	@media (prefers-reduced-motion: reduce) {
		.spot,
		.bubble {
			transition: none;
		}
	}
	.count {
		margin: 0;
		color: var(--muted);
		font-size: 0.85rem;
	}
	h2 {
		margin: 0.1rem 0 0.3rem;
	}
	.bubble > p:not(.count) {
		margin: 0 0 0.7rem;
	}
	.buttons {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.skip {
		margin-right: auto;
		padding: 0.5rem 0;
		color: var(--muted);
		background: none;
		border: none;
		text-decoration: underline;
	}
</style>
