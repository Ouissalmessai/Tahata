'use strict';
const $=s=>document.querySelector(s), uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load=(key,defaultValue)=>{try{return JSON.parse(localStorage.getItem('interval.'+key))??defaultValue}catch{return defaultValue}};
const save=(key,value)=>{try{localStorage.setItem('interval.'+key,JSON.stringify(value))}catch{}};
const colors={mint:'#bdf739',blue:'#79baff',orange:'#ffac61',red:'#ff7772',purple:'#c7a2ff'};
const defaults={name:'Nouveau minuteur',description:'',type:'interval',category:'Personnel',color:'mint',prepare:10,work:30,rest:15,rounds:8,cycles:1,cycleRest:60,cooldown:0,duration:60,exercises:''};
function preset(id,name,category,description,work,rest,rounds,cycles=1,cycleRest=60,color='mint',extra={}){return {...defaults,id,name,category,description,work,rest,rounds,cycles,cycleRest,color,...extra}}
const templates=[
preset('tahata','Tabata 15/15','HIIT & cardio','',15,15,8,1,0,'mint',{prepare:0}),
preset('tabata','Tabata 20/10','HIIT & cardio','8 intervalles de 20 secondes.',20,10,8,1,0,'mint',{prepare:0}),
preset('cardio','Intervalles cardio','HIIT & cardio','40 s de travail, 20 s de récupération.',40,20,10,3,90,'blue'),
preset('easy','HIIT découverte','HIIT & cardio','Alternance 30/30 à ton rythme.',30,30,8,2,60,'orange'),
preset('hard','HIIT intensif','HIIT & cardio','45 s de travail, 15 s de récupération.',45,15,10,2,90,'red'),
preset('full','Circuit complet','HIIT & cardio','Un circuit de mouvements variés.',40,20,6,2,60,'mint',{exercises:'Squats\nPompes adaptées\nMontées de genoux\nFentes\nGainage\nMarche dynamique'}),
preset('core','Cardio et gainage','HIIT & cardio','Alternance de cardio et de renforcement.',35,25,7,2,60,'purple'),
...[[60,'Récupération 1 min','orange'],[90,'Récupération 90 s','purple'],[180,'Récupération 3 min','blue']].map(([duration,name,color])=>preset('rest'+duration,name,'Renforcement','Compte à rebours entre les séries.',0,0,1,1,0,color,{type:'countdown',duration,prepare:0})),
preset('upper','Haut du corps','Renforcement','Circuit haut du corps.',40,20,5,3,60,'red',{exercises:'Pompes adaptées\nTirage\nDéveloppé\nCurl\nGainage'}),
preset('lower','Bas du corps','Renforcement','Circuit jambes et fessiers.',40,20,5,3,60,'mint',{exercises:'Squats\nFentes\nPont fessier\nÉlévations mollets\nChaise'}),
preset('home','Circuit à la maison','À la maison','10 intervalles par cycle.',40,20,10,3,60,'blue'),
preset('body','Poids du corps','À la maison','Séance sans équipement.',30,30,6,2,60,'orange'),
preset('morning','Réveil actif','À la maison','Une routine courte.',30,15,8,1,0,'purple'),
preset('emom','EMOM 20','Training fonctionnel','Un nouveau départ chaque minute.',60,0,20,1,0,'orange'),
preset('amrap','AMRAP 20','Training fonctionnel','Répète ton circuit pendant 20 min.',0,0,1,1,0,'red',{type:'countdown',duration:1200}),
preset('stations','Cinq stations','Training fonctionnel','5 ateliers, 3 tours.',60,0,5,3,60,'mint'),
preset('box','Boxe 3 min','Boxe & combat','3 rounds de 3 min, 1 min de repos entre les rounds.',180,60,3,1,0,'orange',{lastRest:false}),
preset('boxing','Boxe technique','Boxe & combat','6 rounds de 2 min.',120,60,6,1,0,'red',{lastRest:false}),
preset('stretch','Mobilité','Mobilité','8 positions de 45 s.',45,10,8,1,0,'blue'),
preset('stopwatch','Chronomètre libre','Outils','Mesure le temps écoulé.',0,0,1,1,0,'purple',{type:'stopwatch',prepare:0}),
preset('pomodoro','Focus 25/5','Outils','25 min de concentration, 5 min de pause.',1500,300,4,1,0,'mint',{prepare:0})
];
const categories=['Tous',...new Set(templates.map(t=>t.category))];
let timers=load('timers',['tabata','easy','box','rest90','home','stopwatch'].map(id=>({...templates.find(t=>t.id===id),id:uid()}))), history=load('history',[]), settings={voice:0,volume:55,flash:true,sound:true,countdown:true,vibration:false,awake:true,openLast:false,...load('settings',{})};
let page='home',category='Tous',query='',active=null,session=null,interval=null,wakeLock=null,toastTimeout=null,lastId=load('last',null);
function fmt(seconds){seconds=Math.max(0,Math.floor(seconds));const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60;return (h?h+':':'')+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')}
function phases(t){const list=[];const add=(label,duration,kind,r=0,c=0)=>{if(duration>0)list.push({label,duration,kind,r,c})};if(t.type==='stopwatch')return [];add('Préparation',t.prepare,'prep');if(t.type==='countdown')add(t.category==='Renforcement'?'Récupération':'Minuteur',t.duration,t.category==='Renforcement'?'rest':'work',1,1);else{const ex=t.exercises?.split('\n').map(s=>s.trim()).filter(Boolean)||[];for(let c=1;c<=t.cycles;c++){for(let r=1;r<=t.rounds;r++){add(ex.length?ex[(r-1)%ex.length]:'Effort',t.work,'work',r,c);if(t.lastRest!==false||r<t.rounds)add('Récupération',t.rest,'rest',r,c)}if(c<t.cycles)add('Pause entre séries',t.cycleRest,'cycle',t.rounds,c)}}add('Retour au calme',t.cooldown,'cool',t.type==='interval'?t.rounds:1,t.type==='interval'?t.cycles:1);return list}
const duration=t=>phases(t).reduce((a,p)=>a+p.duration,0);
function description(t){return t.description|| (t.type==='interval'?t.work+' s effort · '+t.rest+' s repos · '+t.rounds+' rounds × '+t.cycles+' cycle'+(t.cycles>1?'s':''):t.type==='countdown'?'Compte à rebours':'Temps libre')}
function timeLabel(t){return t.type==='stopwatch'?'00:00':fmt(duration(t))}
function persist(){save('timers',timers)}
function notify(message){clearTimeout(toastTimeout);$('#toast').textContent=message;$('#toast').className='show';toastTimeout=setTimeout(()=>$('#toast').className='',2300)}
function toggle(key,title,detail){return '<label class="option"><div><h3>'+title+'</h3><p class="sub">'+detail+'</p></div><input type="checkbox" class="toggle" data-setting="'+key+'" '+(settings[key]?'checked':'')+' aria-label="'+title+'"></label>'}
function showSheet(title,content){document.body.classList.add('modal');$('#overlay').innerHTML='<div class="sheet-back" data-action="closeSheet"><section class="sheet" role="dialog" aria-modal="true" aria-label="'+safe(title)+'"><div class="sheet-head"><h2>'+safe(title)+'</h2><button class="iconbtn" data-action="closeSheet" aria-label="Fermer">×</button></div>'+content+'</section></div>'}
function closeSheet(){document.body.classList.remove('modal');$('#overlay').innerHTML=''}
function getTimer(source,id){return (source==='template'?templates:timers).find(t=>t.id===id)}
function menu(t,source){active={t,source};showSheet(t.name,'<p class="sub">'+safe(description(t))+' · '+timeLabel(t)+'</p><button class="primary full" data-action="startActive">Ouvrir le minuteur</button><button class="secondary full" data-action="editActive">'+(source==='template'?'Personnaliser ce modèle':'Modifier')+'</button><button class="secondary full" data-action="duplicate">'+(source==='template'?'Ajouter à mes minuteurs':'Dupliquer')+'</button><button class="secondary full" data-action="exportOne">Exporter</button>'+(source==='saved'?'<button class="secondary full danger" data-action="delete">Supprimer</button>':''))}
let editing=null;
function numberField(key,label,min,max,value,unit='s'){return '<div class="field"><label for="f-'+key+'">'+label+(unit?' ('+unit+')':'')+'</label><input id="f-'+key+'" name="'+key+'" type="number" inputmode="numeric" min="'+min+'" max="'+max+'" required value="'+value+'"></div>'}
const limits={prepare:[0,600],work:[1,3600],rest:[0,3600],rounds:[1,100],cycles:[1,30],cycleRest:[0,3600],cooldown:[0,3600],duration:[1,86400]};
function sanitizeTimer(raw){if(!raw||typeof raw!=='object')throw Error('Format invalide');let t={...defaults};for(const k of ['name','description','exercises'])if(typeof raw[k]==='string')t[k]=raw[k].slice(0,k==='exercises'?2000:150);if(!t.name.trim())throw Error('Nom manquant');if(['interval','countdown','stopwatch'].includes(raw.type))t.type=raw.type;if(Object.hasOwn(colors,raw.color))t.color=raw.color;if(typeof raw.category==='string')t.category=raw.category.slice(0,80);for(const [k,[min,max]] of Object.entries(limits)){const n=Number(raw[k]??t[k]);if(!Number.isFinite(n))throw Error('Durée invalide');t[k]=Math.max(min,Math.min(max,Math.floor(n)))}t.lastRest=raw.lastRest!==false;t.id=uid();return t}
function editor(t,source){editing={t:{...t},source};showSheet(source==='saved'?'Modifier le minuteur':'Créer un minuteur','<form id="editor"><div class="field"><label for="f-name">Nom</label><input id="f-name" name="name" maxlength="70" required value="'+safe(t.name)+'"></div><div class="field"><label for="f-description">Description (facultatif)</label><input id="f-description" name="description" maxlength="150" value="'+safe(t.description)+'"></div><div class="fields"><div class="field"><label for="f-type">Type</label><select name="type" id="f-type"><option value="interval">Intervalles</option><option value="countdown">Compte à rebours</option><option value="stopwatch">Chronomètre</option></select></div><div class="field"><label for="f-color">Couleur</label><select id="f-color" name="color">'+Object.keys(colors).map((k,i)=>'<option value="'+k+'">'+['Citron','Bleu','Orange','Rose','Violet'][i]+'</option>').join('')+'</select></div></div><div id="editorFields"></div><div class="totalbox">Durée totale <strong id="editorTotal"></strong></div><button class="primary full" type="submit">Enregistrer le minuteur</button></form>');$('#f-type').value=t.type;$('#f-color').value=t.color;renderEditorFields(t)}
function renderEditorFields(t){let html='';if(t.type==='interval'){html='<div class="fields">'+numberField('prepare','Préparation',0,600,t.prepare)+numberField('work','Effort',1,3600,Math.max(1,t.work))+numberField('rest','Repos',0,3600,t.rest)+numberField('rounds','Répétitions',1,100,t.rounds,'')+numberField('cycles','Séries',1,30,t.cycles,'')+numberField('cycleRest','Pause entre séries',0,3600,t.cycleRest)+numberField('cooldown','Retour au calme',0,3600,t.cooldown)+'</div><label class="option"><span>Repos après la dernière répétition</span><input name="lastRest" type="checkbox" class="toggle" '+(t.lastRest!==false?'checked':'')+'></label><div class="field"><label for="f-exercises">Exercices (un par ligne, facultatif)</label><textarea rows="4" id="f-exercises" name="exercises" maxlength="2000" placeholder="Squats&#10;Gainage">'+safe(t.exercises)+'</textarea></div>'}else if(t.type==='countdown'){html='<div class="fields">'+numberField('prepare','Préparation',0,600,t.prepare)+numberField('duration','Durée',1,86400,t.duration)+numberField('cooldown','Retour au calme',0,3600,t.cooldown)+'</div>'}else html='<p class="sub">Le chronomètre mesure le temps jusqu’à ton arrêt.</p>';$('#editorFields').innerHTML=html;updateEditorTotal()}
function editorValues(){const f=$('#editor'),data=Object.fromEntries(new FormData(f)),t={...editing.t,...data};for(const k in limits)if(data[k]!==undefined)t[k]=Math.max(limits[k][0],Math.min(limits[k][1],Number(data[k])||0));if(f.elements.lastRest)t.lastRest=f.elements.lastRest.checked;return t}
function updateEditorTotal(){const t=editorValues();$('#editorTotal').textContent=t.type==='stopwatch'?'Libre':fmt(duration(t))}
function download(list){const blob=new Blob([JSON.stringify({format:'interval-v1',timers:list},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='tahata-minuteurs.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}

const paths={
 home:'M9 2h6 M12 2v3 M18 7l2-2 M12 9v5 M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
 models:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 history:'M3 11a9 9 0 1 1 2.5 7 M3 4v7h6 M12 7v5l3 2',
 settings:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M11 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M17 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
 sound:'M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
 plus:'M4 12h16M12 4v16',search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
 play:'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',pause:'M5 4h4v16H5z M15 4h4v16h-4z',
 next:'M4 5l11 7-11 7zM19 5v14',prev:'M20 5L9 12l11 7zM5 5v14',stop:'M5 5h14v14H5z',
 bolt:'M13.5 2 4 14h7l-1 8 10-13h-7.5z', pulse:'M2 12h5l3-9 4.5 18 3-9H22',
 repeat:'M3 10V8a3 3 0 0 1 3-3h14m-3-3 3 3-3 3M21 14v2a3 3 0 0 1-3 3H4m3 3-3-3 3-3',
 edit:'M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z M15 5l4 4',close:'M5 5l14 14M5 19 19 5',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.3M3 12h.3M3 19h.3',
 bell:'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5zM10 20q2 3 4 0', weight:'M3 9v6M6 6v12M6 12h12M18 6v12M21 9v6',
 box:'M6 16l-2-5q-1-3 2-4V5q0-2 3-2h7q4 0 4 4v4l-3 5z M6 7l2 4h3M6 16v5h11v-5',
 dots:'M4 12h.1M12 12h.1M20 12h.1',check:'M4 12l5 5L20 6'
};
const I=(k,n=22)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="${['play','stop','pause'].includes(k)?'currentColor':'none'}" stroke="currentColor" stroke-width="${k==='dots'?3.4:1.9}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const soundIcon=()=>I(settings.sound&&settings.volume?'sound':'mute');
const btn=(a,label,icon)=>`<button class="iconbtn" data-action="${a}" aria-label="${label}" title="${label}">${I(icon)}</button>`;
const tabs=[['home','Minuteurs'],['models','Modèles'],['history','Historique']];
function header(){
 $('#head').innerHTML=`<div class="bar"><button class="brand" data-nav="home"><svg width="37" height="32" viewBox="0 0 37 32" fill="currentColor"><path d="M6 2h31l-2 7H23l-6 21H9l6-21H4zM25 12h5l-5 18h-5z"/></svg>TAHATA</button><nav>${tabs.map(([id,n])=>`<button class="${page===id?'active':''}" data-nav="${id}">${I(id,20)} ${n}</button>`).join('')}</nav><div class="tools"><button class="iconbtn" aria-label="Réglages audio" data-action="sound">${soundIcon()}</button>${btn('settings','Réglages','settings')}</div></div>`
}
const brief=t=>t.type==='interval'?`${t.work} s / ${t.rest} s · ${t.rounds} rép.${t.cycles>1?' × '+t.cycles+' séries':''}`:t.type==='countdown'?'Compte à rebours':'Temps libre';
function card(t,source){
 const ref=`data-source="${source}" data-id="${safe(t.id)}"`;
 const icon=t.type==='stopwatch'?'home':t.type==='countdown'?'bell':t.category==='Boxe & combat'?'box':t.category==='Renforcement'?'weight':t.name.includes('Tabata')?'bolt':t.cycles>1?'pulse':'repeat';
 return `<article class="timer-card" style="--mark:${colors[t.color]}"><button class="timer-open" data-action="open" ${ref}><span class="tile">${I(icon,25)}</span><span class="info"><strong>${safe(t.name)}</strong><small>${brief(t)}</small></span><b>${timeLabel(t)}</b></button><button class="more" data-action="menu" ${ref} aria-label="Options pour ${safe(t.name)}">${I('dots')}</button></article>`
}
let searchOpen=false, offline=false;
function render(){
 document.body.classList.toggle('session-mode',!!session);
 if(session){renderSession();return}
 header();
 const hero=`<section class="hero"><div class="hero-content"><div class="eyebrow">${I('bolt',17)} Démarrage rapide</div><h1>TABATA</h1><p>15 s effort <i></i> 15 s repos <i></i> 8 rép.</p><div class="hero-actions"><button class="launch" data-action="quick">${I('play',18)} Démarrer <span>04:00</span></button>${btn('editQuick','Modifier le Tabata','edit')}</div></div></section>`;
 let html='';
 if(page==='home'||page==='models'){
 const home=page==='home';
 html=(home?hero:'')+`<div class="sectionhead"><h2>${home?'Mes minuteurs':'Modèles'}</h2><div class="tools">${btn('search','Rechercher',searchOpen?'close':'search')}${home?`<button class="primary" data-action="create">${I('plus',19)} Nouveau</button>`:''}</div></div>
 ${searchOpen?`<input type="search" class="search" id="search" placeholder="Rechercher…" aria-label="Rechercher" value="${safe(query)}">`:''}
 ${home?'':`<div class="chips">${categories.map((c,i)=>`<button data-category="${i}" class="${c===category?'active':''}">${safe(c)}</button>`).join('')}</div>`}<div id="results"></div>`
 }else if(page==='history'){
 html=`<div class="sectionhead"><h2>Historique</h2>${history.length?'<button class="danger" data-action="clearHistory">Effacer</button>':''}</div>
 <div class="stats"><div><b>${history.length}</b>Séances enregistrées</div><div><b>${fmt(history.reduce((s,x)=>s+x.seconds,0))}</b>Temps cumulé</div></div>
 ${history.length?`<div class="panel">${history.map((x,i)=>`<button class="option" data-action="historyDetail" data-index="${i}"><div><strong>${safe(x.name)}</strong><p class="sub">${new Date(x.date).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'})} ${x.stopped?'· Interrompue':''}</p></div><b>${fmt(x.seconds)}</b></button>`).join('')}</div>`:'<div class="empty">Tes séances apparaîtront ici.</div>'}`
 }else{
 html=`<div class="sectionhead"><h2>Réglages</h2></div><div class="panel"><button class="option" data-action="sound"><strong>Réglages audio</strong>${soundIcon()}</button>
 ${toggle('flash','Flash d’écran','Une brève lueur à chaque changement de phase.')}
 ${toggle('vibration','Vibrations','Selon la compatibilité du téléphone.')}
 ${toggle('awake','Garder l’écran allumé','Quand la séance est en cours et l’application visible.')}
 ${toggle('openLast','Ouvrir le dernier minuteur','Au lancement, sans démarrage automatique.')}</div>
 <div class="panel"><button class="option" data-action="exportAll">Exporter mes minuteurs</button><button class="option" data-action="import">Importer des minuteurs</button></div>
 <div class="panel"><div class="option"><div><strong id="offline">${offline?'Disponible hors ligne':offlineMessage}</strong><p class="sub">Sur iPhone, ouvre Tahata dans Safari, puis choisis Partager et Sur l’écran d’accueil. Ouvre l’app installée une première fois en ligne. Les séances restent sur cet appareil.</p></div></div></div>`
 }
 $('#app').innerHTML=html;if($('#results'))renderResults()
}
function renderResults(){
 const match=t=>(t.name+' '+description(t)+' '+t.category).toLowerCase().includes(query.toLowerCase()),home=page==='home';
 const list=(home?timers:templates).filter(t=>match(t)&&(home||category==='Tous'||t.category===category));
 const grid=items=>`<div class="cards">${items.map(t=>card(t,home?'saved':'template')).join('')}</div>`;
 $('#results').innerHTML=!list.length?'<div class="empty">Aucun minuteur trouvé.</div>':home?grid(list):[...new Set(list.map(t=>t.category))].map(c=>`<h3 class="group-title">${safe(c)}</h3>${grid(list.filter(t=>t.category===c))}`).join('')
}
function stepList(list,current=-1){
 return `<div class="phase-list">${list.map((p,i)=>`<div class="option ${i===current?'current':''}" style="--dot:${phaseColor[p.kind]}"><div><strong>${safe(p.label)}</strong><p class="sub">${p.r?'Rép. '+p.r+' · Série '+p.c:''}</p></div><b>${fmt(p.duration)}</b></div>`).join('')}</div>`
}
function historyDetail(x){
 active={t:x.timer,source:'template'};
 showSheet(x.name,`<div class="totalbox">Temps enregistré <strong>${fmt(x.seconds)}</strong></div>${x.timer?`<button data-action="startActive" class="primary full">Refaire la séance</button><h3 class="group-title">Programme</h3>${stepList(phases(x.timer))}`:'<p class="sub">Le programme détaillé n’a pas été enregistré pour cette séance.</p>'}`)
}


let ac,buffers=[],ready,lockPending=false;
const bundle=globalThis.tahataAudio;
const waveFiles=[0,1,2].map(async i=>{
 if(bundle)return Uint8Array.from(atob(bundle[i]),c=>c.charCodeAt(0)).buffer;
 try{const r=await fetch('./beep'+i+'.wav');if(r.ok)return await r.arrayBuffer()}catch{}return null
});
function primeAudio(){
 if(!settings.sound||!settings.volume)return;
 try{
  try{if(navigator.audioSession)navigator.audioSession.type='ambient'}catch{}
  if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)();ready=Promise.all(waveFiles.map(async(data,i)=>{const a=await data;if(!a)throw Error();buffers[i]=await ac.decodeAudioData(a.slice(0))}));ready.catch(()=>notify('Sons indisponibles'))}
  if(ac.state!=='running')ac.resume().catch(()=>{});
 }catch{notify('Audio indisponible sur cet appareil')}
}
function beep(kind='work',preview=false){
 if(!settings.sound||!settings.volume||!ac)return;
 const chosen=settings.voice,when=performance.now(),s=session;
 ready.then(()=>{
 if(performance.now()-when>450||(!preview&&session!==s)||!settings.sound)return;
 const source=ac.createBufferSource(),gain=ac.createGain();
 source.buffer=buffers[chosen];source.playbackRate.value=({prep:.95,work:1.28,rest:.8,cycle:.69,cool:.88,finish:1.5,count:1})[kind]||1;
 gain.gain.value=(settings.volume/100)*(kind==='count'?.62:1);
 source.connect(gain);gain.connect(ac.destination);source.onended=()=>{source.disconnect();gain.disconnect()};source.start()
 }).catch(()=>{})
}
function signal(kind){
 beep(kind);
 if(settings.vibration)try{navigator.vibrate?.(80)}catch{}
 if(settings.flash)$('#app').animate?.([{filter:'brightness(1.55)'},{filter:'brightness(1)'}],{duration:270})
}
function soundPanel(){
 showSheet('Réglages audio',`${toggle('sound','Bips sonores','Les bips se superposent à la musique si le système le permet.')}
 <div class="field"><label for="volume">Volume · <span id="level">${settings.volume}</span> %</label><input id="volume" type="range" min="0" max="100" step="1" value="${settings.volume}"></div>
 <div class="sounds">${['Digital','Bois','Cristal'].map((n,i)=>`<button data-action="voice" data-index="${i}" aria-pressed="${i===settings.voice}">${I('sound',18)} ${n}</button>`).join('')}</div>
 ${toggle('countdown','Décompte 3, 2, 1','Un bip par seconde en fin de phase.')}
 <div class="preview">${['Préparation','Effort','Repos','Entre séries','Retour au calme','Fin'].map((n,i)=>`<button data-action="sample" data-kind="${['prep','work','rest','cycle','cool','finish'][i]}">${I('play',13)} ${n}</button>`).join('')}</div>
 <button class="primary full" data-action="closeSheet">Terminé</button>`)
}
async function lock(){
 if(!settings.awake||!session?.running||document.hidden||wakeLock||lockPending)return;
 lockPending=true;
 try{
  const w=await navigator.wakeLock.request('screen');
  if(!session?.running||document.hidden){await w.release();return}
  wakeLock=w;w.addEventListener('release',()=>{if(wakeLock===w)wakeLock=null;showWake()});
 }catch{}finally{lockPending=false;showWake()}
}
function showWake(){if($('#wake'))$('#wake').textContent=settings.awake&&session?.running&&!wakeLock&&!lockPending?'Maintien de l’écran indisponible':''}
function unlock(){const w=wakeLock;wakeLock=null;w?.release().catch(()=>{});showWake()}
const phaseColor={prep:'#ffda56',work:'#bdf739',rest:'#78caff',cycle:'#c9a8ff',cool:'#66ecc9',finish:'#bdf739'};
const now=()=>performance.now();
function openSession(t,run=false){
 closeSheet();
 const list=phases(t);let total=0;
 for(const p of list){p.start=total;total+=p.duration*1000;p.end=total}
 session={t,phases:list,total,index:0,position:0,elapsed:0,running:false,finished:false,anchor:0,hidden:null,lastBeep:0};
 lastId=t.id;save('last',lastId);render();window.scrollTo(0,0);if(run)play()
}
function renderSession(){
 const s=session;
 if(s.finished){
 $('#app').innerHTML=`<section class="finish"><span class="done">${I('check',52)}</span><p>${safe(s.t.name)}</p><h1>Séance terminée</h1><b>${fmt(Math.round(s.elapsed/1000))}</b><button class="primary" data-action="again">Recommencer</button><button class="secondary" data-action="exitSession">Mes minuteurs</button></section>`;return
 }
 const free=s.t.type==='stopwatch',series=s.t.type==='interval';
 $('#app').innerHTML=`<div class="session">
 <div class="session-top"><button class="exit" data-action="exitSession">${I('stop',15)} Arrêter</button><strong>${safe(s.t.name)}</strong><div class="tools">${btn('sessionEdit','Modifier le minuteur','edit')}<button class="iconbtn" data-action="sound" aria-label="Réglages audio">${soundIcon()}</button></div></div>
 <section class="field-time"><div class="progressbar"><span></span></div>
 <div class="session-info"><span id="phaseStats"></span><span id="totalClock"></span></div>
 <div class="clock"><h2 id="phaseLabel" aria-live="polite"></h2><div id="digits"></div><strong id="runState"></strong></div>
 <div class="next"><span>À suivre</span><strong id="nextPhase"></strong></div></section>
 <div class="session-controls">${free?'':btn('prev','Étape précédente','prev')}<button class="primary" id="play" data-action="play"></button>${free?btn('end','Terminer','check'):btn('skip','Étape suivante','next')}</div>
 <div class="bottom">${free?'':`<button data-action="phaseList">${I('list',19)} Toutes les étapes</button>`}<span id="wake"></span></div>
 </div>`;
 paint();showWake()
}
function paint(){
 const s=session;if(!s||s.finished)return;
 const p=s.phases[s.index],n=s.phases[s.index+1],free=!p;
 const put=(sel,v)=>{const el=$(sel);if(el.textContent!==v)el.textContent=v};
 const time=fmt(free?Math.floor(s.elapsed/1000):Math.ceil((p.end-s.position)/1000));
 put('#digits',time);$('#digits').classList.toggle('long',time.length>5);
 put('#phaseLabel',p?.label||'Chronomètre');
 put('#runState',s.running?'':s.elapsed||s.position?'En pause':'Prêt à démarrer');
 put('#phaseStats',s.t.type==='interval'?`Rép. ${p.r||1}/${s.t.rounds} · Série ${p.c||1}/${s.t.cycles}`:free?'Temps écoulé':'Compte à rebours');
 put('#totalClock',free?'':fmt(Math.ceil((s.total-s.position)/1000))+' restant / '+fmt(s.total/1000));
 put('#nextPhase',free?'Arrêt manuel':n?n.label+' · '+fmt(n.duration):'Fin de séance');
 $('.session').style.setProperty('--phase',phaseColor[p?.kind||'work']);
 $('.progressbar span').style.transform='scaleX('+(free?1:s.position/s.total)+')';
 const label=s.running?'Pause':s.elapsed||s.position?'Reprendre':'Démarrer';
 if($('#play').textContent.trim()!==label)$('#play').innerHTML=I(s.running?'pause':'play',24)+' '+label;
 if($('.phase-list')){const old=$('.phase-list .current'),el=$('.phase-list').children[s.index];if(el&&old!==el){old?.classList.remove('current');el.classList.add('current')}}
}
function update(delta){
 const s=session;if(!s?.running||s.finished)return;
 if(!s.phases.length){s.elapsed+=delta;paint();return}
 const old=s.index,step=Math.min(delta,s.total-s.position);
 s.elapsed+=step;s.position+=step;
 if(s.position>=s.total){finish();return}
 while(s.phases[s.index].end<=s.position)s.index++;
 const p=s.phases[s.index],left=Math.ceil((p.end-s.position)/1000);
 if(s.index!==old){s.lastBeep=left;signal(p.kind)}
 else if(left<=3&&left!==s.lastBeep&&settings.countdown){beep('count');s.lastBeep=left}
 paint()
}
function tick(){
 const s=session;if(!s?.running||s.hidden)return;
 const stamp=now(),delta=Math.max(0,stamp-s.anchor);s.anchor=stamp;update(delta)
}
function play(){
 const s=session;if(!s||s.finished)return;
 if(s.running){tick();if(s.finished)return;s.running=false;clearInterval(interval);unlock();paint();return}
 primeAudio();s.running=true;s.anchor=now();s.hidden=null;
 if(!s.elapsed){signal(s.phases[s.index]?.kind||'work');s.lastBeep=s.phases[s.index]?.duration||0}
 clearInterval(interval);interval=setInterval(tick,55);lock();paint()
}
function move(direction){
 const s=session;if(!s||s.finished)return;
 tick();if(s.finished)return;
 if(s.index+direction>=s.phases.length){confirmStop(true);return}
 s.index=Math.max(0,s.index+direction);
 const p=s.phases[s.index];s.position=p.start;s.lastBeep=p.duration;s.anchor=now();signal(p.kind);paint()
}
function record(stopped){
 const s=session;if(s.recorded||s.elapsed<1)return;
 history.unshift({date:new Date().toISOString(),name:s.t.name,seconds:Math.round(s.elapsed/1000),timer:s.t,stopped});
 history=history.slice(0,500);save('history',history);s.recorded=true
}
function finish(){
 const s=session;if(!s||s.finished)return;
 clearInterval(interval);s.running=false;s.finished=true;unlock();closeSheet();record(false);renderSession();signal('finish')
}
function stopSession(){clearInterval(interval);session=null;unlock();closeSheet();render();window.scrollTo(0,0)}
function confirmStop(end=false,edit=false){
 const s=session;if(s.finished){page='home';query='';searchOpen=false;stopSession();return}
 s.wasRunning=s.running;if(s.running)play();if(s.finished)return;
 showSheet(edit?'Modifier la séance ?':end?'Terminer la séance ?':'Arrêter la séance ?',`<p class="sub">${s.elapsed?'Le temps déjà effectué sera conservé dans ton historique.':'Le minuteur sera fermé.'}</p>
 <button class="primary full" data-action="${edit?'confirmEdit':end?'confirmFinish':'confirmStop'}">${edit?'Arrêter et modifier':end?'Terminer':'Arrêter'}</button><button class="secondary full" data-action="cancelStop">Annuler</button>`);
 $('#overlay').firstChild.dataset.confirm='yes'
}
function dismiss(){const resume=$('[data-confirm]')&&session?.wasRunning;closeSheet();if(resume)play()}


document.addEventListener('click',e=>{
 const b=e.target.closest('button,.sheet-back');if(!b||b.classList.contains('sheet-back')&&e.target!==b)return;
 const {nav,action:a,source,id,index,kind}=b.dataset;
 if(nav){page=nav;query='';searchOpen=false;category='Tous';closeSheet();render();window.scrollTo(0,0);return}
 if(b.dataset.category!==undefined){category=categories[Number(b.dataset.category)];document.querySelectorAll('[data-category]').forEach(x=>x.classList.toggle('active',x===b));renderResults();return}
 switch(a){
 case 'search':searchOpen=!searchOpen;query='';render();$('#search')?.focus();break;
 case 'settings':page='settings';render();window.scrollTo(0,0);break;
 case 'quick':openSession(templates[0],true);break;
 case 'editQuick':editor(templates[0],'template');break;
 case 'create':editor({...defaults},'new');break;
 case 'open':case 'menu':{const t=getTimer(source,id);if(t)a==='open'?openSession(t):menu(t,source);break}
 case 'closeSheet':case 'cancelStop':dismiss();break;
 case 'startActive':openSession(active.t);break;
 case 'editActive':editor(active.t,active.source);break;
 case 'duplicate':timers.unshift({...active.t,id:uid()});persist();closeSheet();render();notify('Minuteur ajouté');break;
 case 'delete':showSheet('Supprimer ce minuteur ?',`<p>${safe(active.t.name)}</p><button class="secondary full danger" data-action="deleteYes">Supprimer</button><button class="secondary full" data-action="closeSheet">Annuler</button>`);break;
 case 'deleteYes':timers=timers.filter(t=>t.id!==active.t.id);persist();closeSheet();render();break;
 case 'exportOne':download([active.t]);break;
 case 'exportAll':download(timers);break;
 case 'import':$('#import').click();break;
 case 'historyDetail':historyDetail(history[index]);break;
 case 'clearHistory':showSheet('Effacer tout l’historique ?',`<button class="secondary full danger" data-action="clearYes">Effacer</button><button class="secondary full" data-action="closeSheet">Annuler</button>`);break;
 case 'clearYes':history=[];save('history',history);closeSheet();render();break;
 case 'sound':soundPanel();break;
 case 'voice':settings.voice=Number(index);save('settings',settings);soundPanel();primeAudio();beep('count',true);break;
 case 'sample':if(!settings.sound||!settings.volume)notify('Son coupé');else{primeAudio();beep(kind,true)}break;
 case 'play':play();break;
 case 'again':openSession(session.t);break;
 case 'skip':move(1);break;
 case 'prev':move(-1);break;
 case 'end':confirmStop(true);break;
 case 'exitSession':confirmStop();break;
 case 'confirmStop':record(true);stopSession();break;
 case 'confirmFinish':finish();break;
 case 'sessionEdit':if(session.running||session.elapsed){confirmStop(false,true);break}
 case 'confirmEdit':{let t=session.t;record(true);stopSession();editor(t,timers.some(x=>x.id===t.id)?'saved':'template');break}
 case 'phaseList':showSheet('Toutes les étapes',stepList(session.phases,session.index));$('.current')?.scrollIntoView({block:'center'});break
 }
});
const changeSound=()=>{save('settings',settings);document.querySelectorAll('[data-action="sound"]').forEach(b=>b.innerHTML=(b.classList.contains('option')?'<strong>Réglages audio</strong>':'')+soundIcon())};
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.id==='search'){query=el.value;renderResults()}
 else if(el.id==='volume'){settings.volume=Number(el.value);$('#level').textContent=el.value;changeSound()}
 else if(el.closest('#editor')&&el.name!=='type')updateEditorTotal()
});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==='f-type'){const t=editorValues();editing.t=t;renderEditorFields(t)}
 if(el.dataset.setting){settings[el.dataset.setting]=el.checked;changeSound();if(el.dataset.setting==='sound'&&el.checked){primeAudio();beep('count',true)}}
 if(el.id==='volume'){primeAudio();beep('count',true)}
});
document.addEventListener('submit',e=>{
 if(e.target.id!=='editor')return;e.preventDefault();
 const raw=editorValues();if(!raw.name.trim()){notify('Indique un nom');return}
 const t=sanitizeTimer(raw);
 if(editing.source==='saved'){t.id=editing.t.id;timers=timers.map(x=>x.id===t.id?t:x)}else timers.unshift(t);
 persist();closeSheet();page='home';query='';searchOpen=false;render();notify('Minuteur enregistré')
});
$('#import').addEventListener('change',async e=>{try{
 const file=e.target.files[0];if(!file)return;if(file.size>2000000)throw Error();
 const data=JSON.parse(await file.text());if(data.format!=='interval-v1'||!Array.isArray(data.timers)||data.timers.length>500)throw Error();
 const list=data.timers.map(sanitizeTimer);timers.unshift(...list);persist();page='home';query='';render();notify(list.length+' minuteur(s) importé(s)')
}catch{notify('Fichier Tahata invalide')}finally{e.target.value=''}});
document.addEventListener('visibilitychange',()=>{
 const s=session;if(!s?.running)return;
 if(document.hidden){tick();s.hidden={wall:Date.now(),mono:now()};unlock()}
 else{if(s.hidden){const ms=Math.max(now()-s.hidden.mono,Date.now()-s.hidden.wall);s.hidden=null;s.anchor=now();update(ms)}lock();if(settings.sound)ac?.resume().catch(()=>{})}
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if($('#overlay').innerHTML)dismiss();else if(session)confirmStop()}
 if(e.code==='Space'&&session&&!e.target.matches('input,textarea,select,button')&&!$('#overlay').innerHTML){e.preventDefault();play()}
});
let offlineMessage='Préparation du mode hors ligne…';function offlineStatus(text){offlineMessage=text;if($('#offline'))$('#offline').textContent=text}
if(bundle)offline=true;
else if('serviceWorker' in navigator&&location.protocol!=='file:'){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(r=>{
 const ch=new MessageChannel();ch.port1.onmessage=()=>{offline=true;offlineStatus('Disponible hors ligne')};r.active.postMessage('ready',[ch.port2])
 }).catch(()=>offlineStatus('Cache hors ligne indisponible'))
}
if(!offline)setTimeout(()=>{if(!offline){offlineStatus('Mode hors ligne non confirmé')}},12000);
persist();render();if(settings.openLast&&lastId){const t=timers.find(t=>t.id===lastId)||templates.find(t=>t.id===lastId);if(t)openSession(t)}

