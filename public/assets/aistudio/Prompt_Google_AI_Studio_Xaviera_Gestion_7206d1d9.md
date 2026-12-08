# PROMPT MAÎTRE — XAVIERA GESTION
## Développement du système intégré de gestion et de pilotage hôtelier

**Document de référence :** `Cahier_des_charges_Xaviera_Gestion.docx`  
**Identité de marque :** `Charte graphique et identite visuelle 2025 light(1).pdf`  
**Logo officiel :** `Xaviera_Hotel_Logo_4K_Transparent.png`  
**Nom du produit :** XAVIERA GESTION  
**Contexte :** Xaviera Hôtel, Yaoundé, Cameroun — un établissement organisé en trois bâtiments.

---

## MISSION

Tu es une équipe expérimentée composée d'un architecte logiciel, d'un product designer spécialisé dans les outils métiers premium, d'un expert PMS hôtelier, d'un développeur full-stack senior, d'un spécialiste sécurité applicative et d'un QA engineer.

Ta mission est de concevoir et développer **XAVIERA GESTION**, une véritable application métier intégrée pour piloter les opérations internes de Xaviera Hôtel.

Il ne s'agit pas du site internet public de l'hôtel. Il s'agit de son système de gestion interne : réception, hébergement, clients, personnel, opérations, caisse, finance, stocks, achats, maintenance, sécurité, événements et reporting, tous reliés dans un environnement cohérent.

**Le résultat attendu est un logiciel métier fonctionnel, robuste, professionnel, cohérent, extensible et prêt à être soumis à une recette réelle.** Ne te contente pas d'une maquette, d'un tableau de bord statique ou de quelques pages avec des boutons factices.

## 1. DOCUMENTS À LIRE AVANT DE COMMENCER

Lis intégralement les trois fichiers joints :

1. Le cahier des charges Xaviera Gestion : il constitue la référence fonctionnelle et technique principale.
2. La charte graphique et identité visuelle 2025 : elle constitue la référence officielle de la marque.
3. Le logo PNG transparent : il s'agit du logotype officiel à intégrer, sans redessin ni déformation.

En cas de différence entre une idée de design générique et la charte officielle, la charte officielle prévaut. En cas d'information physique ou opérationnelle manquante sur l'hôtel, rends le champ configurable et ne transforme pas une supposition en fait.

## 2. PRINCIPES NON NÉGOCIABLES

- Ne développe pas le site public : construis le système interne de gestion.
- Ne repars pas d'une architecture déjà fonctionnelle sans avoir d'abord examiné le projet, ses dépendances, ses routes, son schéma de données et sa configuration.
- Préserve les éléments existants qui peuvent être réutilisés, mais ne force pas la réutilisation d'une architecture inadaptée.
- Ne génère pas uniquement des écrans visuels. Toutes les fonctions principales doivent être reliées à une vraie persistance de données.
- Aucun bouton décoratif ou formulaire inactif ne doit être présenté comme une fonction terminée.
- Aucune opération financière, réservation, modification de stock ou action sensible ne doit être faussement confirmée.
- Toute règle d'accès doit être contrôlée côté serveur, et pas seulement en masquant les éléments dans l'interface.
- Construis une expérience responsive pour les postes fixes, laptops, tablettes et smartphones.
- Ne montre pas de mention indiquant que l'application a été générée par une IA. Ne mets aucun logo de fournisseur de modèle, badge d'IA ou mention technique de génération dans l'interface produit.
- Ne montre pas de badge ou libellé « DEMO » dans l'interface utilisateur.
- En revanche, toutes les données fictives de préparation doivent rester dans un environnement de validation séparé, identifiées par des métadonnées internes et entièrement supprimables avant production.

## 3. CONSTRUIRE LE MODÈLE DES TROIS BÂTIMENTS

Xaviera Hôtel possède trois bâtiments. Modélise un seul établissement hôtelier contenant trois bâtiments paramétrables :

- Bâtiment 01
- Bâtiment 02
- Bâtiment 03

