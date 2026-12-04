/* =====================================================
   LE BURGER MAÎCHE — script.js (v3)
   Les médias (vidéos + photos) sont dans media.js
   ===================================================== */
const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
const WEB3FORMS_KEY = 'cd1db793-23e2-4e85-a307-a6735c0dd9ed';

/* Tarifs de livraison hors Maîche.
   Communes à tarif fixe : ajoutez-en autant que besoin.
   Toute commune non listée = 1 €/km (option "Autre commune"). */
const DELIVERY_CITIES = [
  {ville:'Charquemont', prix:5},
  {ville:'Damprichard', prix:5},
];
const MIN_MAICHE = 15;   // minimum de commande pour la livraison gratuite à Maîche
const MIN_HORS   = 20;   // minimum de commande pour une livraison hors Maîche
const PRIX_KM    = 1;    // tarif au kilomètre pour les autres communes

let deliveryFee = 0;       // frais de livraison en cours (0 = Maîche / à emporter)
let deliveryCity = '';     // commune hors Maîche sélectionnée
let deliveryPerKm = false; // true si "autre commune" non encore calculée

/* Adresse du restaurant (pour le calcul de distance au km) */
const RESTAURANT_QUERY = '14 Rue Montalembert, 25120 Maîche, France';
let RESTAURANT_COORDS = null;

/* Clé OpenRouteService (facultative, gratuite sur openrouteservice.org).
   Laissée vide → utilise les services gratuits par défaut (OpenStreetMap + OSRM).
   Renseignée → géocodage et itinéraires plus précis. */
const ORS_KEY = '';

async function geocode(q, focus){
  if(ORS_KEY){
    let u='https://api.openrouteservice.org/geocode/search?api_key='+ORS_KEY+'&boundary.country=FR&size=1&text='+encodeURIComponent(q);
    if(focus) u+='&focus.point.lon='+focus.lng+'&focus.point.lat='+focus.lat;
    const r=await fetch(u); if(!r.ok) throw new Error('geo');
    const j=await r.json();
    if(!j.features||!j.features.length) throw new Error('geo');
    const c=j.features[0].geometry.coordinates; return {lat:c[1], lng:c[0]};
  }
  let u='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=fr&q='+encodeURIComponent(q);
  if(focus){ const d=0.7; u+=`&viewbox=${focus.lng-d},${focus.lat+d},${focus.lng+d},${focus.lat-d}`; } // biais autour du restaurant
  const r=await fetch(u,{headers:{'Accept':'application/json'}});
  if(!r.ok) throw new Error('geo');
  const j=await r.json();
  if(!j.length) throw new Error('geo');
  return {lat:+j[0].lat, lng:+j[0].lon};
}
function haversineKm(a,b){
  const R=6371, dLat=(b.lat-a.lat)*Math.PI/180, dLng=(b.lng-a.lng)*Math.PI/180;
  const la1=a.lat*Math.PI/180, la2=b.lat*Math.PI/180;
  const h=Math.sin(dLat/2)**2+Math.cos(la1)*Math.cos(la2)*Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));
}
async function roadKm(a,b){
  if(ORS_KEY){
    const u=`https://api.openrouteservice.org/v2/directions/driving-car?api_key=${ORS_KEY}&start=${a.lng},${a.lat}&end=${b.lng},${b.lat}`;
    const r=await fetch(u); if(!r.ok) throw new Error('road');
    const j=await r.json();
    const dist=j.features&&j.features[0]&&j.features[0].properties&&j.features[0].properties.summary&&j.features[0].properties.summary.distance;
    if(dist==null) throw new Error('road'); return dist/1000;
  }
  const u=`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`;
  const r=await fetch(u); if(!r.ok) throw new Error('road');
  const j=await r.json();
  if(j.code!=='Ok'||!j.routes||!j.routes.length) throw new Error('road');
  return j.routes[0].distance/1000;
}

const MEATS  = ['Steak','Poulet','Kebab','Köfte','Merguez','Cordon bleu','Tenders','Nuggets','Falafel'];
const SAUCES = ['Blanche','Algérienne','Samouraï','Harissa','Biggy','Andalouse','Barbecue','Ketchup','Mayonnaise','Curry','Sans sauce'];
const GRATIN = ['Cheddar','Raclette','Mozzarella','Sans gratinage'];
const DRINKS = ['Coca','Coca Zéro','Fanta','Sprite','Ice Tea','Oasis','Eau','Eau pétillante'];

const opt   = (label,price,note)=>({label,price:price||0,note});
const CRUDITES = ['Salade','Tomate','Oignon'];
const garnitureStep = ()=>({id:'garniture',key:'Garniture',type:'multi',title:'Votre garniture',sub:'salade, tomate, oignon',opts:CRUDITES.map(c=>opt(c)),optional:true});
const sauceStep = ()=>({id:'sauces',key:'Sauces',type:'multi',title:'Vos sauces',sub:'2 maximum',opts:SAUCES.map(s=>opt(s)),max:2,optional:true});
const drinkStep = (showIf)=>({id:'boisson',key:'Boisson',type:'single',title:'Votre boisson',opts:DRINKS.map(d=>opt(d)),showIf});
const menuSteps = ()=>[
  {id:'formule',key:'Formule',type:'single',title:'En menu ?',sub:'frites + boisson',opts:[opt('Non, seul'),opt('En menu (+3€)',3)]},
  drinkStep(sel=>sel.formule && sel.formule.price>0)
];

