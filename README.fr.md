# <img src="static/mark.svg" width="32" height="32" alt=""> Link Graph Desktop

[English](README.md) · [Українська](README.uk.md) · [Deutsch](README.de.md) · **Français**

[Site du projet (EN)](https://liubomyr2006.github.io/Link-Graph/) · [Version 0.3.0](https://github.com/Liubomyr2006/Link-Graph/releases/tag/v0.3.0) · [Exécuter depuis les sources](#exécuter-depuis-les-sources)

**La version 0.4.1 est disponible à partir des sources.** Ouvrez **Enquête** pour examiner les documents, comparer les profils, suivre les virements, calculer les participations et consulter le journal. [Guide et exemples en anglais](docs/INVESTIGATION.md). Les téléchargements Windows ci-dessous correspondent à la version 0.3.0. Sauvegardez la base avant de changer de version.

Avec Link Graph, vous pouvez représenter les liens entre les éléments d’une enquête au fil de vos recherches. Reliez un profil à un dépôt ou joignez à un nom de domaine un document qui le mentionne. Si un lien reste à confirmer, choisissez *Possible*. Il apparaîtra en pointillés sur le graphe.

Chaque dossier possède son propre graphe, ses pièces jointes et son historique. Link Graph enregistre le tout dans une base de données SQLite locale. Vous pouvez travailler hors ligne, sans compte.

![Le dossier Aurora avec le panneau d’analyse à droite](docs/images/aurora-en.png)

## Windows 10 et 11 (x64)

Téléchargez et exécutez le [programme d’installation](https://github.com/Liubomyr2006/Link-Graph/releases/download/v0.3.0/LinkGraph-0.3.0-Setup-x64.exe). Si vous préférez la [version portable](https://github.com/Liubomyr2006/Link-Graph/releases/download/v0.3.0/LinkGraph-0.3.0-Portable-x64.zip), décompressez l’intégralité de l’archive et lancez `LinkGraph\LinkGraph.exe`. Laissez le dossier `_internal` dans le même répertoire que l’exécutable.

Les deux versions incluent Python. Si la fenêtre ne s’ouvre pas, vérifiez que [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) est installé et consultez le journal de démarrage dans `%LOCALAPPDATA%\LinkGraph\startup.log`.

Les deux fichiers de la version 0.3.0 sont **sans signature numérique**. Ouvrez PowerShell dans votre dossier de téléchargements et comparez l’empreinte de chaque fichier à celle indiquée dans [SHA256SUMS.txt](https://github.com/Liubomyr2006/Link-Graph/releases/download/v0.3.0/SHA256SUMS.txt).

```powershell
Get-FileHash .\LinkGraph-0.3.0-* -Algorithm SHA256
```

Si les empreintes diffèrent, n’exécutez pas le fichier. Une empreinte identique permet de vérifier l’intégrité du fichier, mais elle ne permet pas d’identifier son éditeur.

## Ouvrir le dossier de la capture d’écran

Au premier démarrage, l’interface est en ukrainien. Choisissez **English** en haut à droite pour retrouver les libellés anglais utilisés dans ce guide. Sur le tableau de bord, cliquez sur **Open example**. L’application crée un dossier distinct nommé `Aurora / 01` à partir de données fictives.

Aucun trait ne relie directement `Mira` à `aurora.example`. Dans **Graph analysis**, sélectionnez ces deux nœuds et cliquez sur **Common neighbors**. Le projet `Aurora` et le dépôt `Index` apparaissent en surbrillance.

Sélectionnez maintenant `Notes` et `Index`, puis cliquez sur **Shortest path**. Le chemin le plus court est `Notes → Studio → Mira → Index`. La recherche parcourt les liens dans les deux sens, quelle que soit l’orientation des flèches.

## Profils et hypothèses

Dans **Profiles**, sélectionnez `Mira`. Sa fiche rassemble ses pseudonymes, ses contacts, les organisations et les lieux qui lui sont associés, ainsi que ses documents et ses sources. Cliquez sur **Edit** pour ajouter une photo. Un clic sur un événement vous amène au point correspondant de la chronologie.

![Profil de Mira dans le dossier d’exemple](docs/images/profiles-en.png)

Dans **Hypotheses**, ouvrez la liste des éléments de preuve. Associez un fait à un nœud, à une pièce jointe ou à un événement. Indiquez si ce fait étaye l’hypothèse, la contredit ou reste à vérifier. Vous déterminez vous-même le statut de l’hypothèse. Si vous supprimez un événement ou un nœud associé, le fait revient dans la liste des éléments à vérifier.

![Éléments de preuve associés à une hypothèse](docs/images/hypotheses-en.png)

## Analyser le graphe à une date donnée

Ouvrez **Graph analysis** depuis la chronologie pour examiner l’étape sélectionnée. Vous pouvez aussi saisir une date et une heure en UTC ou choisir **All links**. Le filtre temporel détermine les liens pris en compte dans l’analyse. Tous les nœuds restent visibles.

![Nœuds clés et groupes du dossier Aurora](docs/images/network-en.png)

PageRank fait ressortir les nœuds reliés à d’autres nœuds influents. Les couleurs distinguent les groupes estimés par l’algorithme. **Connectors** répertorie les nœuds qui relient plusieurs groupes ainsi que les points d’articulation. **Cycles** affiche une base de cycles du graphe non orienté. Pour rechercher des chemins, choisissez deux nœuds et une longueur maximale de 1 à 12 liens. Les chemins simples s’affichent par groupes de 30. Une option permet de suivre le sens des flèches.

## Chronologie et carte

Dans le dossier d’exemple, ouvrez **Timeline** et faites glisser le curseur jusqu’au 2 avril. Le lien entre `Mira` et `Studio` disparaît. Avancez jusqu’au 5 avril pour le voir réapparaître. Lancez la lecture pour parcourir les six événements dans l’ordre.

![Le graphe au moment du dernier événement à Berlin](docs/images/timeline-en.png)

Dans votre propre dossier, commencez par relier les nœuds. Cliquez sur **New event**, saisissez la date et l’heure en UTC, puis sélectionnez les participants et les liens qui ont débuté ou pris fin à cet instant. Les liens sans événement restent visibles. L’historique conserve séparément les dates et heures d’enregistrement.

Dans **Map**, cliquez sur un lieu ou choisissez une ville parmi les suggestions. Vous pouvez aussi saisir des coordonnées précises. L’itinéraire relie les lieux dans l’ordre chronologique. Sa longueur correspond à la somme des distances à vol d’oiseau entre les points successifs. Les événements sans coordonnées restent dans la chronologie.

![Six étapes de Bonn à Berlin sur la carte hors ligne](docs/images/map-en.png)

## Protéger un dossier

Sélectionnez **Encrypt case** à la création du dossier ou lorsque celui-ci est ouvert. Utilisez un mot de passe d’au moins 10 caractères. **Il est impossible de récupérer un mot de passe oublié.** Cliquez sur **Lock** avant de vous absenter. La fenêtre se verrouille automatiquement après 15 minutes d’inactivité.

Le mot de passe protège le nom du dossier, le graphe, les profils, les hypothèses, les commentaires, les versions précédentes et les pièces jointes. Pour le changer, cliquez sur l’icône en forme de bouclier et saisissez le mot de passe actuel, puis le nouveau. Les autres sessions perdent l’accès au dossier. Les anciennes copies conservent leur mot de passe d’origine.

`Ctrl+L` verrouille la fenêtre. Pour rouvrir un dossier protégé, saisissez son mot de passe. Sur le tableau de bord ou dans un dossier non chiffré, définissez un mot de passe temporaire au premier verrouillage. Il protège uniquement la fenêtre en cours jusqu’au redémarrage de l’application. Les données sur le disque restent en clair. Dans un navigateur, ce raccourci peut activer la barre d’adresse.

## Types personnalisés

Ouvrez **Custom types → New type**, choisissez un nœud ou un lien, puis attribuez-lui un nom, une icône et une couleur. Saisissez une propriété par ligne. Une gare peut avoir un code et une liaison ferroviaire un numéro de train. Pour remplir ces champs, sélectionnez le nouveau type lorsque vous modifiez un nœud ou un lien. Chaque dossier conserve ses propres définitions.

## Créer un dossier

Cliquez sur **New case**. Ajoutez des nœuds manuellement ou saisissez un identifiant GitHub, une adresse électronique ou un nom de domaine dans le champ de recherche à gauche. Cliquez sur **Connect** et sélectionnez deux nœuds pour les relier. Vous pouvez ajouter à chaque nœud une source, des notes et votre propre estimation du degré de confiance.

Lorsqu’un document mentionne plusieurs personnes, maintenez la touche Maj (`Shift`) enfoncée pour sélectionner leurs nœuds, puis cliquez sur **Add evidence**. Il suffit d’ajouter le fichier une fois. Vous pourrez ensuite vérifier son empreinte SHA-256 et prévisualiser les fichiers PNG, JPEG, GIF et PDF dans l’application.

**Compare cases** compare les nœuds selon leur type et leur libellé. Par exemple, `Mira` et `mira` correspondent si les deux sont des profils. Un identifiant et un profil de même nom restent deux entrées distinctes.

<details>
<summary>Raccourcis clavier, enregistrement automatique et historique</summary>

| Touches | Action |
| --- | --- |
| `Ctrl+L` | Verrouiller la fenêtre |
| `Ctrl+S` | Enregistrer |
| `Ctrl+Z`, `Ctrl+Y` | Annuler ou rétablir |
| `F` | Ajuster le graphe à la fenêtre |
| `+`, `-` | Agrandir ou réduire |
| `Delete`, `Backspace` | Supprimer la sélection |
| `Esc` | Quitter le mode de création de liens et désélectionner les éléments |

L’enregistrement automatique se déclenche 1,25 seconde après la dernière modification. Même si vous le désactivez, Link Graph enregistre le dossier avant tout export, ajout de pièce jointe ou changement de dossier.

Si deux modifications entrent en conflit, téléchargez le fichier JSON de récupération avant de recharger la page. Pour revenir à un état antérieur, ouvrez **Revision history** et cliquez sur **Restore**. Cette opération crée une nouvelle version et conserve les précédentes.

</details>

## Transférer ses dossiers sur un autre ordinateur

La version installée et la version portable partagent la même base de données. Si vous copiez seulement le répertoire de la version portable, vos dossiers d’enquête resteront sur l’ancien ordinateur.

Pour transférer un seul dossier, choisissez **Export → Encrypted case (.lgcase)** et définissez un mot de passe distinct pour l’archive. Le fichier contient l’état actuel du dossier, y compris les profils, les hypothèses et les pièces jointes actives. Sur l’autre ordinateur, cliquez sur **Import**. La copie démarre avec un nouvel historique et utilise le mot de passe de l’archive.

**Les exports ZIP et JSON sont en clair.** Le ZIP contient les pièces jointes. Le JSON inclut les photos de profil, mais omet le contenu des fichiers joints séparément. Dans les deux cas, l’import crée un dossier sans protection.

Pour sauvegarder toute la base, choisissez **Back up database → Encrypt entire database backup**. Le fichier `.lgbackup` contient tous les dossiers, leurs versions, les pièces jointes et les paramètres. Sélectionnez **Unpack .lgbackup**, saisissez le mot de passe de l’archive et enregistrez le fichier SQLite restauré à part. Les mots de passe propres à chaque dossier restent nécessaires. La base active reste intacte. La taille maximale est de 256 Mio pour chacun des deux formats chiffrés.

<details>
<summary>Emplacement et restauration de la base de données</summary>

Par défaut, la base se trouve dans `%LOCALAPPDATA%\LinkGraph\linkgraph-v2.sqlite3` sous Windows et dans `~/.local/share/LinkGraph/linkgraph-v2.sqlite3` sous Linux et macOS. Définissez `LINK_GRAPH_HOME` pour choisir un autre répertoire.

Au premier démarrage de la journée, si la base contient au moins un dossier, Link Graph enregistre une copie dans `backups`. Il conserve les sept dernières sauvegardes quotidiennes et toutes les sauvegardes manuelles. Supprimer un dossier laisse les sauvegardes antérieures intactes.

Pour restaurer une sauvegarde, fermez Link Graph et déplacez la base actuelle en lieu sûr. Copiez la sauvegarde dans le répertoire des données sous le nom `linkgraph-v2.sqlite3`.

</details>

## Rapports et limites

Cliquez sur le crayon à côté du nom du dossier pour ajouter une description et vos conclusions. Les titres et statuts des rapports PDF, DOCX, HTML et CSV suivent la langue de l’interface. Les données saisies conservent leur langue d’origine. Choisissez CSV pour un tableur, PNG pour une image ou GraphML pour ouvrir le graphe dans un autre éditeur.

Dans la fenêtre d’export, cochez **Hide personal data** pour conserver uniquement les nœuds numérotés et leurs liens. Avant de partager le résultat, vérifiez si la structure du graphe suffit à identifier le dossier.

Un dossier peut contenir jusqu’à 10 000 nœuds, 30 000 liens, 10 000 événements et 200 types personnalisés. Chaque pièce jointe ou document JSON est limité à 25 Mio. Pour les imports ZIP, la taille totale après décompression ne doit pas dépasser 256 Mio.

## Migrer depuis la version 1.0

Fermez l’ancienne application et copiez tout l’espace de travail, y compris `cases`, `evidence`, `project.json` et `link_graph.db`. Ouvrez PowerShell dans le répertoire du nouveau fichier `LinkGraph.exe` et indiquez le chemin de votre copie.

```powershell
.\LinkGraph.exe --migrate "C:\Projects\Link-Graph-v1"
```

L’outil de migration récupère les commentaires et les fichiers référencés par les nœuds. Il importe `project.json` dans un dossier distinct. Si vous relancez la commande avec le même chemin, les dossiers déjà importés sont ignorés.

Dans la version 1.0, les fichiers de même nom appartenant à des dossiers différents pouvaient s’écraser mutuellement. Après l’import, vérifiez les pièces jointes et consultez `%LOCALAPPDATA%\LinkGraph\migration.log`.

## Accès au réseau

Les recherches par identifiant ou adresse électronique sont envoyées à GitHub. Vous pouvez définir `GITHUB_TOKEN` si nécessaire. Les recherches de domaines utilisent le DNS. Lorsque vous demandez les métadonnées d’une page, Link Graph contacte le site indiqué.

La carte lit les frontières et les noms de villes dans des [fichiers locaux](static/atlas/LICENSES.txt). Vérifiez les pièces jointes et les commentaires avant de partager un dossier. [Politique de confidentialité](PRIVACY.md)

## Exécuter depuis les sources

[![Tests](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml/badge.svg?branch=desktop-v2)](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml)
[![Windows Desktop](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml/badge.svg?branch=desktop-v2)](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml)

```bash
git clone https://github.com/Liubomyr2006/Link-Graph.git
cd Link-Graph
```

Sous Windows avec Python 3.12 x64, lancez `Start.cmd` pour l’application de bureau ou `.\start.ps1 -Browser` pour la version web. Le script installe les dépendances.

Sous Linux et macOS, utilisez Python 3.12, 3.13 ou 3.14 pour exécuter la version web.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Ouvrez [127.0.0.1:8000](http://127.0.0.1:8000) dans votre navigateur. Le serveur ne demande aucune authentification globale. Laissez-le à l’écoute uniquement sur l’adresse de bouclage.

[Tests et compilation](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Historique des versions](CHANGELOG.md) · [Sécurité](SECURITY.md) · [MIT](LICENSE)

## Politique de signature du code

L’auteur de Link Graph, [Liubomyr2006](https://github.com/Liubomyr2006), examine les contributions externes et approuve manuellement chaque demande de signature. Le projet exige une authentification multifacteur sur GitHub et SignPath. La [procédure de signature](docs/SIGNING.md) concerne uniquement le programme d’installation Windows produit par GitHub Actions.

Link Graph a déposé une demande auprès de la SignPath Foundation. La version 2.0.0 et les distributions standard de la version 0.3.0 ne sont pas signées. Si la demande est acceptée, les versions signées porteront la mention suivante.

> Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).
