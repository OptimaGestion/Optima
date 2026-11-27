# Optima

Application tablette pour la cuisine des restaurants : saisie des pertes (vides et complètes) avec export Excel envoyé par mail à chaque clôture (Open, Close, Nuit), et traçabilité des DLC.

- Fonctionne hors ligne une fois installée (application web installable).
- Accès protégé : code d'activation par tablette, puis compte admin et compte restaurant.
- Les listes de produits et les prix sont chiffrés (`data.enc.json`) : illisibles sans le code d'activation.
- `apps-script/Code.gs` : script Google qui envoie les fichiers Excel depuis le Gmail d'Optima (le jeton n'est pas publié ici).

Adresse de l'application : https://optimagestion.github.io/Optima/
