// Photos : envoi dans le stockage de Supabase et adresses pour les afficher.
// Les fichiers vont dans le bucket « photos » (voir 06_photos.sql).
import { supabase } from './supabase';

// Envoie une photo (déjà compressée) et renvoie son chemin dans le stockage.
// Le chemin commence par l'identifiant du jardin : c'est lui que les règles
// d'accès vérifient. crypto.randomUUID() fabrique un nom unique.
export async function uploadPhoto(gardenId: string, plantingId: string, photo: Blob): Promise<string> {
	const path = `${gardenId}/${plantingId}/${crypto.randomUUID()}.jpg`;
	const { error } = await supabase.storage
		.from('photos')
		.upload(path, photo, { contentType: 'image/jpeg' });
	if (error) throw new Error(`Envoi de la photo impossible : ${error.message}`);
	return path;
}

// Le bucket est privé : pour afficher une photo, on demande une adresse « signée »,
// valable un temps limité (ici une heure). Une seule demande pour toutes les photos.
// Renvoie un dictionnaire : chemin → adresse affichable.
export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
	if (paths.length === 0) return {}; // rien à demander
	const { data, error } = await supabase.storage.from('photos').createSignedUrls(paths, 3600);
	if (error) throw new Error(error.message);
	const urls: Record<string, string> = {};
	for (const item of data) {
		if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
	}
	return urls;
}
