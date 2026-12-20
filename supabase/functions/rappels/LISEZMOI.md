# Mettre en place les rappels du matin

À faire une seule fois. Compte une vingtaine de minutes.

**Les deux secrets (la clé privée VAPID et le CRON_SECRET) ne vont que dans Supabase.**
Jamais dans le projet, jamais dans Git, jamais dans une conversation.

## 1. La table des abonnements

Dans Supabase → SQL Editor, lance `supabase/14_notifications.sql`.

## 2. Fabriquer les clés, sur ton ordinateur

Dans un terminal (PowerShell), dans le dossier du projet :

```
npx web-push generate-vapid-keys
```

Tu obtiens une **Public Key** et une **Private Key**. Garde la fenêtre ouverte.

Puis un mot de passe au hasard pour le lancement programmé :

```
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```

## 3. Les secrets de la fonction

Supabase → Edge Functions → Secrets. Ajoute :

| Nom | Valeur |
|---|---|
| `VAPID_PUBLIC_KEY` | la Public Key |
| `VAPID_PRIVATE_KEY` | la Private Key |
| `VAPID_SUBJECT` | `mailto:` suivi de ton adresse e-mail |
| `CRON_SECRET` | le mot de passe au hasard |

## 4. La fonction

Supabase → Edge Functions → Deploy a new function → Via Editor :

1. Nomme-la exactement `rappels`.
2. Remplace tout le code par le contenu de `supabase/functions/rappels/index.ts`.
3. Clique sur Deploy.
4. Dans les réglages de la fonction, **désactive la vérification du JWT** (« Verify JWT » / « Enforce JWT verification »). La fonction fait elle-même ses vérifications : le mot de passe CRON_SECRET pour le lancement programmé, et ta connexion pour le bouton « Essayer ».

## 5. Le lancement toutes les heures

Ouvre `supabase/15_rappels_programmes.sql`, puis remplace :

- `TON-PROJET` par l'identifiant de ton projet (dans ton adresse `https://….supabase.co`) ;
- `COLLE-ICI-TON-CRON-SECRET` par le même mot de passe qu'à l'étape 3.

Lance-le dans le SQL Editor, **sans l'enregistrer** comme requête (le mot de passe y est en clair).

## 6. La clé publique dans l'appli

La Public Key (et seulement elle) peut être vue de tous.

- Dans ton fichier `.env`, ajoute la ligne `PUBLIC_VAPID_KEY=` suivie de la Public Key.
- Sur GitHub → ton dépôt → Settings → Secrets and variables → Actions → onglet Variables → New repository variable :
  - nom : `PUBLIC_VAPID_KEY` ;
  - valeur : la Public Key.

Puis fais un commit et un push, pour que le site soit reconstruit avec la clé.

## 7. Sur le téléphone

Dans l'appli installée : Plus → Rappels → « Recevoir les rappels », accepte les notifications, puis « Essayer ».

## En cas de souci

- **« Essayer » ne fait rien** : Supabase → Edge Functions → rappels → Logs.
- **Rien à 10 h** : dans le SQL Editor, lance :
  - `select * from cron.job_run_details order by start_time desc limit 5;`
  - `select status_code, content from net._http_response order by created desc limit 5;`