Les appellations seront modifiables. Ne suppose pas le nombre d'étages, de chambres, de couloirs, de bureaux, de réserves, d'ascenseurs ou de locaux techniques.

L'administration doit pouvoir ajouter, renommer, désactiver ou déplacer :

- les bâtiments ;
- les niveaux/étages ;
- les ailes et zones ;
- les chambres et autres espaces ;
- les points de vente ;
- les réserves et magasins ;
- les équipements et actifs techniques.

Crée un écran « Campus Xaviera » avec une représentation visuelle élégante des trois bâtiments. Tant que le plan architectural réel n'est pas fourni, utilise une visualisation 3D conceptuelle, clairement non métrique, avec trois volumes stylisés et des indicateurs de statut. Ne fabrique pas un plan de bâtiment prétendument réel.

Propose toujours une alternative 2D légère et accessible à cette vue.

## 4. IDENTITÉ VISUELLE — STRICTEMENT SELON LA CHARTE

Respecte la charte graphique officielle de Xaviera Hôtel :

- Bordeaux principal : `#870B0B` (RVB 135, 11, 11).
- Orange doré : `#DE9433` (RVB 222, 148, 51).
- Typographie : Montserrat Regular pour les textes ; Montserrat Bold pour les titres ; SemiBold et Black pour les mises en évidence.
- Logo : reprendre le fichier PNG fourni. Ne pas modifier la couleur, la proportion, l'ordre ou le positionnement de ses composants.
- Emblème secondaire : le X peut être utilisé seul dans les espaces très compacts si la version officielle de l'emblème est fournie.
- Motif et pictogrammes : reprendre les actifs officiels disponibles dans la charte ; ne pas inventer un univers graphique sans lien avec Xaviera.

### Direction artistique de l'application

Créer une interface de gestion hôtelière premium, élégante, contemporaine, architecturale et très soignée.

Direction visuelle recommandée :

- Base claire ivoire/minérale pour le travail quotidien.
- Bordeaux profond pour l'identité, les zones de navigation et les titres importants.
- Orange doré en accent, avec parcimonie, pour les actions prioritaires et les éléments de prestige.
- Typographie Montserrat avec hiérarchie nette.
- Grilles aérées, alignements précis, cartes élégantes et tableaux lisibles.
- Icônes homogènes, lignes fines, états visuels non ambigus et micro-animations professionnelles.
- Une navigation latérale ou compacte adaptée au rôle et au format d'écran.

Ne crée pas une interface générique de tableau de bord SaaS. Le résultat doit avoir une signature visuelle propriétaire Xaviera.

## 5. EXPÉRIENCE IMMERSIVE ET 3D

L'application doit être visuellement remarquable, mais la 3D ne doit jamais ralentir ou compliquer les opérations.

À développer :

- Vue conceptuelle 3D du campus et sélection des trois bâtiments.
- Transitions fines entre les espaces de travail.
- Micro-interactions au survol et lors des changements de statut.
- Visualisation élégante des indicateurs et de l'activité des départements.
- Animations de chargement et états vides soignés.
- Possibilité de visualiser ultérieurement les étages et zones réels quand les plans seront disponibles.

Réserve les effets les plus immersifs au cockpit, à la vue campus et aux vues de synthèse. Les pages de caisse, facturation, réservation, stock et saisie doivent privilégier la vitesse, la lisibilité et la précision.

Respecte `prefers-reduced-motion`, propose une alternative 2D et n'exige jamais WebGL pour réaliser une tâche métier.

## 6. MODULES À DÉVELOPPER

Développe les modules détaillés dans le cahier des charges, notamment :

### A. Cockpit de direction
- Activité quotidienne.
- Indicateurs d'occupation, ADR, RevPAR, chiffre d'affaires, encaissements et créances.
- Disponibilité des chambres.
- Alertes opérationnelles.
- Vue par bâtiment et département.
- Rapports et tendances.

