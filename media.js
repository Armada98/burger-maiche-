/* =====================================================
   LE BURGER MAÎCHE — media.js
   Toutes les vidéos et photos du site au même endroit.
   Sources : Pexels (licence libre, usage commercial OK).

   👉 POUR METTRE VOS PROPRES MÉDIAS :
      remplacez simplement l'adresse par un fichier local,
      ex. 'videos/tacos.mp4' ou 'photos/burger.jpg',
      déposé à côté de index.html.
   ===================================================== */

/* --- Séquence vidéo du hero (défile en boucle) --- */
const HERO_CLIPS = [
  {
    src  : 'https://videos.pexels.com/video-files/8448181/8448181-hd_1920_1080_24fps.mp4',
    alt  : 'https://videos.pexels.com/video-files/8448181/8448181-uhd_2560_1440_24fps.mp4',
    kicker:'En cuisine',
    title:'Le tacos<br><span>monté sous vos yeux</span>',
    sub  : 'Viandes grillées minute, sauces maison, gratinage offert.'
  },
  {
    src  : 'https://videos.pexels.com/video-files/34556296/14641986_1920_1080_24fps.mp4',
    alt  : '',
    kicker:'Sur la plancha',
    title:'Le cheddar fond<br><span>sur le steak</span>',
    sub  : 'Steak 180 g saisi à la commande, jamais réchauffé.'
  },
  {
    src  : 'https://videos.pexels.com/video-files/5528189/5528189-hd_1920_1080_25fps.mp4',
    alt  : '',
    kicker:'La broche',
    title:'Le kebab<br><span>tranché à la minute</span>',
    sub  : 'Viande marinée sur place, découpée devant vous.'
  },
  {
    src  : 'https://videos.pexels.com/video-files/3135954/3135954-hd_1920_1080_30fps.mp4',
    alt  : '',
    kicker:'Au grill',
    title:'La braise<br><span>fait le goût</span>',
    sub  : 'Brochettes et merguez grillées au feu, comme à la maison.'
  }
];

/* --- Vidéo de la bande immersive --- */
const STRIP_VIDEO = {
  src   : 'https://videos.pexels.com/video-files/8880957/8880957-hd_1920_1080_25fps.mp4',
  alt   : 'https://videos.pexels.com/video-files/8880957/8880957-uhd_2732_1440_25fps.mp4',
  poster: 'https://images.pexels.com/photos/38041255/pexels-photo-38041255.jpeg?auto=compress&cs=tinysrgb&w=1600'
};

/* --- Images de secours (affichées pendant le chargement) --- */
const HERO_POSTERS = [
  'https://images.pexels.com/photos/18811256/pexels-photo-18811256.png?auto=compress&cs=tinysrgb&w=1600',
  'https://images.pexels.com/photos/38041255/pexels-photo-38041255.jpeg?auto=compress&cs=tinysrgb&w=1600',
  'https://images.pexels.com/videos/5528189/pexels-photo-5528189.jpeg?auto=compress&cs=tinysrgb&w=1600',
  'https://images.pexels.com/videos/3135954/free-video-3135954.jpg?auto=compress&cs=tinysrgb&w=1600'
];

/* --- Photos : une par catégorie de commande (remplacent les emojis) --- */
const IMG = (id,ext,w,h)=>`https://images.pexels.com/photos/${id}/pexels-photo-${id}.${ext||'jpeg'}?auto=compress&cs=tinysrgb&w=${w||420}&h=${h||320}&fit=crop`;

const CAT_IMAGES = {
  burger   : IMG(38041255),
  tacos    : IMG(18811256,'png'),
  kebab    : IMG(33653736),
  durum    : IMG(38337105),
  sandwich : IMG(29306495),
  panini   : IMG(29614913),
  pizza    : IMG(19786212),
  pides    : IMG(7813739),
  lahmacun : IMG(15793852),
  assiette : IMG(36287931),
  barquette: IMG(36025972),
  salade   : IMG(24513386),
  collation: IMG(30736881),
  menus    : IMG(29306499),
  dessert  : IMG(5323489)
};

/* --- Photos des best-sellers --- */
const STAR_IMAGES = {
  burger  : IMG(38041255,'jpeg',900,620),
  tacos   : IMG(18811256,'png',900,620),
  assiette: IMG(36287931,'jpeg',900,620),
  kebab   : IMG(38337105,'jpeg',900,620)
};

/* --- Galerie « notre cuisine » --- */
const GALLERY = [
  IMG(33653736,'jpeg',600,600),
  IMG(18811256,'png',600,600),
  IMG(38041255,'jpeg',600,600),
  IMG(15793852,'jpeg',600,600),
  IMG(36287931,'jpeg',600,600),
  IMG(5323489,'jpeg',600,600)
];

/* ===========================================================
   PHOTO DE CHAQUE PLAT DE LA CARTE
   Clé = "catégorie:nom du plat" (minuscules, sans accent).
   Un plat sans entrée ici reprend la photo de sa catégorie,
   donc AUCUNE ligne de la carte ne reste sans image.

   👉 POUR METTRE LES VRAIES PHOTOS DU RESTAURANT :
      remplacez la valeur par 'photos/kebab.jpg' et déposez
      l'image dans un dossier "photos" à côté de index.html.
      Rien d'autre à modifier.
   =========================================================== */
