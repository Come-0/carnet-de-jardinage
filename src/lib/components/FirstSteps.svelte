<!--
	« Premiers pas » : une petite liste à cocher, sous le plan d'un jardin encore
	presque vide. Chaque étape faite se coche toute seule ; la carte disparaît
	quand tout est fait, ou si on la masque (« Masquer », retenu sur cet appareil).
	Seulement pour le propriétaire du jardin (celui qui l'a créé) : un membre
	invité dans un jardin existant n'est pas poussé à le modifier.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { GardenPlanData } from '#lib/data/plan.ts';
	import { supabase } from '#lib/data/supabase.ts';
	import { session } from '#lib/session.svelte.ts';
	import Icon from './Icon.svelte';

	let { gardenId, plan, ondraw }: { gardenId: string; plan: GardenPlanData; ondraw: () => void } = $props();

	// Suis-je le propriétaire de ce jardin ? (false tant qu'on ne sait pas : rien ne s'affiche)
	let isOwner = $state(false);
	$effect(() => {
		const id = gardenId;
		const userId = session.user?.id;
		isOwner = false;
		if (!userId) return;
		supabase
			.from('garden_members')
			.select('role')
			.eq('garden_id', id)
			.eq('user_id', userId)
			.maybeSingle()
			.then(({ data }) => (isOwner = data?.role === 'owner'));
	});

	const hideKey = $derived(`carnet.premiers-pas-masques.${gardenId}`);
	let hidden = $state(false);
	$effect(() => {
		try {
			hidden = localStorage.getItem(hideKey) === '1';
		} catch {
			hidden = false;
		}
	});
	function hide() {
		hidden = true;
		try {
			localStorage.setItem(hideKey, '1');
		} catch {
			// Stockage indisponible : masquée jusqu'au prochain chargement
		}
	}

	// Les étapes, et si elles sont faites (lues dans le plan lui-même)
	const steps = $derived([
		{ done: !!plan.outline, label: 'Dessiner le contour du jardin (facultatif)', action: 'draw' as const },
		{
			done: plan.locations.some((l) => !l.covers_garden && l.shape) || plan.zones.some((z) => z.shape),
			label: 'Ajouter et placer un bac, un pot ou une zone',
			href: resolve('/jardins/[id]/reglages', { id: gardenId })
		},
		{
			done: plan.plantings.length > 0,
			label: 'Planter une première plante',
			href: resolve('/jardins/[id]/plantations/nouvelle', { id: gardenId })
		}
	]);
	const remaining = $derived(steps.filter((s) => !s.done).length);
</script>

{#if isOwner && remaining > 0 && !hidden}
	<section class="first-steps" aria-label="Premiers pas">
		<h2>Premiers pas</h2>
		<ol>
			{#each steps as step (step.label)}
				<li class:done={step.done}>
					<span class="box" aria-hidden="true">{#if step.done}<Icon name="check" size={16} />{/if}</span>
					{#if step.done}
						<span>{step.label}<span class="sr-only"> (fait)</span></span>
					{:else if step.action === 'draw'}
						<button type="button" class="link-like" onclick={ondraw}>{step.label}</button>
					{:else}
						<a href={step.href}>{step.label}</a>
					{/if}
				</li>
			{/each}
		</ol>
		<button type="button" class="hide" onclick={hide}>Masquer</button>
	</section>
{/if}

<style>
	.first-steps {
		position: relative;
		margin: 0.75rem 0;
		padding: 0.6rem 1rem;
		background: var(--card);
		border: 1px dashed var(--kraft);
		border-radius: var(--radius);
	}
	h2 {
		margin: 0 0 0.3rem;
		font-size: 1.4rem;
	}
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 44px;
	}
	li.done {
		color: var(--muted);
		text-decoration: line-through;
	}
	.box {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 24px;
		height: 24px;
		color: var(--on-accent);
		border: 2px solid var(--accent);
		border-radius: 6px;
	}
	li.done .box {
		background: var(--accent);
	}
	.link-like {
		padding: 0;
		color: var(--accent);
		font: inherit;
		text-decoration: underline;
		background: none;
		border: none;
	}
	.hide {
		position: absolute;
		top: 0.4rem;
		right: 0.5rem;
		padding: 0.4rem;
		color: var(--muted);
		font-size: 0.9rem;
		background: none;
		border: none;
		text-decoration: underline;
	}
</style>