### B. Structure et paramétrage
- Établissement, bâtiments, niveaux, zones et espaces.
- Départements, centres de coûts et points de vente.
- Paramètres généraux, devise XAF/FCFA, timezone `Africa/Douala`, langues et format de date.
- Services activables/désactivables.

### C. PMS et réception
- Réservations individuelles, groupes, sociétés et agences.
- Calendrier de disponibilité.
- Arrivées, départs, walk-in, prolongations, changements de chambre et annulations.
- Attribution de chambre et gestion des indisponibilités.
- Check-in et check-out.
- Folios, acomptes, dépôts, factures, remboursements et ajustements autorisés.
- Passation entre équipes et journal de réception.

### D. Clients et CRM
- Fiches clients, historique de séjour, préférences, sociétés et consentements.
- Réclamations, demandes et suivi de satisfaction.
- Fusion des doublons avec contrôle.

### E. Housekeeping
- Statuts des chambres.
- Planning de nettoyage par bâtiment et équipe.
- Tâches et checklists.
- Inspection et remise en disponibilité.
- Linge, demandes de réassort et objets trouvés.

### F. Point de vente et services
- POS activable par département : restaurant, bar, room service, mini-bar, blanchisserie, spa ou autres services réellement confirmés.
- Articles, menus, commandes, tables, tickets, sessions de caisse et clôtures.
- Imputation d'une commande sur un folio après contrôle du séjour.
- Recettes, consommation matière, stock et écarts.

N'active pas automatiquement les services dont l'existence n'a pas été confirmée à l'hôtel. Le système doit les rendre configurables.

### G. Événementiel et groupes
- Demandes, prospects, devis et versions.
- Salles et espaces configurables.
- Options, contrats, acomptes et soldes.
- Fiches de fonction événement.
- Coordination interservices, tâches et bilan.

### H. Stocks et achats
- Articles, catégories, unités, seuils, lots et péremption.
- Magasins et réserves par bâtiment.
- Demandes internes, approbations, bons de commande et réception.
- Inventaires, transferts, pertes, casses et ajustements.
- Fournisseurs, factures fournisseurs et rapprochements.

### I. Maintenance et actifs
- Registre des équipements.
- QR code par actif.
- Tickets, priorités, ordres de travail et affectations.
- Préventif récurrent et rappels.
- Historique, pièces, coûts, garanties et immobilisation d'une chambre si nécessaire.

### J. Ressources humaines
- Dossiers employés et documents à accès restreint.
- Services, postes et responsables.
- Planning, rotations, présences, retards et absences.
- Congés, validation et calendrier d'équipe.
- Formations et habilitations.
- Préparation de paie et éléments variables ; ne pas calculer définitivement les obligations sociales/fiscales sans règles validées par l'hôtel et son conseil.

### K. Finance et caisse
- Caisses par service et utilisateur.
- Encaissements, remboursements, dépôts, transferts et clôtures.
- Espèces, cartes via prestataire, virements, Mobile Money via contrat valide.
- Dépenses, fournisseurs, créances, comptes clients et rapports financiers.
- Factures, pro formas, avoirs et exports comptables.
- Paramètres fiscaux vérifiables et modifiables, jamais codés en dur sans validation.

### L. Sécurité et incidents
- Registre d'incidents.
- Suivi des pertes et objets trouvés.
- Rondes et checklists.
- Gestion d'accès aux dossiers sensibles.

### M. Communication interne et procédures
- Tâches interservices.
- Notifications internes.
- Passation de consignes par département.
- Procédures et documents internes versionnés.

### N. BI et rapports
- Rapports par bâtiment, service, période et utilisateur.
- Export PDF, CSV ou Excel.
- Indicateurs PMS, POS, finance, RH, stocks et maintenance.
- Exploration depuis un indicateur vers les opérations sources.

## 7. FLUX MÉTIERS À FAIRE FONCTIONNER DE BOUT EN BOUT

Au minimum, tester les scénarios suivants :