const CATS = [
  {key:'pizza', emoji:'🍕', label:'Pizza', steps:[
    {id:'choix',key:'Pizza',base:true,type:'single',title:'Quelle pizza ?',opts:[
      opt('Margharita',7),opt('4 fromages',8),opt('4 saisons',9),opt('Kebab',10),opt('Sucuk',10,'saucisse turque')]},
    {id:'supp',key:'Supplément',type:'single',title:'Un supplément ?',opts:[opt('Non merci'),opt('Avec supplément',1)]}
  ]},
  {key:'tacos', emoji:'🌯', label:'Tacos', steps:[
    {id:'taille',key:'Taille',base:true,type:'single',title:'La taille ?',opts:[
      Object.assign(opt('M — 1 viande',9),{meat:1}),
      Object.assign(opt('L — 2 viandes',11),{meat:2}),
      Object.assign(opt('XL — 3 viandes',13),{meat:3}),
      Object.assign(opt('XXL — 4 viandes',15),{meat:4})]},
    {id:'viandes',key:'Viandes',type:'multi',title:'Choisissez vos viandes',opts:MEATS.map(m=>opt(m)),meatFrom:'taille'},
    garnitureStep(),
    sauceStep(),
    {id:'gratin',key:'Gratin',type:'single',title:'Le gratinage (offert)',opts:GRATIN.map(g=>opt(g))},
    ...menuSteps()
  ]},
  {key:'kebab', emoji:'🥙', label:'Kebab', steps:[
    {id:'format',key:'Format',base:true,type:'single',title:'Quel format ?',opts:[
      opt('Sandwich kebab',8),opt('Galette (dürüm) kebab',8),opt('Maxi kebab',10)]},
    garnitureStep(),
    sauceStep(),
    {id:'supp',key:'Supplément viande',type:'single',title:'Supplément viande ?',opts:[opt('Non'),opt('Oui (+2€)',2)]},
    ...menuSteps()
  ]},
  {key:'panini', emoji:'🥖', label:'Panini', steps:[
    {id:'choix',key:'Panini',base:true,type:'single',title:'Quel panini ?',opts:[
      opt('Panini kebab',8),opt('Panini poulet',9),opt('Panini 4 fromages',8),opt('Panini steak 180g',9),opt('Panini mix',10)]},
    garnitureStep(),
    sauceStep(),
    ...menuSteps()
  ]},
  {key:'burger', emoji:'🍔', label:'Burger', steps:[
    {id:'choix',key:'Burger',base:true,type:'single',title:'Quel burger ?',opts:[
      opt('Burger 180g',12),opt('Burger maxi 360g',15),opt('Chicken',8),opt('Big chicken',10),
      opt('Le Burger spécial',17,'onion rings, sauce spéciale'),opt('Le Burger mix',17,'poulet et steak de bœuf')]},
    garnitureStep(),
    sauceStep(),
    {id:'supp',key:'Suppléments',type:'multi',title:'Suppléments (option)',opts:[opt('Fromage',1),opt('Œuf',1.5)],optional:true},
    ...menuSteps()
  ]},
  {key:'sandwich', emoji:'🥪', label:'Sandwich', steps:[
    {id:'choix',key:'Sandwich',base:true,type:'single',title:'Quel sandwich ?',opts:[
      opt('Kebab',8),opt('Köfte',8),opt('Américain',9),opt('Cordon bleu',8,'avec fromage'),opt('Falafel',8),opt('Merguez',9),opt('Toast',8)]},
    garnitureStep(),
    sauceStep(),
    ...menuSteps()
  ]},
  {key:'durum', emoji:'🌯', label:'Dürüm', steps:[
    {id:'choix',key:'Dürüm',base:true,type:'single',title:'Quel dürüm ?',opts:[
      opt('Dürüm kebab',8),opt('Maxi kebab',10),opt('Dürüm poulet',9),opt('Dürüm steak',9),opt('Dürüm merguez',9),opt('Dürüm falafel',9)]},
    garnitureStep(),
    sauceStep(),
    {id:'supp',key:'Supplément viande',type:'single',title:'Supplément viande ?',opts:[opt('Non'),opt('Oui (+2€)',2)]},
    ...menuSteps()
  ]},
  {key:'assiette', emoji:'🍽️', label:'Assiette', steps:[
    {id:'choix',key:'Assiette',base:true,type:'single',title:'Quelle assiette ?',sub:'salade + frites + bulgur',opts:[
      opt('Assiette kebab',13),opt('Assiette köfte',14),opt('Assiette falafel',14),opt('Assiette steak',14),
      opt('Assiette merguez',14),opt('Assiette mix',15,'kebab + köfte'),opt('Assiette adana',16),
      opt('Assiette poulet',16),opt('Assiette pilons de poulet',16),opt('Assiette mix spécial 3 viandes',19)]},
    garnitureStep(),
    sauceStep()
  ]},
  {key:'pides', emoji:'🫓', label:'Pides', steps:[
    {id:'choix',key:'Pide',base:true,type:'single',title:'Quel pide ?',opts:[
      opt('Pide fromage',7),opt('Pide viande hachée',9),opt('Pide épinards',7),opt('Mix',10,'viande et fromage')]}
  ]},
  {key:'lahmacun', emoji:'🌾', label:'Lahmacun', steps:[
    {id:'choix',key:'Lahmacun',base:true,type:'single',title:'Quel lahmacun ?',opts:[
      opt('Seul',5),opt('Kebab',7),opt('Poulet',7),opt('Mix',8,'poulet et kebab')]},
    garnitureStep(),
    sauceStep()
  ]},
  {key:'barquette', emoji:'🍟', label:'Barquette', steps:[
    {id:'choix',key:'Barquette',base:true,type:'single',title:'Votre barquette ?',opts:[
      opt('Tenders (5)',6),opt('Nuggets (5)',6),opt('Mozza sticks (5)',6),opt('Onion rings (5)',5),opt('Falafel (5)',7),
      opt('Frites petite',2.5),opt('Frites moyenne',4),opt('Frites grande',5),opt('Frites cheddar',3.5)]},
    {id:'sauces',key:'Sauce',type:'multi',title:'Une sauce ? (option)',opts:SAUCES.map(s=>opt(s)),max:2,optional:true}
  ]},
  {key:'salade', emoji:'🥗', label:'Salade', steps:[
    {id:'choix',key:'Salade',base:true,type:'single',title:'Quelle salade ?',opts:[
      opt('César',8),opt('Coban',7,'salade du berger'),opt('Salade composée de poulet',8),opt('Salade de saison',7)]}
  ]},
  {key:'collation', emoji:'🍚', label:'Collation', steps:[
    {id:'choix',key:'Collation',base:true,type:'single',title:'Quelle collation ? (riz)',opts:[
      opt('Pois chiches',6),opt('Kebab',7),opt('Poulet',8)]},
    sauceStep(),
    {id:'supp',key:'Supplément',type:'single',title:'Un supplément ?',opts:[opt('Non'),opt('Oui (+2€)',2)]}
  ]},
  {key:'menus', emoji:'🎯', label:'Menu', steps:[
    {id:'choix',key:'Menu',base:true,type:'single',title:'Quel menu ?',opts:[
      opt('Étudiant 1',10,'kebab + frites + boisson'),opt('Étudiant 2',11,'tacos M + frites + boisson'),
      opt('Étudiant 3',11,'burger 100g + frites + boisson'),opt('Enfant',9,'1 viande + frites + boisson + jouet')]},
    drinkStep(()=>true)
  ]},
  {key:'dessert', emoji:'🍰', label:'Dessert', steps:[
    {id:'choix',key:'Dessert',base:true,type:'single',title:'Quel dessert ?',opts:[
      opt('Baklava (3 pièces)',4),opt('Tiramisu',4)]}
  ]}
];

/* --------- utils --------- */
function fmtEuro(n){ if(n==null) return ''; return (Number.isInteger(n)? String(n) : n.toFixed(2).replace('.',',')) + ' €'; }
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function icons(){ if(window.lucide) lucide.createIcons(); }

/* --------- état --------- */
let cart = [];
let cur  = null;

const modal=document.getElementById('orderModal');
const wizBody=document.getElementById('wizBody');
const wizFoot=document.getElementById('wizFoot');
const wizTitle=document.getElementById('wizTitle');
const wizSub=document.getElementById('wizSub');
const wizBack=document.getElementById('wizBack');
const navLinks=document.getElementById('navLinks');
const floatOrder=document.getElementById('floatOrder');

function setHead(t,s){ wizTitle.textContent=t; wizSub.textContent=s||''; }

