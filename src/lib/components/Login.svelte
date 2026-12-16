<!-- Écran de connexion : se connecter ou créer un compte -->
<script lang="ts">
	import { signIn, signUp } from '#lib/data/auth.ts';

	let email = $state('');
	let password = $state('');
	let message = $state(''); // information ou erreur affichée sous le formulaire
	let busy = $state(false); // vrai pendant l'échange avec Supabase

	async function handleSignIn(event: SubmitEvent) {
		event.preventDefault(); // empêche le navigateur de recharger la page
		busy = true;
		message = '';
		try {
			await signIn(email, password);
			// Rien d'autre à faire : la mise en page voit la connexion et change d'écran.
		} catch (error) {
			message = (error as Error).message;
		} finally {
			busy = false;
		}
	}

	async function handleSignUp() {
		busy = true;
		message = '';
		try {
			await signUp(email, password);
			message = 'Compte créé : clique sur le lien reçu par e-mail pour le confirmer, puis connecte-toi.';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<main>
	<h1>Carnet de Jardinage</h1>

	<form onsubmit={handleSignIn}>
		<label>
			E-mail
			<input type="email" bind:value={email} autocomplete="email" required />
		</label>
		<label>
			Mot de passe
			<input type="password" bind:value={password} autocomplete="current-password" minlength="6" required />
		</label>
		<button type="submit" disabled={busy}>Se connecter</button>
		<button type="button" onclick={handleSignUp} disabled={busy}>Créer un compte</button>
	</form>

	{#if message}
		<p class="message">{message}</p>
	{/if}
</main>