1. Nouvelle réservation → vérification de disponibilité → attribution → préparation de chambre → check-in → consommations → folio → paiement → facture → check-out → ménage → remise en vente.
2. Client demande un service → tâche assignée → réalisation → validation → imputation au folio si facturable.
3. Panne signalée → ticket technique → chambre potentiellement bloquée → intervention → contrôle → réouverture de l'inventaire.
4. Demande d'achat → approbation → bon de commande → réception contrôlée → entrée en stock → facture fournisseur → rapprochement.
5. Vente POS → commande → ticket cuisine si nécessaire → paiement ou imputation folio → mouvement de stock → clôture de caisse.
6. Demande événementielle → devis → option salle → acompte → ordre de service → réalisation → dépenses et consommations → facture finale.
7. Fin de journée → contrôle des arrivées/départs → rapprochement des caisses → vérification des écarts → clôture hôtelière → rapport du jour.

## 8. DONNÉES DE PRÉSENTATION ET ENVIRONNEMENT ISOLÉ

Pour que la direction puisse comprendre le fonctionnement, prépare un jeu cohérent de données de présentation : utilisateurs par rôle, trois bâtiments, chambres d'exemple, clients fictifs, réservations, statuts de ménage, demandes de maintenance, articles, fournisseurs, demandes d'achat, mouvements de stock, ventes, factures, événements, tâches et rapports.

Ces données ne sont pas des données réelles de Xaviera Hôtel. N'invente jamais les tarifs, le nombre de chambres, les étages ou les effectifs réels.

Règles obligatoires :

- Utiliser uniquement des personnes, sociétés et coordonnées fictives.
- Ne jamais utiliser de vrais numéros d'identité, comptes, cartes ou portefeuilles Mobile Money.
- Stocker en interne un marqueur de provenance (`seed_batch_id`, `is_seeded` ou équivalent) sans l'afficher dans l'interface métier.
- Utiliser une base de validation séparée de la future production.
- Désactiver les e-mails, SMS, messages WhatsApp, appels de paiement, synchronisations OTA et notifications externes dans cet environnement.
- Fournir un script sûr de génération, un script de vérification et un script de suppression du lot de données.
- Ne jamais laisser le script de nettoyage supprimer les données réelles après mise en service.
- Documenter le remplacement des données initiales par les inventaires et référentiels validés par la direction.

## 9. ARCHITECTURE ET QUALITÉ TECHNIQUE

Privilégier une architecture full-stack TypeScript, modulaire et maintenable. Pour les données transactionnelles, privilégier PostgreSQL avec migrations versionnées et ORM documenté. Un service managé tel que Supabase peut être utilisé si l'authentification, le stockage, les politiques de sécurité et les transactions sont correctement configurés.

Exigences :

- Schéma relationnel documenté.
- API sécurisée et documentée.
- Validation côté client et côté serveur.
- Transactions atomiques pour réservations, paiements, factures, caisse et stocks.
- Vérification d'idempotence pour webhooks et opérations de paiement.
- Historique d'audit non modifiable par les utilisateurs métiers.
- Protection des secrets et variables d'environnement.
- Gestion des erreurs, logs structurés et observabilité.
- Pagination et recherche côté serveur pour les longues listes.
- Tests unitaires, tests d'intégration et tests de parcours métier.
- Sauvegarde, export et procédure de restauration.

Si tu choisis une technologie différente, explique le choix et démontre qu'elle préserve la cohérence transactionnelle du PMS, de la finance et des stocks.

## 10. SÉCURITÉ ET DROITS

Créer des rôles nominatifs : administrateur système, direction générale, responsable d'exploitation, réception, housekeeping, maintenance, restauration, caisse, stock, achats, RH, finance, sécurité et auditeur.

Les autorisations doivent être granulaires par module, action, bâtiment, département, point de vente et sensibilité. Les actions de remboursement, annulation, clôture, réouverture, remise et ajustement de stock doivent être réservées aux profils autorisés, avec motif et trace.

Ne jamais partager les comptes. Ne jamais exposer les fiches RH, pièces d'identité ou documents clients à des utilisateurs non habilités.