/* --------- compteur panier animé --------- */
function updateCartBadge(){
  const n=cart.length;
  document.querySelectorAll('.cart-count').forEach(b=>{
    b.textContent=n; b.hidden=n===0;
    if(n>0){ b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  });
}

/* --------- écran catégories --------- */
function screenCats(){
  cur=null;
  wizBack.hidden = cart.length===0;
  wizBack.onclick = ()=> cart.length? screenCart() : null;
  setHead('Je commande','Choisissez une catégorie');
  wizBody.innerHTML='<div class="cat-grid">'+CATS.map((c,i)=>
    `<button class="cat-btn" data-i="${i}">
      <img src="${CAT_IMAGES[c.key]||''}" alt="${esc(c.label)}" loading="lazy">
      <span class="cat-name">${esc(c.label)}</span>
    </button>`).join('')+'</div>';
  wizBody.querySelectorAll('.cat-btn').forEach(b=>b.onclick=()=>startCat(+b.dataset.i));
  wizFoot.innerHTML='';
  if(cart.length){
    const total=cart.reduce((s,i)=>s+i.price,0);
    wizFoot.innerHTML=`<button class="wiz-next" id="goCart"><i data-lucide="shopping-bag"></i> Voir ma commande (${cart.length}) — ${fmtEuro(total)}</button>`;
    document.getElementById('goCart').onclick=screenCart;
  }
  icons();
}

function startCat(i){ cur={cat:CATS[i],steps:CATS[i].steps,idx:-1,sel:{}}; goStep(1); }

/* Ajout direct depuis une carte produit (best-sellers, carte).
   On présélectionne le produit, puis on enchaîne sur les étapes
   suivantes : viandes, garniture, sauces… */
function startProduct(catKey, baseLabel){
  const i = CATS.findIndex(c=>c.key===catKey);
  if(i < 0) return screenCats();
  const cat = CATS[i];
  cur = { cat, steps:cat.steps, idx:-1, sel:{} };
  if(baseLabel){
    const bi = cat.steps.findIndex(s=>s.base);
    if(bi >= 0){
      const o = cat.steps[bi].opts.find(x=>x.label === baseLabel)
             || cat.steps[bi].opts.find(x=>x.label.indexOf(baseLabel) === 0);
      if(o){ cur.sel[cat.steps[bi].id] = o; cur.idx = bi; return goStep(1); }
    }
  }
  goStep(1);
}

function goStep(dir){
  let i=cur.idx+dir;
  while(i>=0 && i<cur.steps.length){
    const st=cur.steps[i];
    if(!st.showIf || st.showIf(cur.sel)){ cur.idx=i; return renderStep(st); }
    i+=dir;
  }
  if(i>=cur.steps.length) return finishItem();
  return screenCats();
}

function renderStep(st){
  wizBack.hidden=false; wizBack.onclick=()=>goStep(-1);
  const stepNo=cur.steps.filter((s,k)=>k<=cur.idx && (!s.showIf||s.showIf(cur.sel))).length;
  setHead(cur.cat.label,'Étape '+stepNo);

  let title=st.title;
  if(st.meatFrom){ const n=(cur.sel[st.meatFrom]||{}).meat||0; title='Choisissez vos '+n+' viande'+(n>1?'s':''); }

  let html=`<div class="wiz-step-title">${esc(title)}</div>`;
  if(st.sub) html+=`<div class="wiz-step-sub">${esc(st.sub)}</div>`;

  if(st.type==='single'){
    html+=st.opts.map((o,k)=>
      `<button class="opt-btn" data-k="${k}"><span class="op-name">${esc(o.label)}${o.note?`<small>${esc(o.note)}</small>`:''}</span>${o.price?`<span class="op-price">${fmtEuro(o.price)}</span>`:''}</button>`).join('');
    wizBody.innerHTML=html;
    wizBody.querySelectorAll('.opt-btn').forEach(b=>b.onclick=()=>{ cur.sel[st.id]=st.opts[+b.dataset.k]; goStep(1); });
    wizFoot.innerHTML='';
  } else {
    const chosen=cur.sel[st.id]||[];
    const exact=st.meatFrom ? ((cur.sel[st.meatFrom]||{}).meat||0) : null;
    html+='<div class="chips">'+st.opts.map((o,k)=>{
      const on=chosen.some(c=>c.label===o.label);
      return `<span class="chip ${on?'on':''}" data-k="${k}">${esc(o.label)}${o.price?` +${fmtEuro(o.price)}`:''}</span>`;
    }).join('')+'</div>';
    wizBody.innerHTML=html;

    const refresh=()=>{
      const cho=cur.sel[st.id]||[]; const max=exact!=null?exact:st.max;
      wizBody.querySelectorAll('.chip').forEach(ch=>{
        const o=st.opts[+ch.dataset.k]; const on=cho.some(c=>c.label===o.label);
        ch.classList.toggle('on',on);
        ch.classList.toggle('dis', max!=null && cho.length>=max && !on);
      });
      let ok=true,hint='';
      if(exact!=null){ ok=cho.length===exact; hint=cho.length+'/'+exact+' viande'+(exact>1?'s':''); }
      else if(st.max){ hint=cho.length+'/'+st.max; ok=st.optional?true:cho.length>=1; }
      else ok=st.optional?true:cho.length>=1;
      nextBtn.disabled=!ok; hintEl.textContent=hint;
    };
    wizBody.querySelectorAll('.chip').forEach(ch=>ch.onclick=()=>{
      const o=st.opts[+ch.dataset.k]; let cho=cur.sel[st.id]||[];
      const idx=cho.findIndex(c=>c.label===o.label); const max=exact!=null?exact:st.max;
      if(idx>=0) cho.splice(idx,1); else { if(max!=null&&cho.length>=max) return; cho.push(o); }
      cur.sel[st.id]=cho; refresh();
    });
    wizFoot.innerHTML=`<div class="wiz-hint" id="wizHint"></div><button class="wiz-next" id="wizNext">Continuer <i data-lucide="arrow-right"></i></button>`;
    var nextBtn=document.getElementById('wizNext'), hintEl=document.getElementById('wizHint');
    nextBtn.onclick=()=>goStep(1); refresh();
  }
  icons();
}

function computeItem(){
  let price=0,base='',details=[];
  cur.steps.forEach(st=>{
    const v=cur.sel[st.id]; if(v==null) return;
    if(st.type==='single'){
      price+=v.price||0;
      if(st.base){ base=v.label+(v.note?' ('+v.note+')':''); }
      else if(st.id==='formule' && !(v.price>0)){}
      else if((/^(non|sans)/i).test(v.label) && st.id!=='gratin'){}
      else details.push(st.key+' : '+v.label);
    } else {
      if(v.length){ price+=v.reduce((s,o)=>s+(o.price||0),0); details.push(st.key+' : '+v.map(o=>o.label).join(', ')); }
    }
  });
  return { title:cur.cat.label+(base?' — '+base:''), price, details };
}
function finishItem(){ cart.push(computeItem()); updateCartBadge(); screenCart(); }

/* --------- écran panier --------- */
function screenCart(){
  cur=null; wizBack.hidden=false; wizBack.onclick=screenCats;
  setHead('Ma commande', cart.length+' article'+(cart.length>1?'s':''));
  if(!cart.length){
    wizBody.innerHTML='<div class="cart-empty">Votre panier est vide.</div>';
    wizFoot.innerHTML='<button class="wiz-next" id="addMore"><i data-lucide="plus"></i> Ajouter un article</button>';
    document.getElementById('addMore').onclick=screenCats; icons(); return;
  }
  const total=cart.reduce((s,i)=>s+i.price,0);
  wizBody.innerHTML=cart.map((it,k)=>`
    <div class="cart-item">
      <div class="ci-top"><div class="ci-name">${esc(it.title)}</div><div class="ci-price">${fmtEuro(it.price)}</div></div>
      ${it.details.length?`<div class="ci-det">${it.details.map(esc).join('<br>')}</div>`:''}
      <button class="ci-rm" data-k="${k}"><i data-lucide="x"></i> Retirer</button>
    </div>`).join('')+`<div class="cart-total"><span>Total</span><span class="ct-val">${fmtEuro(total)}</span></div>`;
  wizBody.querySelectorAll('.ci-rm').forEach(b=>b.onclick=()=>{ cart.splice(+b.dataset.k,1); updateCartBadge(); screenCart(); });
  wizFoot.innerHTML=`<button class="wiz-second" id="addMore">+ Ajouter un article</button>
    <button class="wiz-next" id="toContact">Valider ma commande <i data-lucide="arrow-right"></i></button>`;
  document.getElementById('addMore').onclick=screenCats;
  document.getElementById('toContact').onclick=screenContact;
  icons();
}

/* --------- écran coordonnées --------- */
function screenContact(){
  wizBack.hidden=false; wizBack.onclick=screenCart;
  setHead('Mes coordonnées','Dernière étape');
  wizBody.innerHTML=`
    <div class="field"><label>Nom et prénom</label><input id="c-nom" type="text" placeholder="Ex : Jean Dupont"></div>
    <div class="field"><label>Téléphone</label><input id="c-tel" type="tel" placeholder="Ex : 06 12 34 56 78"></div>
    <div class="field"><label>Mode</label>
      <div class="mode-toggle" id="c-mode">
        <label class="active"><input type="radio" name="cmode" value="À emporter" checked><i data-lucide="shopping-bag"></i> À emporter</label>
        <label><input type="radio" name="cmode" value="Livraison"><i data-lucide="bike"></i> Livraison</label>
      </div>
    </div>
    <div class="field"><label>Paiement</label>
      <div class="mode-toggle" id="c-pay">
        <label class="active"><input type="radio" name="cpay" value="Carte bancaire" checked><i data-lucide="credit-card"></i> Carte</label>
        <label><input type="radio" name="cpay" value="Espèces"><i data-lucide="banknote"></i> Espèces</label>
      </div>
    </div>
    <div id="c-delivery" hidden>
      <div class="field">
        <label>Adresse à Maîche <span class="free-tag">Gratuite sur Maîche · dès ${MIN_MAICHE} €</span></label>
        <input id="c-addr" type="text" placeholder="Votre adresse sur le plateau de Maîche">
      </div>
      <div class="field">
        <label>Adresse hors Maîche <span class="paid-tag">Payante hors Maîche · min. ${MIN_HORS} €</span></label>
        <input id="c-addr-out" type="text" placeholder="N°, rue, code postal et commune (adresse complète)">
      </div>
      <div class="field" id="c-city-field" hidden>
        <label>Commune (frais de livraison)</label>
        <div class="delivery-table" id="deliveryTable"></div>
        <div id="kmBox" hidden>
          <div class="dt-km-note">Livraison à ${fmtEuro(PRIX_KM)}/km entre le restaurant et votre adresse, arrondie au kilomètre le plus proche.</div>
          <button type="button" class="wiz-second" id="calcKm" style="width:100%;margin-top:8px"><i data-lucide="calculator"></i> Calculer le prix de livraison</button>
          <div class="km-result" id="kmResult" hidden></div>
        </div>
      </div>
    </div>
    <div class="field"><label>Remarque (option)</label><textarea id="c-note" placeholder="Allergies, précisions, heure souhaitée…"></textarea></div>
    <div class="form-status" id="c-status"></div>`;

  const modeWrap=document.getElementById('c-mode');
  const payWrap=document.getElementById('c-pay');
  const deliveryBox=document.getElementById('c-delivery');
  const cityField=document.getElementById('c-city-field');
  const addrOut=document.getElementById('c-addr-out');
  const kmBox=document.getElementById('kmBox');
  const kmResult=document.getElementById('kmResult');
  deliveryFee=0; deliveryCity=''; deliveryPerKm=false;

  payWrap.querySelectorAll('label').forEach(l=>l.onclick=()=>{
    payWrap.querySelectorAll('label').forEach(x=>x.classList.remove('active')); l.classList.add('active');
  });

  // bascule À emporter / Livraison
  modeWrap.querySelectorAll('label').forEach(l=>l.onclick=()=>{
    modeWrap.querySelectorAll('label').forEach(x=>x.classList.remove('active'));
    l.classList.add('active');
    const isDelivery = l.querySelector('input').value==='Livraison';
    deliveryBox.hidden=!isDelivery;
    if(!isDelivery){ deliveryFee=0; deliveryCity=''; deliveryPerKm=false; }
    refreshTotalBtn();
  });

  // tableau des tarifs hors Maîche (+ option "Autre commune" au km)
  const table=document.getElementById('deliveryTable');
  function renderTable(){
    let rows=DELIVERY_CITIES.map((c,i)=>
      `<button type="button" class="dt-row" data-i="${i}"><span>${esc(c.ville)}</span><span class="dt-price">${fmtEuro(c.prix)}</span></button>`).join('');
    rows+=`<button type="button" class="dt-row" data-other="1"><span>Autre commune</span><span class="dt-price">${fmtEuro(PRIX_KM)}/km</span></button>`;
    table.innerHTML='<div class="dt-head"><span>Commune</span><span>Livraison</span></div>'+rows;
    table.querySelectorAll('.dt-row').forEach(b=>b.onclick=()=>{
      table.querySelectorAll('.dt-row').forEach(x=>x.classList.remove('on')); b.classList.add('on');
      kmResult.hidden=true;
      if(b.dataset.other){ deliveryPerKm=true; deliveryFee=0; deliveryCity='Autre commune'; kmBox.hidden=false; }
      else { const c=DELIVERY_CITIES[+b.dataset.i]; deliveryPerKm=false; deliveryFee=c.prix; deliveryCity=c.ville; kmBox.hidden=true; }
      refreshTotalBtn();
    });
  }

  // calcul automatique du prix au km
  async function computeKmPrice(){
    const addr=addrOut.value.trim();
    const cbtn=document.getElementById('calcKm');
    if(!addr){ kmResult.hidden=false; kmResult.className='km-result err'; kmResult.textContent='Indiquez d’abord votre adresse hors Maîche ci-dessus.'; return; }
    cbtn.disabled=true; cbtn.innerHTML='Calcul en cours…';
    try{
      if(!RESTAURANT_COORDS) RESTAURANT_COORDS=await geocode(RESTAURANT_QUERY);
      const cust=await geocode(addr+', France', RESTAURANT_COORDS);
      let km, approx=false;
      try{ km=await roadKm(RESTAURANT_COORDS,cust); }
      catch(e){ km=haversineKm(RESTAURANT_COORDS,cust); approx=true; }
      const rounded=Math.round(km);
      const fee=rounded*PRIX_KM;
      deliveryPerKm=false; deliveryFee=fee; deliveryCity='Autre commune (~'+rounded+' km)';
      kmResult.hidden=false; kmResult.className='km-result ok';
      kmResult.innerHTML=`Distance ${approx?'estimée ':''}: <b>${km.toFixed(2).replace('.',',')} km</b> → arrondie à <b>${rounded} km</b><br>Frais de livraison : <b>${fmtEuro(fee)}</b>`;
      refreshTotalBtn();
    }catch(e){
      deliveryPerKm=true; deliveryFee=0;
      kmResult.hidden=false; kmResult.className='km-result err';
      kmResult.textContent='Calcul automatique indisponible. La livraison sera à 1 €/km, confirmée par téléphone.';
      refreshTotalBtn();
    }finally{
      cbtn.disabled=false; cbtn.innerHTML='<i data-lucide="calculator"></i> Recalculer'; icons();
    }
  }

  addrOut.addEventListener('input',()=>{
    const show=addrOut.value.trim().length>0;
    cityField.hidden=!show;
    kmResult.hidden=true;
    if(deliveryPerKm){ deliveryFee=0; }           // adresse modifiée → recalcul nécessaire
    if(!show){ deliveryFee=0; deliveryCity=''; deliveryPerKm=false; kmBox.hidden=true; table.querySelectorAll('.dt-row').forEach(x=>x.classList.remove('on')); }
    refreshTotalBtn();
  });
  wizFoot.innerHTML=`<div class="min-warn" id="minWarn"></div>
    <button class="wiz-next" id="sendOrder"><i data-lucide="send"></i> Envoyer ma commande</button>
    <p class="call-instead">Ou appelez directement : <a href="tel:0953086288">09 53 08 62 88</a></p>`;
  renderTable();
  refreshTotalBtn();
  document.getElementById('calcKm').onclick=computeKmPrice;
  document.getElementById('sendOrder').onclick=sendOrder;
  icons();
}

function cartSubtotal(){ return cart.reduce((s,i)=>s+i.price,0); }
function refreshTotalBtn(){
  const btn=document.getElementById('sendOrder'); if(!btn) return;
  const warn=document.getElementById('minWarn');
  const sub=cartSubtotal();
  const modeEl=document.querySelector('input[name="cmode"]:checked');
  const mode=modeEl?modeEl.value:'À emporter';
  const addrOutEl=document.getElementById('c-addr-out');
  const horsMaiche = mode==='Livraison' && addrOutEl && addrOutEl.value.trim().length>0;
  const min = mode==='Livraison' ? (horsMaiche?MIN_HORS:MIN_MAICHE) : 0;
  const below = mode==='Livraison' && sub<min;

  if(deliveryPerKm) btn.innerHTML=`<i data-lucide="send"></i> Envoyer — ${fmtEuro(sub)} + livraison au km`;
  else btn.innerHTML=`<i data-lucide="send"></i> Envoyer ma commande — ${fmtEuro(sub+(deliveryFee||0))}`;

  if(warn){
    if(below){ warn.textContent=`Minimum ${fmtEuro(min)} pour une livraison ${horsMaiche?'hors Maîche':'à Maîche'} — votre total est de ${fmtEuro(sub)}.`; warn.classList.add('show'); }
    else warn.classList.remove('show');
  }
  btn.disabled = below;
  icons();
}

async function sendOrder(){
  const nom=document.getElementById('c-nom').value.trim();
  const tel=document.getElementById('c-tel').value.trim();
  const mode=document.querySelector('input[name="cmode"]:checked').value;
  const pay=document.querySelector('input[name="cpay"]:checked').value;
  const addrMaiche=(document.getElementById('c-addr')||{}).value||'';
  const addrOut=(document.getElementById('c-addr-out')||{}).value||'';
  const note=document.getElementById('c-note').value.trim();
  const st=document.getElementById('c-status'); st.className='form-status';
  if(!nom||!tel){ st.className='form-status err'; st.textContent='⚠️ Indiquez votre nom et votre téléphone.'; return; }

  const subtotal=cart.reduce((s,i)=>s+i.price,0);
  let addr='', fee=0, feeLabel='', perKm=false;
  if(mode==='Livraison'){
    if(!addrMaiche.trim() && !addrOut.trim()){ st.className='form-status err'; st.textContent='⚠️ Indiquez votre adresse de livraison.'; return; }
    if(addrOut.trim()){
      // hors Maîche
      if(!deliveryCity){ st.className='form-status err'; st.textContent='⚠️ Sélectionnez votre commune dans le tableau des tarifs.'; return; }
      if(subtotal<MIN_HORS){ st.className='form-status err'; st.textContent=`⚠️ Minimum ${fmtEuro(MIN_HORS)} de commande pour une livraison hors Maîche (votre total : ${fmtEuro(subtotal)}).`; return; }
      addr=addrOut.trim()+' — '+deliveryCity;
      if(deliveryPerKm){ perKm=true; fee=0; feeLabel=`${fmtEuro(PRIX_KM)}/km (confirmé par téléphone)`; }
      else { fee=deliveryFee||0; feeLabel=fmtEuro(fee); }
    } else {
      // Maîche
      if(subtotal<MIN_MAICHE){ st.className='form-status err'; st.textContent=`⚠️ Minimum ${fmtEuro(MIN_MAICHE)} de commande pour la livraison gratuite à Maîche (votre total : ${fmtEuro(subtotal)}).`; return; }
      addr=addrMaiche.trim()+' — Maîche'; fee=0; feeLabel='gratuite (Maîche)';
    }
  }
  const total=subtotal+fee;
  let cmdText=cart.map((it,k)=>`${k+1}. ${it.title} — ${fmtEuro(it.price)}`+(it.details.length?`\n   ${it.details.join(' | ')}`:'')).join('\n');
  if(mode==='Livraison'){
    cmdText+=`\n\nSous-total : ${fmtEuro(subtotal)}\nLivraison : ${feeLabel}`;
    cmdText+= perKm ? `\nTOTAL (hors livraison) : ${fmtEuro(total)}` : `\nTOTAL : ${fmtEuro(total)}`;
  } else {
    cmdText+=`\n\nTOTAL : ${fmtEuro(total)}`;
  }
  cmdText+=`\n\nPaiement : ${pay}`;

  const fd=new FormData();
  fd.append('access_key',WEB3FORMS_KEY);
  fd.append('subject','Nouvelle commande — Roza Grill Maîche');
  fd.append('from_name','Roza Grill Maîche');
  fd.append('Nom',nom); fd.append('Téléphone',tel); fd.append('Mode',mode); fd.append('Paiement',pay);
  if(mode==='Livraison'){ fd.append('Adresse',addr); fd.append('Frais de livraison',feeLabel); }
  if(note) fd.append('Remarque',note);
  fd.append('Commande',cmdText); fd.append('Total',fmtEuro(total));

  const btn=document.getElementById('sendOrder'); btn.disabled=true; btn.textContent='Envoi…';
  try{
    const res=await fetch(WEB3FORMS_ENDPOINT,{method:'POST',body:fd,headers:{'Accept':'application/json'}});
    const data=await res.json().catch(()=>({}));
    if(res.ok && data.success){
      cart=[]; updateCartBadge();
      setHead('Merci !','Commande envoyée'); wizBack.hidden=true;
      const doneMsg = mode==='À emporter'
        ? "Nous vous rappelons très vite au numéro indiqué pour vous communiquer l'heure à laquelle votre commande sera disponible. Merci !"
        : "Nous vous rappelons très vite au numéro indiqué pour vous confirmer l'heure de livraison. Merci !";
      wizBody.innerHTML=`<div class="wiz-success"><div class="sc"><i data-lucide="check"></i></div><h4>Commande envoyée !</h4><p>${doneMsg}</p></div>`;
      wizFoot.innerHTML='<button class="wiz-next" id="okClose">Fermer</button>';
      document.getElementById('okClose').onclick=closeModal; icons();
    }else throw new Error(data && data.message ? data.message : 'Erreur d\u2019envoi');
  }catch(e){
    st.className='form-status err';
    st.innerHTML="❌ L'envoi a échoué"+(e && e.message? " ("+esc(e.message)+")":"")+". Appelez-nous au <a href='tel:0953086288'>09 53 08 62 88</a>.";
    btn.disabled=false; btn.innerHTML='<i data-lucide="send"></i> Envoyer ma commande — '+fmtEuro(total); icons();
  }
}

/* --------- ouverture modale ---------
   Verrouillage de défilement compatible iOS : on mémorise la
   position pour la restaurer à la fermeture (sinon Safari
   renvoie le visiteur en haut de page). */
let _scrollY = 0;
function lockScroll(){
  _scrollY = window.scrollY || 0;
  document.body.style.position='fixed';
  document.body.style.top = (-_scrollY)+'px';
  document.body.style.left='0'; document.body.style.right='0';
  document.body.style.width='100%';
  document.body.style.overflow='hidden';
}
function unlockScroll(){
  document.body.style.position=''; document.body.style.top='';
  document.body.style.left=''; document.body.style.right='';
  document.body.style.width=''; document.body.style.overflow='';
  window.scrollTo(0,_scrollY);
}
function openModal(){
  modal.hidden=false; lockScroll();
  navLinks.classList.remove('show'); floatOrder.style.display='none';
  cart.length?screenCart():screenCats();
}
function closeModal(){ modal.hidden=true; unlockScroll(); floatOrder.style.display=''; }
document.querySelectorAll('.js-open-order').forEach(b=>b.addEventListener('click',openModal));

/* Boutons « Ajouter » des fiches produit */
document.querySelectorAll('.js-add').forEach(b=>b.addEventListener('click',()=>{
  modal.hidden=false; lockScroll();
  navLinks.classList.remove('show'); floatOrder.style.display='none';
  startProduct(b.dataset.order, b.dataset.base||'');
}));
document.getElementById('closeOrder').addEventListener('click',closeModal);
modal.addEventListener('click',e=>{ if(e.target===modal) closeModal(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!modal.hidden) closeModal(); });

/* --------- nav + vues --------- */
document.getElementById('burgerBtn').addEventListener('click',()=>navLinks.classList.toggle('show'));
const homeView=document.getElementById('homeView'), carteView=document.getElementById('carteView');
function showCarte(){homeView.hidden=true;carteView.hidden=false;navLinks.classList.remove('show');window.scrollTo({top:0});revealScan();}
function showHome(t){carteView.hidden=true;homeView.hidden=false;navLinks.classList.remove('show');if(t){const el=document.getElementById(t);if(el){el.scrollIntoView({behavior:'smooth'});return;}}window.scrollTo({top:0});}
document.querySelectorAll('.js-carte').forEach(b=>b.addEventListener('click',showCarte));
document.querySelectorAll('.js-home').forEach(b=>b.addEventListener('click',()=>showHome()));
document.getElementById('brandLink').addEventListener('click',()=>showHome());
document.querySelectorAll('.js-home-link').forEach(a=>a.addEventListener('click',()=>showHome(a.dataset.target)));

/* --------- nav ombre au scroll --------- */
const navEl=document.querySelector('header.nav');
addEventListener('scroll',()=>navEl.classList.toggle('scrolled',scrollY>10),{passive:true});

/* --------- apparition au scroll --------- */
const io=new IntersectionObserver((es)=>es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }),{threshold:.12});
function revealScan(){ document.querySelectorAll('.reveal:not(.in)').forEach(el=>io.observe(el)); }
revealScan();

