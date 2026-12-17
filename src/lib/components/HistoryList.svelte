<!--
	Affiche un historique (voir history.ts), mois par mois.
	- Sur la page Journal : le nom de chaque plante, qui mène à sa fiche.
	- Sur la fiche d'une plantation : pas de nom (on sait de quelle plante il
	  s'agit), mais un bouton « Supprimer » sur les notes et les récoltes.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { HistoryEvent } from '#lib/data/history.ts';
	import { journalKindLabels } from '#lib/data/journal.ts';
	import { formatNumber } from '#lib/format.ts';
	import Icon from './Icon.svelte';

	type Props = {
		events: HistoryEvent[];
		urls: Record<string, string>; // chemin d'une photo → adresse affichable
		gardenId: string;
		showPlant?: boolean;
		ondelete?: (event: HistoryEvent) => void; // absent : pas de bouton Supprimer
	};
	let { events, urls, gardenId, showPlant = false, ondelete }: Props = $props();

	// Les événements regroupés par mois : [{ month: 'décembre 2026', events: […] }, …].
	// 'AAAA-MM-JJ'.slice(0, 7) donne 'AAAA-MM' : la clé du mois.
	const months = $derived.by(() => {
		const groups: { key: string; label: string; events: HistoryEvent[] }[] = [];
		for (const event of events) {
			const key = event.date.slice(0, 7);
			let group = groups.at(-1); // le dernier groupe (les événements arrivent triés)
			if (!group || group.key !== key) {
				const label = new Date(`${key}-15T12:00:00`).toLocaleDateString('fr-FR', {
					month: 'long',
					year: 'numeric'
				});
				group = { key, label, events: [] };
				groups.push(group);
			}
			group.events.push(event);
		}
		return groups;
	});

	// '2026-11-12' → '12 nov.'
	function shortDate(iso: string): string {
		return new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
	}

	function plantHref(plantingId: string): string {
		return resolve('/jardins/[id]/plantations/[plantingId]', { id: gardenId, plantingId });
	}
</script>

{#each months as month (month.key)}
	<h3 class="month">{month.label}</h3>
	<ol class="history">
		{#each month.events as event (event.key)}
			<li>
				<span class="date">{shortDate(event.date)}</span>
				<span class="mark">
					{#if event.kind === 'journal'}
						<Icon name={event.entry.photo_path ? 'camera' : 'pencil'} size={18} />
					{:else if event.kind === 'harvest'}
						<Icon name="basket" size={18} />
					{:else if event.kind === 'start'}
						<Icon name="trowel" size={18} />
					{:else}
						<Icon name="check" size={18} />
					{/if}
				</span>
				<div class="body">
					{#if showPlant}
						<a class="plant" href={plantHref(event.plantingId)}>{event.plantLabel}</a>
					{/if}
					{#if event.kind === 'journal'}
						<!-- Le texte est assemblé d'un bloc : Svelte enlève les espaces au bord d'un {#if} -->
						<p>
							<strong>{journalKindLabels[event.entry.kind]}</strong>{event.entry.body ? ` · ${event.entry.body}` : ''}
						</p>
						{#if event.entry.photo_path && urls[event.entry.photo_path]}
							<!-- Toucher la photo l'ouvre en grand dans un nouvel onglet -->
							<a href={urls[event.entry.photo_path]} target="_blank" rel="noreferrer">
								<img
									class="journal-photo"
									src={urls[event.entry.photo_path]}
									alt="Photo du {shortDate(event.date)}"
									loading="lazy"
								/>
							</a>
						{/if}
					{:else if event.kind === 'harvest'}
						<p>
							<strong>Récolte</strong>
							{#if event.harvest.quantity !== null}
								· {formatNumber(event.harvest.quantity)} {event.harvest.unit ?? ''}{/if}
							{#if event.harvest.quality} · qualité {event.harvest.quality}/5{/if}
							{#if event.harvest.note} · {event.harvest.note}{/if}
						</p>
					{:else if event.kind === 'start'}
						<p><strong>{event.planned ? 'Plantation prévue' : 'Plantée'}</strong></p>
					{:else}
						<p><strong>{event.dead ? 'Morte' : 'Terminée'}</strong></p>
					{/if}
				</div>
				{#if ondelete && (event.kind === 'journal' || event.kind === 'harvest')}
					<button type="button" class="small secondary delete" onclick={() => ondelete(event)}>
						Supprimer
					</button>
				{/if}
			</li>
		{/each}
	</ol>
{/each}

<style>
	.month {
		margin: 1.25rem 0 0.25rem;
		color: var(--title-ink);
		font-family: var(--font-title);
		font-size: 1.4rem;
		text-transform: capitalize; /* « Décembre 2026 » */
	}
	/* Une frise : un trait vertical à gauche, les événements accrochés dessus */
	.history {
		list-style: none;
		margin: 0;
		padding: 0 0 0 0.25rem;
	}
	.history li {
		display: grid;
		grid-template-columns: 3.6rem 1.6rem minmax(0, 1fr) auto;
		align-items: start;
		gap: 0.3rem;
		padding: 0.45rem 0;
		border-bottom: 1px solid var(--border);
	}
	.date {
		color: var(--muted);
		font-size: 0.85rem;
		padding-top: 0.15rem;
	}
	.mark {
		color: var(--accent);
		padding-top: 0.1rem;
	}
	.body p {
		margin: 0;
	}
	/* Dans la frise, une photo moyenne ; la toucher l'ouvre en grand */
	.body :global(.journal-photo) {
		max-height: 12rem;
		margin: 0.4rem 0 0;
	}
	.plant {
		display: inline-block;
		font-weight: 600;
		margin-bottom: 0.1rem;
	}
	.delete {
		color: var(--danger);
		border-color: var(--danger);
	}
	/* Téléphone étroit : le bouton Supprimer passe sous le texte */
	@media (max-width: 420px) {
		.history li {
			grid-template-columns: 3.4rem 1.5rem minmax(0, 1fr);
		}
		.delete {
			grid-column: 3;
			justify-self: start;
		}
	}
</style>