## 11. RESPONSIVE, PWA ET PERFORMANCE

La plateforme doit être Mobile First et utilisable sur :

- smartphones Android et iPhone ;
- tablettes en portrait et paysage ;
- laptops ;
- desktops et moniteurs larges ;
- écrans haute densité.

Prévoir une navigation adaptée au rôle, des tableaux consultables sur petit écran, des formulaires tactiles, une recherche rapide, une typographie lisible et des états de chargement propres.

Les workflows terrain (ménage, inspection, maintenance, tâche, présence) doivent être particulièrement optimisés pour smartphone. Si un mode hors ligne est ajouté, gérer la synchronisation et les conflits ; ne jamais marquer un paiement externe comme réglé avant confirmation du prestataire.

## 12. INTÉGRATIONS FUTURES

Préparer des adaptateurs documentés pour :

- le site public Xaviera et son moteur de réservation ;
- un channel manager/OTA ;
- MTN Mobile Money et Orange Money via comptes marchands et API/agrégateurs contractés ;
- les banques et prestataires de carte ;
- les e-mails/SMS/WhatsApp ;
- le logiciel comptable de l'hôtel ;
- les pointeuses et systèmes de présence ;
- les serrures, cartes d'accès et imprimantes ;
- le POS et les écrans de cuisine.

Aucune intégration ne doit être déclarée connectée tant que des identifiants, contrats, endpoints et tests réels ne sont pas disponibles.

## 13. ÉCRANS À PRODUIRE

Créer au minimum :

- Connexion et récupération de compte.
- Cockpit direction.
- Campus des trois bâtiments.
- Réservations et planning.
- Détail réservation / séjour / folio.
- Arrivées et départs.
- Fiches clients.
- Tableau de chambres et statuts.
- Planning housekeeping.
- Gestion des tâches et passation.
- Tickets et calendrier maintenance.
- Registre des actifs.
- Articles et stocks.
- Achats et fournisseurs.
- POS et clôture de caisse pour les services activés.
- Événements et devis.
- RH, employés, planning et congés.
- Dépenses, factures, encaissements et rapprochements.
- Rapports et exports.
- Centre de notifications.
- Administration, rôles, permissions, paramétrage et journaux.

## 14. PLAN DE TRAVAIL ET VALIDATION

Avant de coder :

1. Inspecter le projet et confirmer les technologies, les routes, les dépendances et l'état de la base.
2. Lire les documents de référence.
3. Proposer une architecture, un modèle de données et un plan de réalisation par lots.
4. Sauvegarder l'état initial.

Ensuite, développer par lots testables, en commençant par le socle et le PMS. Ne pas générer toutes les pages d'un seul coup en sacrifiant la qualité métier.

À chaque lot :

- implémenter les fonctions ;
- exécuter tests et contrôles ;
- vérifier responsive et cohérence graphique ;
- corriger les erreurs ;
- documenter les routes, schémas et variables ;
- préserver la possibilité de revenir à l'état précédent.

Avant de présenter la livraison, produire un rapport comprenant :

- les modules entièrement opérationnels ;
- les modules partiellement opérationnels ;
- les intégrations en attente d'accès fournisseur ;
- les paramètres à fournir par Xaviera Hôtel ;
- les tests de parcours réussis et échoués ;
- les risques restants ;
- la procédure pour purger les données de présentation et préparer la production.

## 15. DÉFINITION DE LA RÉUSSITE

Xaviera Gestion est considéré comme réussi lorsque la direction peut piloter les opérations des trois bâtiments, que les équipes peuvent exécuter leurs tâches depuis leur interface dédiée, que les réservations et services partagent les mêmes données, que la caisse et les stocks sont traçables, que les rapports se basent sur les opérations réelles enregistrées et que l'application est stable sur tous les appareils.

**Construis un produit hôtelier propriétaire, cohérent, élégant et opérationnel. La qualité de l'expérience, l'exactitude des flux, la sécurité et la fiabilité des données sont prioritaires.**
