// Variables d'environnement de l'appli.
// Leurs valeurs viennent du fichier .env (sur ton PC) ou du workflow (sur GitHub).
// public: true  → utilisables dans le navigateur ; static: true → fixées à la construction.
import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: {
		public: true,
		static: true,
		description: 'Adresse du projet Supabase (Project URL)'
	},
	PUBLIC_SUPABASE_PUBLISHABLE_KEY: {
		public: true,
		static: true,
		description: 'Clé publique Supabase (Publishable key), faite pour être visible dans le navigateur'
	},
	PUBLIC_VAPID_KEY: {
		public: true,
		static: true,
		description: 'Clé publique des notifications (VAPID), faite pour être visible dans le navigateur',
		// Facultative : sans elle, l'appli marche, simplement sans notifications
		schema: (value) => value ?? ''
	}
});