/* --------- horaires --------- */
document.getElementById('year').textContent=new Date().getFullYear();
const HOURS={0:{label:'Dimanche',ranges:[[690,900],[1020,1350]]},1:{label:'Lundi',ranges:[[690,900],[1020,1350]]},2:{label:'Mardi',ranges:[[690,900],[1020,1350]]},3:{label:'Mercredi',ranges:[[690,900],[1020,1350]]},4:{label:'Jeudi',ranges:[[690,900],[1020,1350]]},5:{label:'Vendredi',ranges:[[690,900],[1020,1350]]},6:{label:'Samedi',ranges:[[690,900],[1020,1350]]}};
const dorder=[1,2,3,4,5,6,0];
const fmt=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const rangesText=d=>d.closed?'<span class="closed">Fermé</span>':d.ranges.map(r=>fmt(r[0])+'–'+fmt(r[1])).join(' · ');
const now=new Date(),todayIdx=now.getDay(),mins=now.getHours()*60+now.getMinutes();
document.getElementById('hoursList').innerHTML=dorder.map(i=>{const d=HOURS[i],t=i===todayIdx;return '<div class="hours-row '+(t?'today':'')+'"><span class="day">'+d.label+(t?'<span class="today-badge">AUJ.</span>':'')+'</span><span class="times">'+rangesText(d)+'</span></div>';}).join('');
const today=HOURS[todayIdx];
const isOpen=!today.closed&&today.ranges.some(r=>mins>=r[0]&&mins<r[1]);
const pill=document.getElementById('statusPill'),txt=document.getElementById('statusText');
if(isOpen){const c=today.ranges.find(r=>mins>=r[0]&&mins<r[1]);pill.classList.add('open');txt.textContent='Ouvert maintenant · jusqu\u2019à '+fmt(c[1]);}
else{pill.classList.add('closed');let next=null;for(let s=0;s<=7&&!next;s++){const d=HOURS[(todayIdx+s)%7];if(d.closed)continue;for(const r of d.ranges){if(s===0&&mins>=r[0])continue;next={day:s===0?"aujourd'hui":(s===1?'demain':d.label.toLowerCase()),time:fmt(r[0])};break;}}txt.textContent=next?('Fermé · ouvre '+next.day+' à '+next.time):'Fermé actuellement';}

