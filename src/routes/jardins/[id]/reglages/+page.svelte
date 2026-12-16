<!-- Réglages d'un jardin : zones, emplacements (avec déplacement des pots) et membres -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import {
		getGarden,
		listMembers,
		addMember,
		type Garden,
		type Member
	} from '#lib/data/gardens.ts';
	import {
		listZones,
		createZone,
		exposureLabels,
		type Zone,
		type Exposure
	} from '#lib/data/zones.ts';
	import {
		listLocations,
		createLocation,
		moveLocation,
		kindLabels,
		type GardenLocation,
		type LocationKind
	} from '#lib/data/locations.ts';
	import { today } from '#lib/format.ts';

	let { params }: PageProps = $props(); // ce que SvelteKit donne à la page
	const gardenId = $derived(params.id); // le [id] de l'adresse de la page

	let garden = $state<Garden | null>(null); // null tant que pas chargé
	let message = $state(''); // message commun à tous les formulaires de la page

	// --- Zones ---
	let zones = $state<Zone[]>([]);
	let zoneName = $state('');
	let zoneExposure = $state<Exposure | null>(null);
	let zoneBusy = $state(false);

	// --- Emplacements ---
	let locations = $state<GardenLocation[]>([]);
	let locationName = $state('');
	let locationKind = $state<LocationKind>('ground');
	let locationZoneId = $state<string | null>(null);
	let locationSubstrate = $state('');
	let locationIsMobile = $state(false);
	let locationBusy = $state(false);

	// --- Déplacement d'un pot ---
	// Seuls les emplacements mobiles peuvent être déplacés.
	// $derived recalcule cette liste dès que `locations` change.
	const mobileLocations = $derived(locations.filter((location) => location.is_mobile));
	let moveLocationId = $state<string | null>(null);
	let moveZoneId = $state<string | null>(null);
	let moveDate = $state(today());
	let moveBusy = $state(false);

	// --- Membres ---
	let members = $state<Member[]>([]);
	let inviteEmail = $state('');
	let inviteBusy = $state(false);

	// Charge le jardin, ses zones, ses emplacements et ses membres
	async function load() {
		try {
			garden = await getGarden(gardenId);
			zones = await listZones(gardenId);
			locations = await listLocations(gardenId);
			members = await listMembers(gardenId);
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Le nom d'une zone à partir de son identifiant ('' si aucune)
	function zoneNameOf(zoneId: string | null): string {
		const zone = zones.find((z) => z.id === zoneId);
		return zone ? zone.name : '';
	}

	async function handleCreateZone(event: SubmitEvent) {
		event.preventDefault(); // empêche le navigateur de recharger la page
		zoneBusy = true;
		message = '';
		try {
			await createZone(gardenId, zoneName, zoneExposure);
			zones = await listZones(gardenId);
			message = `${zoneName} a été ajoutée.`;
			zoneName = '';
			zoneExposure = null;
		} catch (error) {
			message = (error as Error).message;
		} finally {
			zoneBusy = false;
		}
	}

	async function handleCreateLocation(event: SubmitEvent) {
		event.preventDefault();
		locationBusy = true;
		message = '';
		try {
			await createLocation(gardenId, {
				name: locationName,
				kind: locationKind,
				zone_id: locationZoneId,
				substrate: locationSubstrate || null,
				is_mobile: locationIsMobile
			});
			locations = await listLocations(gardenId);
			message = `${locationName} a été ajouté.`;
			locationName = '';
			locationKind = 'ground';
			locationZoneId = null;
			locationSubstrate = '';
			locationIsMobile = false;
		} catch (error) {
			message = (error as Error).message;
		} finally {
			locationBusy = false;
		}
	}

	async function handleMove(event: SubmitEvent) {
		event.preventDefault();
		// Les menus déroulants n'ont pas de `required` fiable avec null :
		// on vérifie nous-mêmes qu'un pot et une zone ont été choisis.
		if (!moveLocationId || !moveZoneId) {
			message = 'Choisis un pot et la zone où il va.';
			return; // arrête la fonction ici
		}
		moveBusy = true;
		message = '';
		try {
			await moveLocation(moveLocationId, moveZoneId, moveDate);
			locations = await listLocations(gardenId); // pour voir la nouvelle zone
			message = 'Déplacement enregistré.';
			moveLocationId = null;
			moveZoneId = null;
			moveDate = today();
		} catch (error) {
			message = (error as Error).message;
		} finally {
			moveBusy = false;
		}
	}

	async function handleInvite(event: SubmitEvent) {
		event.preventDefault();
		inviteBusy = true;
		message = '';
		try {
			await addMember(gardenId, inviteEmail);
			members = await listMembers(gardenId);
			message = `${inviteEmail} a été ajouté(e).`;
			inviteEmail = '';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			inviteBusy = false;
		}
	}

	load();
</script>

<p><a href={resolve('/jardins/[id]', { id: gardenId })}>← Retour au jardin</a></p>

{#if garden}
	<h1>Réglages : {garden.name}</h1>

	<h2>Zones</h2>
	<ul>
		{#each zones as zone (zone.id)}
			<li>
				{zone.name}
				{#if zone.exposure} : {exposureLabels[zone.exposure]}{/if}
			</li>
		{:else}
			<li>Aucune zone pour l'instant.</li>
		{/each}
	</ul>

	<form onsubmit={handleCreateZone}>
		<label>
			Nom
			<input type="text" bind:value={zoneName} required />
		</label>
		<label>
			Exposition
			<select bind:value={zoneExposure}>
				<option value={null}>Non précisée</option>
				<option value="sun">Plein soleil</option>
				<option value="part_shade">Mi-ombre</option>
				<option value="shade">Ombre</option>
				<option value="indoor">Intérieur</option>
			</select>
		</label>
		<button type="submit" disabled={zoneBusy}>Créer la zone</button>
	</form>

	<h2>Emplacements</h2>
	<ul>
		{#each locations as location (location.id)}
			<li>
				{location.name} : {kindLabels[location.kind]}
				{#if location.zone_id} ({zoneNameOf(location.zone_id)}){/if}
				{#if location.is_mobile} · mobile{/if}
			</li>
		{:else}
			<li>Aucun emplacement pour l'instant.</li>
		{/each}
	</ul>

	<form onsubmit={handleCreateLocation}>
		<label>
			Nom
			<input type="text" bind:value={locationName} required />
		</label>
		<label>
			Type
			<select bind:value={locationKind}>
				<option value="ground">Pleine terre</option>
				<option value="raised_bed">Carré ou bac</option>
				<option value="pot">Pot ou jardinière</option>
				<option value="other">Autre</option>
			</select>
		</label>
		<label>
			Zone
			<select bind:value={locationZoneId}>
				<option value={null}>Aucune</option>
				{#each zones as zone (zone.id)}
					<option value={zone.id}>{zone.name}</option>
				{/each}
			</select>
		</label>
		<label>
			Substrat
			<input type="text" bind:value={locationSubstrate} />
		</label>
		<label>
			<input type="checkbox" bind:checked={locationIsMobile} /> Peut être déplacé
		</label>
		<button type="submit" disabled={locationBusy}>Créer l'emplacement</button>
	</form>

	<!-- Ce formulaire n'apparaît que s'il existe au moins un emplacement mobile -->
	{#if mobileLocations.length > 0}
		<h3>Déplacer un pot</h3>
		<form onsubmit={handleMove}>
			<label>
				Pot
				<select bind:value={moveLocationId}>
					<option value={null}>Choisir…</option>
					{#each mobileLocations as location (location.id)}
						<option value={location.id}>{location.name}</option>
					{/each}
				</select>
			</label>
			<label>
				Vers
				<select bind:value={moveZoneId}>
					<option value={null}>Choisir…</option>
					{#each zones as zone (zone.id)}
						<option value={zone.id}>{zone.name}</option>
					{/each}
				</select>
			</label>
			<label>
				Le
				<input type="date" bind:value={moveDate} required />
			</label>
			<button type="submit" disabled={moveBusy}>Déplacer</button>
		</form>
	{/if}

	<h2>Membres</h2>
	<ul>
		{#each members as member (member.user_id)}
			<li>
				{member.email}
				{#if member.role === 'owner'}(propriétaire){/if}
			</li>
		{/each}
	</ul>

	<form onsubmit={handleInvite}>
		<label>
			E-mail
			<input type="email" bind:value={inviteEmail} required />
		</label>
		<button type="submit" disabled={inviteBusy}>Inviter</button>
	</form>
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}
