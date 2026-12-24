# Tahata

Minuteur sportif en français pour le Tabata et le HIIT. Le démarrage rapide lance huit répétitions de 15 secondes d’effort et 15 secondes de repos, soit 4 minutes.

## Lancer en local

Depuis la racine du dépôt, exécuter `python3 -m http.server 8080 --bind 127.0.0.1` puis ouvrir http://127.0.0.1:8080/.

## Installer sur téléphone

Servir cette racine en HTTPS. Dans Safari sur iPhone, choisir Partager puis Sur l’écran d’accueil. Ouvrir une première fois l’application installée en ligne et vérifier la mention « Disponible hors ligne » dans les réglages.

Les minuteurs et l’historique restent dans le stockage local du navigateur. Les minuteurs sont exportables en JSON. Le maintien de l’écran allumé et le mixage avec une autre application audio dépendent du navigateur et du système.

## Développement

Aucune compilation ni dépendance externe. Le code est dans `app.js`, les styles dans `style.css` et le cache hors ligne dans `sw.js`. Modifier la clé de cache dans `sw.js` à chaque nouvelle version et mettre à jour la liste des ressources si nécessaire.
