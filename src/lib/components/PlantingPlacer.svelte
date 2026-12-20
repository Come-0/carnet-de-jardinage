<!--
	Situer une plantation sur le plan, dans le formulaire « Nouvelle plantation »
	et sur la fiche d'une plantation.
	- Toucher l'endroit où l'on a planté : un rond de 20 cm (un pied).
	- Glisser : un rectangle ou une bande (un rang de semis, une partie du bac).
	- Ne rien toucher : la plantation occupe tout son emplacement.
	- Toucher un autre emplacement le choisit (sauf si allowLocationChange est false) ;
	  toucher le terrain nu choisit la pleine terre de tout le jardin, s'il y en a une.
	La vue zoome sur l'emplacement choisi ; « Tout voir » montre le jardin entier.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import GardenPlan from './GardenPlan.svelte';
	import {
		loadPlan,
		isIndoor,
		gardenGround,
		referenceShape,
		type GardenPlanData,
		type PlanPlanting
	} from '#lib/data/plan.ts';
	import type { PlantingStatus } from '#lib/data/plantings.ts';
	import { bounds, center, contains, fitToLocation, type Shape } from '#lib/plan-geometry.ts';

	type Props = {
		gardenId: string;
		plantingId?: string | null; // null : plantation pas encore créée
		locationId: string | null; // l'emplacement choisi
		shape: Shape | null; // la forme, relative à l'emplacement ; null = tout l'emplacement
		label: string; // le nom affiché sur le plan
		status: PlantingStatus;
		allowLocationChange?: boolean; // toucher un autre emplacement le choisit-il ?
		onchange?: (shape: Shape | null) => void; // appelée après chaque changement de forme
	};
	// $bindable() : la page peut écrire bind:locationId={…} ; quand ce composant
	// change locationId, la variable de la page change aussi (dans les deux sens).
	let {
		gardenId,
		plantingId = null,
		locationId = $bindable(),
		shape = $bindable(),
		label,
		status,
		allowLocationChange = true,
		onchange
	}: Props = $props();

	let plan = $state<GardenPlanData | null>(null);
	let message = $state('');

	async function load() {
		try {
			plan = await loadPlan(gardenId);
			// Sur la fiche, la forme actuelle de la plantation arrive avec le plan
			if (plantingId) {
				shape = plan.plantings.find((planting) => planting.id === plantingId)?.shape ?? null;
			}
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// L'emplacement choisi, et les emplacements placés sur le plan du jardin
	const location = $derived(plan?.locations.find((l) => l.id === locationId));
	const placedLocations = $derived(
		plan ? plan.locations.filter((l) => l.shape && !isIndoor(l, plan!.zones)) : []
	);
	// La pleine terre de tout le jardin, s'il y en a une
	const ground = $derived(plan ? gardenGround(plan.locations) : undefined);

	// Le point est-il dans le jardin (dans son contour, ou dans le cadre) ?
	function insideGarden(point: { x: number; y: number }): boolean {
		if (!plan) return false;
		if (plan.outline) return contains({ type: 'polygon', points: plan.outline }, point);
		return point.x >= 0 && point.y >= 0 && point.x <= plan.width! && point.y <= plan.length!;
	}

	// La plantation à placer, ajoutée aux autres pour être dessinée avec elles
	const current = $derived<PlanPlanting>({
		id: plantingId ?? 'nouvelle',
		location_id: locationId ?? '',
		status,
		label: label || 'Nouvelle plantation',
		species: label || 'Nouvelle plantation',
		toxicity: null,
		shape
	});
	const plantings = $derived(
		plan ? [...plan.plantings.filter((planting) => planting.id !== plantingId), current] : []
	);

	// Le geste terminé sur le plan (forme en position absolue)
	function handleDraw(drawn: Shape) {
		message = '';
		const middle = center(drawn);
		// Le bac ou le pot choisi n'est pas dessiné sur le plan : on ne peut pas y
		// situer la plantation (et on ne la met pas ailleurs sans prévenir)
		if (location && !location.shape && !location.covers_garden && !placedLocations.some((l) => contains(l.shape!, middle))) {
			message = `« ${location.name} » n'est pas encore dessiné sur le plan : la plantation sera simplement dans cet emplacement, sans place précise.`;
			return;
		}
		// L'emplacement visé : l'actuel s'il contient le geste, sinon celui qui le contient
		// L'emplacement visé : l'actuel s'il contient le geste, sinon le bac ou le pot
		// qui le contient, sinon le terrain nu (la pleine terre de tout le jardin)
		const target =
			location?.shape && contains(location.shape, middle)
				? location
				: (placedLocations.find((l) => contains(l.shape!, middle)) ??
					(ground && insideGarden(middle) ? ground : undefined));
		const reference = target ? referenceShape(target) : null;
		if (!target || !reference) {
			message = ground
				? 'Touche un endroit dans le jardin.'
				: "Ce point n'est dans aucun bac ni pot dessiné, et ce jardin n'a pas de pleine terre : coche « Pleine terre de tout le jardin » sur un emplacement de pleine terre, dans les réglages.";
			return;
		}
		if (target.id !== locationId) {
			if (!allowLocationChange) {
				message = `La plantation reste dans « ${location?.name} ».`;
				return;
			}
			locationId = target.id; // la page voit le changement (bind:locationId)
		}
		// Un rectangle qui déborde est rogné au bord de l'emplacement (ou du jardin),
		// et redressé dans un bac tourné (voir fitToLocation)
		const limits = target.shape
			? bounds(target.shape)
			: ({ type: 'rect', x: 0, y: 0, w: plan!.width!, h: plan!.length! } as const);
		const fitted = fitToLocation(drawn, reference, limits);
		if (!fitted) return;
		shape = fitted;
		onchange?.(shape);
	}

	function useWholeLocation() {
		shape = null;
		onchange?.(null);
	}

	load();
</script>

{#if plan && (!plan.width || !plan.length)}
	<p class="hint">
		Pour situer tes plantations, dessine d'abord le
		<a href={resolve('/jardins/[id]?modifier=1', { id: gardenId })}>plan du jardin</a>.
	</p>
{:else if plan}
	<p class="hint">
		{#if !location}
			Touche, sur le plan, l'emplacement où tu as planté.
		{:else if location.covers_garden}
			Touche l'endroit où tu as planté, ou glisse pour tracer un rang.
		{:else if !location.shape}
			« {location.name} » n'est pas encore sur le plan : place-le avec
			<a href={resolve('/jardins/[id]?modifier=1', { id: gardenId })}>« Modifier le plan »</a>.
		{:else}
			Touche l'endroit où tu as planté, ou glisse pour tracer un rang.
			{#if !shape}Sans cela, la plantation occupe tout l'emplacement.{/if}
		{/if}
		<!-- Comment bouger le plan pendant qu'on place une plantation -->
		<br /><small>Deux doigts : zoomer et déplacer le plan. À la souris : « Déplacer la vue », ou Ctrl + molette.</small>
	</p>
	<GardenPlan
		width={plan.width!}
		length={plan.length!}
		outline={plan.outline}
		zones={plan.zones}
		locations={plan.locations}
		{plantings}
		selected={{ kind: 'plantings', id: current.id }}
		editing={true}
		clickShape={(point) => ({ type: 'circle', x: point.x, y: point.y, r: 0.1 })}
		focus={location?.shape ?? null}
		ondraw={handleDraw}
	/>
	{#if shape}
		<p>
			<button type="button" class="secondary" onclick={useWholeLocation}>Tout l'emplacement</button>
		</p>
	{/if}
{/if}

{#if message}
	<p class="hint warning">{message}</p>
{/if}

<style>
	.hint {
		color: var(--muted);
		font-size: 0.9rem;
		font-weight: normal;
		margin: 0 0 0.4rem;
	}
	.warning {
		color: var(--selected);
		font-weight: 600;
	}
</style>
