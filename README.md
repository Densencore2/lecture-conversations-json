# Lecteur de conversations JSON pour Obsidian

Renomme `conversation.json` en `conversation.chatlog`, puis ouvre ce fichier depuis l’explorateur de ton coffre. Le plugin déclare `.chatlog` comme type de fichier Obsidian et affiche la conversation dans son onglet de lecture. Le renommage conserve le contenu JSON et le titre de la conversation. [Déclaration d’une extension de fichier dans Obsidian](https://docs.obsidian.md/Reference/TypeScript+API/Plugin/registerExtensions)

Tu peux aussi faire un clic droit sur un export `.json` dans le coffre et choisir **Renommer en .chatlog** ou **Lire comme conversation**. Le lecteur garde les messages, les rôles, les heures, les modèles, le Markdown, les tableaux, le code et les formules. Il propose un sommaire, une recherche et un bouton de copie par message.

## Installer le plugin

Sur Windows ou iPhone, ouvre **Réglages → Modules complémentaires communautaires → Parcourir** pour chercher **Lecteur de conversations JSON** dans le catalogue. Sélectionne **Installer**, puis **Activer**.

Pour une installation manuelle, télécharge `main.js`, `manifest.json` et `styles.css` depuis une release GitHub, puis place-les dans `.obsidian/plugins/lecture-conversations-json` dans ton coffre.

Sous Windows, le script PowerShell accepte le nom enregistré dans Obsidian ou le chemin complet du coffre. Exécute la compilation ci-dessous avant de lancer le script depuis un clone.

~~~powershell
.\Installer.ps1 -Coffre 'Nom du coffre'
~~~

Recharge Obsidian, puis active **Lecteur de conversations JSON** dans les modules complémentaires communautaires du coffre choisi.

## Compatibilité

Le plugin lit le format JSON de ChatGPT Exporter, vérifié avec la version 6.18.0. Il utilise notamment `metadata.title`, `messages[].say`, les rôles, les heures et les modèles inclus par l’exporteur. Les JSON d’historique ChatGPT à plusieurs conversations affichent un sélecteur. Les exports en graphe ouvrent la branche active. Décompresse au préalable les exports qui se présentent sous forme de ZIP. [Guide d’export ChatGPT Exporter](https://www.chatgptexporter.com/en/docs/quick-start)

La lecture se fait hors ligne dans le coffre, sans compte ni télémétrie. Les images distantes apparaissent sous forme de légende et les pièces jointes représentées par des références sont signalées. Le bouton **Copier** écrit le texte du message dans le presse-papiers à la demande.

## Exemple et sources

Place [le fichier d’exemple synthétique](tests/export-exemple.chatlog) dans ton coffre pour essayer l’ouverture native. [Aperçu de l’interface](apercu.png)

Le code du lecteur est dans `src` et est distribué sous [licence MIT](LICENSE). Les avis de licence des bibliothèques intégrées figurent dans `main.js` et `LICENCES.txt`. Pour reconstruire avec Node 22 ou plus récent, lance `npm ci`, `npm run build`, puis `npm test`.
