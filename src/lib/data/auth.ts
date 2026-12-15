// Comptes utilisateurs : création, connexion, déconnexion.
import type { AuthError } from '@supabase/supabase-js';
import { supabase } from './supabase';

// Ce que l'appli a besoin de savoir sur la personne connectée
export type User = {
	id: string;
	email: string;
};

// Crée un compte. Supabase envoie un e-mail de confirmation,
// dont le lien ramène sur la page actuelle de l'appli.
export async function signUp(email: string, password: string): Promise<void> {
	const { error } = await supabase.auth.signUp({
		email,
		password,
		options: { emailRedirectTo: window.location.origin + window.location.pathname }
	});
	if (error) throw new Error(inFrench(error));
}

export async function signIn(email: string, password: string): Promise<void> {
	const { error } = await supabase.auth.signInWithPassword({ email, password });
	if (error) throw new Error(inFrench(error));
}

export async function signOut(): Promise<void> {
	const { error } = await supabase.auth.signOut();
	if (error) throw new Error(inFrench(error));
}

// Appelle `callback` tout de suite avec la personne connectée (ou null),
// puis à chaque connexion ou déconnexion.
export function onUserChange(callback: (user: User | null) => void): void {
	supabase.auth.onAuthStateChange((_event, session) => {
		const user = session?.user;
		callback(user ? { id: user.id, email: user.email ?? '' } : null);
	});
}

// Traduit les erreurs les plus courantes de Supabase ; les autres restent en anglais.
function inFrench(error: AuthError): string {
	switch (error.code) {
		case 'invalid_credentials':
			return 'E-mail ou mot de passe incorrect.';
		case 'email_not_confirmed':
			return "Adresse pas encore confirmée : clique sur le lien reçu par e-mail.";
		case 'weak_password':
			return 'Mot de passe trop faible (6 caractères minimum).';
		case 'over_email_send_rate_limit':
			return "Trop d'e-mails envoyés : réessaie dans une heure.";
		case 'signup_disabled':
			return 'La création de compte est fermée.';
		default:
			return error.message;
	}
}