/* --------- init icônes --------- */
icons();

/* ===========================================================
   BANNIÈRE COOKIES (RGPD)
   Ce site ne pose aucun cookie publicitaire ni traceur par
   défaut. Le choix du visiteur est conservé 6 mois dans le
   navigateur (localStorage), ce qui est exempté de consentement.
   =========================================================== */
const COOKIE_KEY = 'lbm_cookie_choice';
const COOKIE_MONTHS = 6;

function cookieChoice(){
  try{
    const raw = localStorage.getItem(COOKIE_KEY);
    if(!raw) return null;
    const o = JSON.parse(raw);
    const age = (Date.now() - o.t) / 86400000;
    if(age > COOKIE_MONTHS*30) return null;   // consentement expiré
    return o;
  }catch(e){ return null; }
}
function saveCookieChoice(v){
  try{ localStorage.setItem(COOKIE_KEY, JSON.stringify({v, t:Date.now()})); }catch(e){}
}
function hideCookieBanner(){
  const b=document.getElementById('cookieBanner');
  if(b){ b.classList.remove('show'); setTimeout(()=>{b.hidden=true;},400); }
}
function showCookieBanner(){
  const b=document.getElementById('cookieBanner');
  if(!b) return;
  b.hidden=false;
  requestAnimationFrame(()=>b.classList.add('show'));
  icons();
}
function initCookies(){
  const b=document.getElementById('cookieBanner');
  if(!b) return;
  if(!cookieChoice()) setTimeout(showCookieBanner, 900);
  const acc=document.getElementById('ckAccept');
  const ref=document.getElementById('ckRefuse');
  if(acc) acc.onclick=()=>{ saveCookieChoice('all');  hideCookieBanner(); };
  if(ref) ref.onclick=()=>{ saveCookieChoice('essential'); hideCookieBanner(); };
  document.querySelectorAll('.js-cookie-settings').forEach(el=>el.onclick=e=>{ e.preventDefault(); showCookieBanner(); });
}

