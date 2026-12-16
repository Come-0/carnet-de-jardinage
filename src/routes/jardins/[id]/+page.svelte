<!-- Page d'un jardin : ses informations et ses membres -->
<script lang="ts">
	import { resolve } from "$app/paths";
	import type { PageProps } from "./$types";
	import {
		getGarden,
		listMembers,
		addMember,
		type Garden,
		type Member,
	} from "#lib/data/gardens.ts";
	import {
		listLocations,
		createLocation,
		kindLabels,
		type GardenLocation,
		type LocationKind,
	} from "#lib/data/locations.ts";

	import {
		listZones,
		createZone,
		exposureLabels,
		type Zone,
		type Exposure,
	} from "#lib/data/zones.ts";

	let { params }: PageProps = $props(); // ce que SvelteKit donne à la page
	const gardenId = $derived(params.id); // le [id] de l'adresse de la page

	let garden = $state<Garden | null>(null); // null tant que pas chargé
	let members = $state<Member[]>([]);
	let message = $state("");
	let zones = $state<Zone[]>([]);
	let zoneName = $state("");
	let zoneExposure = $state<Exposure | null>(null);
	let zoneBusy = $state(false);

	// --- Emplacements ---
	let locations = $state<GardenLocation[]>([]);
	let locationName = $state("");
	let locationKind = $state<LocationKind>("ground");
	let locationZoneId = $state<string | null>(null);
	let locationSubstrate = $state("");
	let locationIsMobile = $state(false);
	let locationBusy = $state(false);

	// Le nom d'une zone à partir de son identifiant ('' si aucune)
	function zoneNameOf(zoneId: string | null): string {
		const zone = zones.find((z) => z.id === zoneId);
		return zone ? zone.name : "";
	}

	// Charge le jardin puis ses membres
	async function load() {
		try {
			garden = await getGarden(gardenId);
			members = await listMembers(gardenId);
			locations = await listLocations(gardenId);
			zones = await listZones(gardenId);
		} catch (error) {
			message = (error as Error).message;
		}
	}

	let busy = $state(false);
	let inviteEmail = $state("");

	async function handleInvite(event: SubmitEvent) {
		event.preventDefault(); // empêche le navigateur de recharger la page
		busy = true;
		message = "";
		try {
			await addMember(gardenId, inviteEmail);
			members = await listMembers(gardenId);
			message = `${inviteEmail} a été ajouté(e).`;
			inviteEmail = "";
		} catch (error) {
			message = (error as Error).message;
		} finally {
			busy = false;
		}
	}

	async function handleCreateLocation(event: SubmitEvent) {
		event.preventDefault(); // empêche le navigateur de recharger la page
		locationBusy = true;
		message = "";
		try {
			await createLocation(gardenId, {
				name: locationName,
				kind: locationKind,
				zone_id: locationZoneId,
				substrate: locationSubstrate || null,
				is_mobile: locationIsMobile,
			});
			locations = await listLocations(gardenId);
			message = `${locationName} a été ajouté.`;
			locationName = "";
			locationKind = "ground";
			locationSubstrate = "";
			locationIsMobile = false;
			locationZoneId = "";
		} catch (error) {
			message = (error as Error).message;
		} finally {
			locationBusy = false;
		}
	}
	async function handleCreateZone(event: SubmitEvent) {
		event.preventDefault(); // empêche le navigateur de recharger la page
		zoneBusy = true;
		message = "";
		try {
			await createZone(gardenId, zoneName, zoneExposure);
			zones = await listZones(gardenId);
			message = `${zoneName} a été ajoutée.`;
			zoneName = "";
			zoneExposure = null;
		} catch (error) {
			message = (error as Error).message;
		} finally {
			zoneBusy = false;
		}
	}
	load();
</script>

<p><a href={resolve("/")}>← Mes jardins</a></p>

{#if garden}
	<h1>{garden.name}</h1>
	{#if garden.town}
		<p>{garden.town}</p>
	{/if}

	<h2>Membres</h2>
	<ul>
		{#each members as member (member.user_id)}
			<li>
				{member.email}{#if member.role === "owner"}
					(propriétaire){/if}
			</li>
		{/each}
	</ul>

	<form onsubmit={handleInvite}>
		<label>
			Email
			<input type="email" bind:value={inviteEmail} required />
		</label>
		<button type="submit" disabled={busy}>Inviter un nouveau membre</button>
	</form>

	<h2>Zones</h2>
	<ul>
		{#each zones as zone (zone.id)}
			<li>
				{zone.name}
				{#if zone.exposure}
					: {exposureLabels[zone.exposure]}{/if}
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
				{#if location.zone_id}
					({zoneNameOf(location.zone_id)}){/if}
				{#if location.is_mobile}
					· mobile{/if}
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
		<button type="submit" disabled={locationBusy}>
			Créer l'emplacement
		</button>
	</form>
{/if}

{#if message}
	<p>{message}</p>
{/if}
