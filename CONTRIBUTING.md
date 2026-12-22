# Contribuer à app-merchant-gtm

Repo **public** : le modèle est publié dans la galerie de modèles de Google Tag Manager, qui lit `template.tpl` et `metadata.yaml` sur `main`. Installation chez un annonceur : [README.md](README.md).

**Annonceurs** : une question ou un problème ? Votre Performance Manager, ou une *issue* sur ce dépôt. N'y mettez ni identifiant, ni adresse de site, ni capture contenant des données de vos clients.

## Workflow (équipe Effinity)

1. Créer une branche depuis `main`, nom court et descriptif (`fix-…`, `feat-…`, `docs-…`).
2. Modifier les sources de `src/`, jamais `template.tpl` à la main :
   - `code.js` : JavaScript du bac à sable GTM ;
   - `build.py` : champs de la balise, droits, assemblage ;
   - `tests.yaml` : tests de l'éditeur de modèles ;
   - `logo.b64` : icône.
3. Reconstruire et tester en local :

   ```bash
   python3 src/build.py      # réécrit template.tpl
   node src/harness.js       # joue tests.yaml en imitant les API GTM
   ```

   La CI fait la même chose sur chaque pull request, et refuse un `template.tpl` qui ne correspond pas à `src/`.
4. **Tester dans GTM**, dans un conteneur de test, jamais en publiant :
   - **Modèles** › modèle Effinity › menu › **Importer** `template.tpl` ;
   - onglet **Tests** › **Exécuter les tests** : tous doivent réussir (les tests locaux ne les remplacent pas) ;
   - balise de démo, **Aperçu** (Preview) sur une page avec `?eff_cpt=…`, appels contrôlés dans l'onglet Réseau ; puis retirer la démo (*Abandonner les modifications*).
5. Ouvrir une pull request vers `main`, en décrivant le **pourquoi** du changement et ce qui a été vu dans l'aperçu.
6. Relire, puis fusionner.
7. **Nouvelle version dans la galerie** :
   - monter `VERSION` dans `src/code.js` (`1.0.1` correctif, `1.1.0` nouveauté), envoyée dans `tag_v` ;
   - après la fusion, ajouter **en tête** de `versions` dans `metadata.yaml` le sha du commit de `main` qui contient le nouveau `template.tpl`, avec ses notes de version ; pousser par une seconde PR ;
   - la galerie relit le repo d'elle-même ; les annonceurs voient la mise à jour dans GTM (**Modèles** › mise à jour disponible).

## Règles

- **Repo public** : aucun secret, aucun identifiant ni domaine réel d'annonceur, aucune donnée personnelle, aucun nom de salarié, dans le code, les tests, les exemples ou les commits. Exemples : `660012345`, `partner.example.com`.
- **Un seul modèle par repo**, `template.tpl` à la racine (règle de la galerie). `LICENSE` reste en Apache 2.0.
- **Droits au plus juste** : un droit ajouté (`build.py`, fonction des droits) se justifie dans la PR. `inject_script` reste limité à `https://track.effiliation.com/ct/*` (Container Tag) ; la visite, la vente et le lead partent en pixel (`send_pixel`) vers le domaine first-party.
- **Consentement (règle fondamentale)** : aucun appel ne part avant le choix du visiteur ; les appels attendent sur la page et partent au choix avec `consent_ads` et `consent_performance` à `1` (accord) ou `0` (refus). Jamais d'appel sans l'une de ces valeurs, jamais de valeur supposée : un état « accordé » du mode Consentement sans refus par défaut n'est pas un choix. Tout changement qui touche au consentement ajoute ses scénarios de test (pas de choix, accord, refus).
- **Compatibilité** : un paramètre de la balise ne se renomme ni ne se supprime sans nouvelle version et note de version ; les balises déjà posées chez les annonceurs doivent continuer de fonctionner.
- Documentation en **français et en anglais** (`README.md`, `README.en.md`), à mettre à jour dans la même PR qu'un changement visible ; la page de la documentation Effinity (docs.effinity.fr) se met à jour en même temps.
- Commentaires, messages de commit et `CONTRIBUTING.md` en **français** ; commits courts, une préoccupation par commit.
