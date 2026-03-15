# NeuroScan AI Static

Version sans Node.js frontend, avec backend Python local pour stocker les images dans des dossiers partageables.

## Fonctionnalites

- dashboard patient
- ajout de dossier patient
- ajout d'IRM de base par dossier
- espace "Traitements IA" avec statut (en attente / en cours / traite)
- comparaison IRM de base vs IRM traitee IA
- zoom image au clic
- stockage des donnees dans `data/patients.json`
- stockage des fichiers images dans `uploads/`

## Demarrage

## Demarrage (stockage dans dossiers)

1. Installer les dependances Python:

```powershell
pip install -r requirements.txt
```

2. Lancer le serveur:

```powershell
python server.py
```

3. Ouvrir:
- http://127.0.0.1:5500

## Fallback sans backend

Si tu ouvres juste `index.html` sans `server.py`, l'application fonctionne encore mais stocke dans le navigateur (localStorage).

## Dossiers generes

- `data/patients.json` : metadonnees dossiers/IRM/statut IA
- `uploads/` : images IRM importees