/* ===========================================================
   MENTIONS LÉGALES / CONFIDENTIALITÉ
   =========================================================== */
function initLegal(){
  const ov=document.getElementById('legalModal');
  if(!ov) return;
  const open=(tab)=>{
    ov.hidden=false; document.body.style.overflow='hidden';
    if(tab) switchLegal(tab);
    icons();
  };
  const close=()=>{ ov.hidden=true; document.body.style.overflow=''; };
  function switchLegal(tab){
    ov.querySelectorAll('.legal-tab').forEach(t=>t.classList.toggle('on', t.dataset.tab===tab));
    ov.querySelectorAll('.legal-pane').forEach(p=>p.hidden = p.dataset.pane!==tab);
  }
  document.querySelectorAll('.js-legal').forEach(el=>el.onclick=e=>{ e.preventDefault(); open(el.dataset.tab||'mentions'); });
  ov.querySelectorAll('.legal-tab').forEach(t=>t.onclick=()=>switchLegal(t.dataset.tab));
  const cb=document.getElementById('legalClose');
  if(cb) cb.onclick=close;
  ov.addEventListener('click',e=>{ if(e.target===ov) close(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape' && !ov.hidden) close(); });
}


/* ===========================================================
   SÉQUENCE VIDÉO DU HERO
   Les clips s'enchaînent en boucle avec un balayage et le
   texte qui remonte en synchro. Chaque clip reste 7 s.
   =========================================================== */
const CLIP_MS = 7000;

function initHero(){
  const stage=document.getElementById('heroStage');
  const dots =document.getElementById('heroDots');
  const wipe =document.getElementById('heroWipe');
  const kEl=document.getElementById('hKicker'), tEl=document.getElementById('hTitle'), sEl=document.getElementById('hSub');
  if(!stage||!HERO_CLIPS.length) return;

  // construire les clips
  stage.innerHTML = HERO_CLIPS.map((c,i)=>{
    const alt = c.alt ? `<source src="${c.alt}" type="video/mp4">` : '';
    return `<div class="clip${i===0?' on':''}" data-i="${i}">
      <img class="ph" src="${HERO_POSTERS[i]||''}" alt="" loading="${i===0?'eager':'lazy'}">
      <video muted loop playsinline preload="${i===0?'auto':'none'}">
        <source src="${c.src}" type="video/mp4">${alt}
      </video>
    </div>`;
  }).join('');

  if(dots) dots.innerHTML = HERO_CLIPS.map((c,i)=>
    `<button data-i="${i}" class="${i===0?'on':''}" aria-label="Clip ${i+1}"><i></i></button>`).join('');

  const clips=[...stage.querySelectorAll('.clip')];
  const vids =clips.map(c=>c.querySelector('video'));
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const prepare=(v)=>{
    if(!v) return;
    v.muted=true; v.playsInline=true;
    const ok=()=>v.classList.add('ready');
    if(v.readyState>=3) ok(); else v.addEventListener('loadeddata',ok,{once:true});
    const p=v.play(); if(p&&p.catch) p.catch(()=>{});
  };

  let idx=0, timer=null;

  function setText(i){
    const c=HERO_CLIPS[i];
    [kEl,tEl,sEl].forEach(el=>{ if(el){ el.classList.remove('go'); void el.offsetWidth; } });
    if(kEl) kEl.textContent=c.kicker;
    if(tEl) tEl.innerHTML=c.title;
    if(sEl) sEl.textContent=c.sub;
    [kEl,tEl,sEl].forEach((el,n)=>{ if(el){ el.style.animationDelay=(n*.09)+'s'; el.classList.add('go'); } });
  }

  function show(i,instant){
    idx=(i+clips.length)%clips.length;
    if(wipe && !instant && !reduce){
      wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go');
    }
    const swap=()=>{
      clips.forEach((c,n)=>c.classList.toggle('on',n===idx));
      vids.forEach((v,n)=>{
        if(!v) return;
        if(n===idx){ try{v.currentTime=0;}catch(e){} prepare(v); }
        else v.pause();
      });
      setText(idx);
      if(dots) dots.querySelectorAll('button').forEach((b,n)=>{
        b.classList.remove('on'); if(n===idx){ void b.offsetWidth; b.classList.add('on'); }
      });
      // précharger le suivant
      const nx=vids[(idx+1)%vids.length];
      if(nx && nx.preload!=='auto'){ nx.preload='auto'; nx.load(); }
    };
    (instant||reduce) ? swap() : setTimeout(swap,310);   // bascule au milieu du balayage
  }

  function start(){ clearInterval(timer); timer=setInterval(()=>show(idx+1),CLIP_MS); }

  if(dots) dots.querySelectorAll('button').forEach(b=>
    b.onclick=()=>{ show(+b.dataset.i); start(); });

  // pause quand le hero n'est plus visible (économie de batterie)
  const hero=document.querySelector('.hero');
  if(hero && 'IntersectionObserver' in window){
    new IntersectionObserver(es=>es.forEach(e=>{
      if(e.isIntersecting){ prepare(vids[idx]); start(); }
      else { clearInterval(timer); vids.forEach(v=>v&&v.pause()); }
    }),{threshold:.08}).observe(hero);
  }

  prepare(vids[0]); setText(0); show(0,true); start();
}

/* ===========================================================
   VIDÉO DE LA BANDE IMMERSIVE
   =========================================================== */
function initStrip(){
  const host=document.getElementById('stripStage');
  if(!host||typeof STRIP_VIDEO==='undefined') return;
  const alt=STRIP_VIDEO.alt?`<source src="${STRIP_VIDEO.alt}" type="video/mp4">`:'';
  host.innerHTML=`<div class="clip on">
    <img class="ph" src="${STRIP_VIDEO.poster}" alt="" loading="lazy">
    <video muted loop playsinline preload="none"><source src="${STRIP_VIDEO.src}" type="video/mp4">${alt}</video>
  </div>`;
  const v=host.querySelector('video');
  if(!v) return;
  new IntersectionObserver(es=>es.forEach(e=>{
    if(e.isIntersecting){
      v.muted=true; v.playsInline=true;
      if(v.preload==='none'){ v.preload='auto'; v.load(); }
      const ok=()=>v.classList.add('ready');
      if(v.readyState>=3) ok(); else v.addEventListener('loadeddata',ok,{once:true});
      const p=v.play(); if(p&&p.catch) p.catch(()=>{});
    } else v.pause();
  }),{threshold:.2}).observe(host);
}

/* ===========================================================
   BEST-SELLERS + GALERIE (photos injectées)
   =========================================================== */
function initPhotos(){
  document.querySelectorAll('[data-star]').forEach(el=>{
    const u=(typeof STAR_IMAGES!=='undefined')&&STAR_IMAGES[el.dataset.star];
    if(u) el.src=u;
  });
  const g=document.getElementById('gallery');
  if(g && typeof GALLERY!=='undefined'){
    g.innerHTML=GALLERY.map(u=>`<a><img src="${u}" alt="Nos préparations" loading="lazy"></a>`).join('');
  }
  // vignettes de la navigation par catégorie
  document.querySelectorAll('.cat-pill[data-img]').forEach(p=>{
    const u=(typeof CAT_IMAGES!=='undefined')&&CAT_IMAGES[p.dataset.img];
    if(u) p.insertAdjacentHTML('afterbegin',`<img src="${u}" alt="" loading="lazy">`);
  });
  // vignettes des en-têtes de la carte
  document.querySelectorAll('.card-head[data-img]').forEach(h=>{
    const u=(typeof CAT_IMAGES!=='undefined')&&CAT_IMAGES[h.dataset.img];
    if(u) h.insertAdjacentHTML('afterbegin',`<img src="${u}" alt="" loading="lazy">`);
  });
}

/* ===========================================================
   NAVIGATION PAR CATÉGORIE DANS LA CARTE
   =========================================================== */
function initCatNav(){
  const nav=document.getElementById('catNav');
  if(!nav) return;
  const pills=[...nav.querySelectorAll('.cat-pill')];
  const cards=[...document.querySelectorAll('#menuGrid .card')];
  pills.forEach(p=>p.onclick=()=>{
    pills.forEach(x=>x.classList.remove('on')); p.classList.add('on');
    const f=p.dataset.filter;
    cards.forEach(c=>{
      const show = f==='all' || c.dataset.cat===f;
      c.classList.toggle('hide',!show);
      if(show){ c.classList.remove('in'); requestAnimationFrame(()=>c.classList.add('in')); }
    });
  });
}

/* ===========================================================
   DÉMARRAGE
   =========================================================== */
initHero();
initStrip();
initPhotos();
initCatNav();
icons();

/* ===========================================================
   CLIC SUR LE 09 : choix entre appel et WhatsApp
   Le lien tel: reste en place : si le JavaScript ne tourne pas,
   le clic déclenche simplement l'appel.
   Le 07 52 30 88 61 appelle directement, sans choix.
   =========================================================== */
function initPhoneChoice(){
  const pm = document.getElementById('phoneModal');
  if(!pm) return;
  const close = ()=>{ pm.hidden = true; unlockScroll(); };
  const open  = ()=>{ pm.hidden = false; lockScroll(); icons(); };

  document.querySelectorAll('.js-phone09').forEach(el=>{
    el.addEventListener('click', e=>{ e.preventDefault(); open(); });
  });
  const cb = document.getElementById('phoneClose');
  if(cb) cb.addEventListener('click', close);
  pm.addEventListener('click', e=>{ if(e.target === pm) close(); });
  document.addEventListener('keydown', e=>{ if(e.key === 'Escape' && !pm.hidden) close(); });
  // une fois le choix fait, on referme proprement
  pm.querySelectorAll('.phone-act').forEach(a=>a.addEventListener('click',()=>setTimeout(close,250)));
}

initPhoneChoice();
icons();

/* ===========================================================
   VIGNETTE SUR CHAQUE PLAT
   On lit le nom de chaque ligne de la carte et on y place la
   photo correspondante (repli sur la photo de la catégorie).
   =========================================================== */
function initItemPhotos(){
  if(typeof itemImage !== 'function') return;
  document.querySelectorAll('#menuGrid .card[data-cat]').forEach(card=>{
    const cat = card.dataset.cat;
    card.querySelectorAll('.item').forEach(it=>{
      if(it.querySelector('.it-img')) return;
      const nameEl = it.querySelector('.name');
      if(!nameEl) return;
      const label = (nameEl.childNodes[0] && nameEl.childNodes[0].textContent || nameEl.textContent).trim();
      const src = itemImage(cat, label);
      if(!src) return;
      const img = document.createElement('img');
      img.className = 'it-img'; img.src = src; img.alt = label; img.loading = 'lazy';
      it.insertBefore(img, it.firstChild);
    });
  });
}
initItemPhotos();

/* Photo également dans le configurateur, sur chaque choix de plat */
const _renderStep = renderStep;
renderStep = function(st){
  _renderStep(st);
  if(st.type !== 'single' || typeof itemImage !== 'function') return;
  wizBody.querySelectorAll('.opt-btn').forEach((b,k)=>{
    const o = st.opts[k]; if(!o) return;
    const src = st.base ? itemImage(cur.cat.key, o.label) : '';
    if(!src || b.querySelector('.opt-thumb')) return;
    const img = document.createElement('img');
    img.className='opt-thumb'; img.src=src; img.alt=''; img.loading='lazy';
    b.insertBefore(img, b.firstChild);
  });
};