const ITEM_IMAGES = {
  /* --- Burgers --- */
  'burger:burger 180g'            : IMG(38041255),
  'burger:burger maxi 360g'       : IMG(38041255),
  'burger:chicken'                : IMG(29306495),
  'burger:big chicken'            : IMG(29306495),
  'burger:le burger special'      : IMG(38041255),
  'burger:le burger mix'          : IMG(38041255),

  /* --- Tacos --- */
  'tacos:tacos m'                 : IMG(18811256,'png'),
  'tacos:tacos l'                 : IMG(18811256,'png'),
  'tacos:tacos xl'                : IMG(18811256,'png'),
  'tacos:tacos xxl'               : IMG(18811256,'png'),
  'tacos:gratine'                 : IMG(29614913),

  /* --- Sandwichs --- */
  'sandwich:kebab'                : IMG(33653736),
  'sandwich:kofte'                : IMG(36287931),
  'sandwich:americain'            : IMG(36025972),
  'sandwich:cordon bleu'          : IMG(29306495),
  'sandwich:falafel'              : IMG(15793852),
  'sandwich:merguez'              : IMG(36287930),
  'sandwich:toast'                : IMG(37218862),

  /* --- Dürüms --- */
  'durum:durum kebab'             : IMG(38337105),
  'durum:maxi kebab'              : IMG(33653736),
  'durum:durum poulet'            : IMG(38337105),
  'durum:durum steak'             : IMG(38337105),
  'durum:durum merguez'           : IMG(36287930),
  'durum:durum falafel'           : IMG(15793852),

  /* --- Assiettes --- */
  'assiette:assiette kebab'       : IMG(10480246),
  'assiette:assiette kofte'       : IMG(36287931),
  'assiette:assiette falafel'     : IMG(15793852),
  'assiette:assiette steak'       : IMG(36984985),
  'assiette:assiette merguez'     : IMG(36287930),
  'assiette:assiette mix'         : IMG(36287931),
  'assiette:assiette adana'       : IMG(36287930),
  'assiette:assiette poulet'      : IMG(30736881),
  'assiette:assiette pilons de poulet' : IMG(30736881),
  'assiette:assiette mix special 3 viandes' : IMG(36287930),

  /* --- Pizzas --- */
  'pizza:margharita'              : IMG(19786212),
  'pizza:4 fromages'              : IMG(19786212),
  'pizza:4 saisons'               : IMG(19786212),
  'pizza:kebab'                   : IMG(19786212),
  'pizza:sucuk'                   : IMG(19786212),

  /* --- Pides --- */
  'pides:pide fromage'            : IMG(36522641),
  'pides:pide viande hachee'      : IMG(7813739),
  'pides:pide epinards'           : IMG(5639365),
  'pides:mix'                     : IMG(15202777),

  /* --- Lahmacun --- */
  'lahmacun:seul'                 : IMG(38718372),
  'lahmacun:kebab'                : IMG(15793852),
  'lahmacun:poulet'               : IMG(9394521),
  'lahmacun:mix'                  : IMG(7190409),

  /* --- Paninis --- */
  'panini:panini kebab'           : IMG(29614913),
  'panini:panini poulet'          : IMG(38431321),
  'panini:panini 4 fromages'      : IMG(37218862),
  'panini:panini steak 180g'      : IMG(29614913),
  'panini:panini mix'             : IMG(38431321),

  /* --- Barquettes et frites --- */
  'barquette:tenders'             : IMG(36025972),
  'barquette:nuggets'             : IMG(36025972),
  'barquette:mozza sticks'        : IMG(36025972),
  'barquette:onion rings'         : IMG(36025972),
  'barquette:falafel'             : IMG(15793852),
  'barquette:petite'              : IMG(36025972),
  'barquette:moyenne'             : IMG(36025972),
  'barquette:grande'              : IMG(36025972),
  'barquette:frites avec cheddar' : IMG(29614913),

  /* --- Salades --- */
  'salade:cesar'                  : IMG(24513386),
  'salade:coban'                  : IMG(19302564),
  'salade:salade composee de poulet' : IMG(24513386),
  'salade:salade de saison'       : IMG(19302564),

  /* --- Collations (riz) --- */
  'collation:pois chiches'        : IMG(37823040),
  'collation:kebab'               : IMG(7469437),
  'collation:poulet'              : IMG(30736881),

  /* --- Menus --- */
  'menus:etudiant 1'              : IMG(33653736),
  'menus:etudiant 2'              : IMG(18811256,'png'),
  'menus:etudiant 3'              : IMG(38041255),
  'menus:enfant'                  : IMG(29306499),

  /* --- Desserts --- */
  'dessert:baklava'               : IMG(5323489),
  'dessert:tiramisu'              : IMG(6419590)
};

/* Normalise un libellé : minuscules, sans accent ni suffixe de taille */
function slugLabel(s){
  return String(s).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/\s*—.*$/,'')          // « Tacos M — 1 viande » -> « tacos m »
    .replace(/\s*\(.*?\)/g,'')
    .replace(/[^a-z0-9 ]/g,' ')
    .replace(/\s+/g,' ').trim();
}
/* Photo d'un plat, avec repli sur la photo de sa catégorie */
function itemImage(catKey,label){
  return ITEM_IMAGES[catKey+':'+slugLabel(label)] || CAT_IMAGES[catKey] || '';
}
