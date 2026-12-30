import {
  Clapperboard, FolderKanban, HelpCircle, Inbox, Keyboard, ListChecks, MessagesSquare, Rocket, ShieldCheck,
} from 'lucide-react';
import { K, type HelpArticle } from './help-kbd';


/** French edition of the help guides. Same slugs and order as the English ones. */
export const HELP_FR: HelpArticle[] = [
  {
    slug: 'getting-started', title: 'Bien démarrer', icon: Rocket, summary: 'Se connecter, choisir son mot de passe et son profil, installer l’app.',
    sections: [
      { h: 'Votre première connexion', body: <p>Cliquez sur <b>Continuer avec Google</b>. Une fois approuvé par un administrateur, reconnectez-vous et remplissez votre profil. Ou votre responsable de studio crée votre compte et vous donne un <b>mot de passe temporaire</b>. À la première connexion, le hub vous demande de choisir le vôtre. Personne — admins compris — ne peut jamais le voir.</p> },
      { h: 'Configurer votre profil', body: <p>Ouvrez les <b>Réglages</b> (cliquez sur votre nom en bas à gauche) pour ajouter une photo, votre poste et une courte bio. Votre profil <code>/u/votre-nom</code> sert aussi de <b>portfolio</b> : tout ce que vous livrez y apparaît automatiquement.</p> },
      { h: 'L’installer comme une app', body: <p>Sur iPhone : ouvrez le hub dans Safari → Partager → <b>Sur l’écran d’accueil</b>. Sur Android/Chrome : menu → <b>Installer l’application</b>. Sur Mac dans Chrome : l’icône d’installation dans la barre d’adresse.</p> },
      { h: 'Clair ou sombre', body: <p>Cliquez sur votre nom en bas à gauche pour changer, ou ouvrez Réglages → Apparence et choisissez <b>Comme mon appareil</b>.</p> },
      { h: 'Langue', body: <p>Ouvrez <b>Réglages → Langue</b> et choisissez English ou Français. Ce choix ne concerne que vous et reste mémorisé sur cet appareil.</p> },
      { h: 'Mot de passe oublié ?', body: <p>Sur la page de connexion, cliquez sur <b>Mot de passe oublié ?</b> et saisissez votre e-mail — vous recevez un lien valable 1 heure. Votre responsable peut aussi vous définir un nouveau mot de passe temporaire.</p> },
    ],
  },
  {
    slug: 'deliveries', title: 'Publier une livraison', icon: Clapperboard, summary: 'Partagez montages et rushes — fini les liens Drive dans le groupe.',
    sections: [
      { h: 'Nouvelle livraison', body: <p>Appuyez sur <K>D</K> ou sur <b>Nouveau → Livraison</b> et déposez vos fichiers. Le hub propose le titre et le projet ; modifiez-les si besoin. Le post apparaît <b>immédiatement</b> dans le fil pendant que les fichiers s’importent en arrière-plan.</p> },
      { h: 'Versions', body: <p>Publiez à nouveau avec le <b>même titre sur le même projet</b> et le hub numérote automatiquement : v2, v3… Les relecteurs peuvent comparer les versions côte à côte.</p> },
      { h: 'Gros fichiers et Wi-Fi instable', body: <p>Les imports partent par morceaux de 8 Mo. Si la connexion coupe, le panneau en bas à droite réessaie et <b>reprend là où il s’était arrêté</b>. Gardez l’onglet ouvert jusqu’à « terminé » — vous pouvez continuer à travailler.</p> },
      { h: 'Où vont les fichiers ?', body: <p>Chaque fichier est stocké une seule fois, à un endroit prévisible. Avec Google Drive connecté : <code>Projets / Studio — Projet / Votre nom /</code>. Utilisez « Dossier Drive » sur un post ou un projet pour l’ouvrir.</p> },
    ],
  },
  {
    slug: 'review', title: 'Relire des vidéos', icon: Clapperboard, summary: 'Notes calées à la seconde, validations et comparaison de versions.',
    sections: [
      { h: 'Ouvrir la page de revue', body: <p>Cliquez sur une livraison pour l’ouvrir. La vidéo se lit avec une timeline en dessous.</p> },
      { h: 'Notes horodatées', body: <p>Mettez en pause là où il faut corriger et écrivez dans la zone Notes — la note est épinglée à ce moment (un point sur la timeline). Cliquez sur un point ou un timecode pour y aller. Marquez les notes comme faites une fois corrigées : leur repère change de couleur.</p> },
      { h: 'Comparer les versions', body: <p>S’il y a plusieurs versions, ouvrez le menu des versions et choisissez <b>Comparer les versions</b> pour lire deux montages côte à côte — lecture, pause et défilement synchronisés.</p> },
      { h: 'Valider ou demander des modifications', body: <p>Les admins valident ou demandent des modifications ; l’auteur est prévenu instantanément.</p> },
    ],
  },
  {
    slug: 'chat', title: 'Chat, notes vocales et appels', icon: MessagesSquare, summary: 'Canaux, chats de projet, messages privés, fichiers et appels.',
    sections: [
      { h: 'Où discuter', body: <ul className="list-disc space-y-1 pl-5"><li><b>#general</b> et les autres canaux — tout le studio.</li><li><b>Chats de projet</b> — un par projet, l’équipe du projet y est ajoutée automatiquement. Les livraisons du projet y apparaissent aussi.</li><li><b>Messages privés</b> — en tête-à-tête ou petits groupes. Appuyez sur <K>M</K>.</li></ul> },
      { h: 'Messages', body: <p><K>Entrée</K> envoie, <K>Maj</K>+<K>Entrée</K> crée une nouvelle ligne. Tapez <code>@nom</code> pour mentionner quelqu’un (il est notifié) ou <code>@channel</code> pour tout le monde. <code>**gras**</code> et <code>`code`</code> fonctionnent. Appuyez sur <K>↑</K> dans une zone vide pour modifier votre dernier message.</p> },
      { h: 'Photos, vidéos et fichiers', body: <p>Collez une capture, glissez des fichiers sur la conversation ou utilisez le trombone. Tout ce qui est partagé est listé dans le panneau <b>Fichiers</b> de la conversation.</p> },
      { h: 'Notes vocales', body: <p>Cliquez sur le micro, parlez, puis <b>Envoyer</b> (ou Annuler). Votre navigateur demande l’accès au micro la première fois.</p> },
      { h: 'Fils, réactions et épingles', body: <p>Survolez un message pour réagir, répondre dans un fil (le canal reste lisible) ou l’épingler (briefs, adresses, liens). Les messages épinglés sont dans les détails de la conversation.</p> },
      { h: 'Appels audio et vidéo', body: <p>Utilisez l’icône téléphone ou caméra dans n’importe quelle conversation. Jusqu’à 8 personnes, avec micro coupé, caméra et partage d’écran. Les autres voient « N en appel · Rejoindre » dans l’en-tête. Les appels passent de navigateur à navigateur (WebRTC).</p> },
    ],
  },
  {
    slug: 'tasks', title: 'Tâches', icon: ListChecks, summary: 'Qui tourne, monte et livre quoi — et pour quand.',
    sections: [
      { h: 'Créer une tâche', body: <p>Appuyez sur <K>C</K> n’importe où. Donnez un titre, un projet, une personne assignée, une priorité et une échéance. Chaque tâche reçoit un identifiant comme <code>PUM-12</code>.</p> },
      { h: 'Statuts', body: <p>Backlog → À faire → En cours → En revue → Terminé (ou Annulé). Cliquez sur l’icône de statut pour le changer, ou glissez les cartes entre les colonnes en vue tableau.</p> },
      { h: 'Les miennes, demandées, tout le monde', body: <p>Trois onglets : vos tâches, celles que vous avez demandées, et toutes. En liste ou en tableau. Vos tâches ouvertes sont aussi sur <b>Aujourd’hui</b>.</p> },
      { h: 'Livrer une tâche', body: <p>Quand le travail est prêt, cliquez sur <b>Terminer</b> : livrez vos fichiers pour revue, ou marquez simplement la tâche comme faite.</p> },
    ],
  },
  {
    slug: 'projects', title: 'Projets, fichiers et calendrier', icon: FolderKanban, summary: 'Où vit le travail : timelines de projet, vos fichiers, échéances.',
    sections: [
      { h: 'Projets', body: <p>Chaque projet a une timeline de livraisons, un tableau de tâches, tous ses fichiers, le brief, l’équipe et son dossier Drive. Changez le statut (Actif, En revue, Livré, Archivé) depuis la page du projet.</p> },
      { h: 'Projets privés', body: <p>À la création d’un projet, choisissez <b>Seulement pour moi</b> pour le garder pour vous : personne d’autre ne le voit, admins compris. Appuyez sur <b>Publier pour l’équipe</b> sur sa page quand il est prêt. Tout le monde reçoit alors une notification, et il ne peut plus redevenir privé.</p> },
      { h: 'Mes fichiers', body: <p>Votre espace perso pour rushes, photos et documents. Créez des dossiers, importez, renommez, supprimez. Les admins peuvent consulter (sans modifier) les fichiers de chacun.</p> },
      { h: 'Partager un fichier ou un dossier', body: <p>Ouvrez son menu et choisissez <b>Partager</b>. Ajoutez des personnes par e-mail — chacune a son propre lien — ou activez <b>Toute personne ayant le lien</b> pour obtenir un lien à envoyer à n’importe quel client. Elles peuvent voir et télécharger sans compte. Retirez une personne ou désactivez le lien : il cesse aussitôt de fonctionner.</p> },
      { h: 'Calendrier', body: <p>Vue mensuelle des échéances de tâches et de projets. Cochez « Seulement mes tâches » pour vous concentrer.</p> },
    ],
  },
  {
    slug: 'inbox', title: 'Notifications', icon: Inbox, summary: 'Tout ce qui a besoin de vous, derrière la cloche en haut à droite.',
    sections: [
      { h: 'Ce qui arrive dans la boîte', body: <p>Validations et demandes de modifications, nouveaux projets publiés pour l’équipe, livraisons, commentaires et réactions sur votre travail, tâches assignées et changements de statut, ajout à un projet. Les messages et appels ne sont pas dans cette liste : ils arrivent directement sur vos appareils.</p> },
      { h: 'La traiter', body: <p>Un clic ouvre l’élément. Passez sur <b>Non lues</b> pour ne voir que les nouveautés, puis <b>Tout marquer comme lu</b> quand vous avez fini. Les nouveautés s’affichent aussi en notification pendant que vous travaillez.</p> },
      { h: 'Points rouges', body: <p>Un point rouge signale une nouveauté à cet endroit. Il disparaît dès que vous ouvrez la page. Quand vous revenez sur le hub, un petit message sous la cloche résume ce que vous avez manqué.</p> },
      { h: 'Sur votre téléphone', body: <p>Ouvrez <b>Paramètres</b> et activez <b>Notifications sur cet appareil</b>. Sur iPhone, ajoutez d’abord le hub à l’écran d’accueil depuis le menu Partager de Safari, puis ouvrez-le depuis là. Chaque nouveau message de vos conversations s’affiche alors aussitôt ; mettez une conversation en sourdine pour ne plus l’entendre. La déconnexion désactive les notifications sur cet appareil.</p> },
    ],
  },
  {
    slug: 'shortcuts', title: 'Raccourcis clavier', icon: Keyboard, summary: 'Naviguez sans la souris.',
    sections: [{ h: 'Tous les raccourcis', body: <p>Appuyez sur <K>?</K> n’importe où pour voir la liste complète. Les plus utiles : <K>⌘</K>+<K>K</K> recherche, <K>C</K> nouvelle tâche, <K>D</K> nouvelle livraison, <K>M</K> nouveau message, <K>G</K> puis <K>C</K> chat, <K>G</K> puis <K>I</K> boîte de réception.</p> }],
  },
  {
    slug: 'admins', title: 'Pour les admins', icon: ShieldCheck, summary: 'Personnes, accès, vue d’ensemble et journal d’activité.',
    sections: [
      { h: 'Membres', body: <p>Plus → Gérer le studio → Personnes → <b>Ajouter un membre</b>. Partagez le mot de passe temporaire en privé ; la personne choisit le sien à la première connexion. Vous pouvez changer les rôles, désactiver un compte ou définir un nouveau mot de passe temporaire — vous ne pouvez jamais voir son mot de passe.</p> },
      { h: 'Vue d’ensemble', body: <p>Livraisons et vidéos par personne aujourd’hui, tendance sur 14 jours, éléments en attente de revue et stockage utilisé.</p> },
      { h: 'Fichiers et activité', body: <p>Ouvrez les fichiers de n’importe qui (lecture seule) depuis son profil. L’onglet Activité enregistre imports, livraisons, suppressions et connexions.</p> },
      { h: 'Confidentialité', body: <p>Les messages privés restent entre leurs membres — les admins ne les voient pas. Les canaux publics et chats de projet sont visibles par le studio.</p> },
    ],
  },
  {
    slug: 'faq', title: 'Dépannage', icon: HelpCircle, summary: 'Solutions rapides aux problèmes courants.',
    sections: [
      { h: 'La page ne s’ouvre pas dans Chrome', body: <p>Allez sur <code>chrome://net-internals/#hsts</code>, supprimez la règle de domaine pour <code>localhost</code>, puis rouvrez <code>http://localhost:3000</code> (ou utilisez <code>http://127.0.0.1:3000</code>).</p> },
      { h: 'Mon micro/ma caméra ne marche pas', body: <p>Cliquez sur l’icône cadenas/caméra dans la barre d’adresse et autorisez le Micro (et la Caméra). Les appels et notes vocales en ont besoin.</p> },
      { h: 'Un import est bloqué', body: <p>Regardez le panneau en bas à droite. Les fichiers en échec ont un bouton Réessayer. Les très gros fichiers continuent en arrière-plan tant que l’onglet reste ouvert.</p> },
      { h: 'Je ne trouve pas un fichier', body: <p>Appuyez sur <K>⌘</K>+<K>K</K> et tapez une partie du nom — la recherche couvre projets, livraisons, personnes et fichiers.</p> },
    ],
  },
];
