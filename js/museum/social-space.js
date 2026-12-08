import {createSocialConnections} from './social-connections.js';
import * as T from '../../vendor/three.module.js';
import {invitationURL,clearPendingInvite} from './social-entry.js';
import {DEFAULT_AVATAR,normalizeAvatar,inviteCode,safePose,offerURL} from './social-model.js';
import {mountAvatarStudio} from './avatar-studio.js';
import {createSocialService} from './social-service.js';
import {createSocialPoller} from './social-poller.js';
import {createMeetingBookmark} from './meeting-bookmark.js';
import {createUnreadMessages,createChatSender} from './meeting-chat.js';
import {participantLocation,createMeetingPresence} from './meeting-wayfinding.js';
export {planMeetingRoute} from './meeting-wayfinding.js';
import {createAvatar,createAvatarLayer} from './social-avatar.js';
import {COLORI_FIGURINA} from '../sala/figurine.js';

// Iscrizione pubblica CHIUSA nell'interfaccia: si entra solo con un account già abilitato (invito),
// finché non ci sono informativa privacy e parere legale. Non dipende dalle impostazioni di Supabase.
export const ISCRIZIONE_APERTA=false;

export async function mountSocial({getScene,getPose,getCatalogue,wake,reachParticipant,entry={},figurine=false,autori=[],onAvatar=()=>{}}) {
  const dialog=document.querySelector('#social-space');
  dialog.innerHTML=`<div class="social-heading"><div><span class="eyebrow">UNCONVENTIONART · SOCIAL BETA</span><h2>Il tuo posto in galleria.</h2></div><button type="button" class="social-close" aria-label="Chiudi incontri">×</button></div>
    <nav class="social-tabs" aria-label="Il tuo spazio"><button data-social-tab="avatar" aria-pressed="true">Il mio avatar</button><button data-social-tab="visits" aria-pressed="false">Incontri <span id="social-count"></span> <span id="social-unread"></span></button><button data-social-tab="editions" aria-pressed="false" hidden>Edizioni e NFT</button></nav>
    <p id="social-notice" role="status" aria-live="polite"></p>
    <div id="social-invitation" class="social-invitation" hidden><strong>Hai ricevuto un invito a una visita.</strong><p id="social-entry-step"></p><button id="social-entry-next" type="button">Continua</button></div>
    <form id="social-recovery" hidden><h3>Scegli una nuova password</h3><p id="social-recovery-account"></p><label>Nuova password<input id="social-new-password" type="password" autocomplete="new-password" minlength="12" required></label><label>Ripeti la password<input id="social-password-confirm" type="password" autocomplete="new-password" minlength="12" required></label><button class="social-primary">Salva nuova password</button></form>
    <section data-social-panel="avatar" class="social-avatar-layout"><div class="social-preview-area"><div id="social-preview" aria-label="Anteprima tridimensionale del tuo avatar"></div><p>Trascina per ruotare il personaggio.</p><p id="social-model-status" role="status"></p><div class="social-actions"><button type="button" id="social-avatar-detail" aria-pressed="false">Mostra viso</button><button type="button" id="social-avatar-idle" aria-pressed="true">In posa</button><button type="button" id="social-avatar-walk" aria-pressed="false">Cammina</button><button type="button" id="social-avatar-wave">Prova saluto 👋</button></div></div><div>
      <p><a href="/avatar-lab.html" target="_blank" rel="noopener">Laboratorio avatar · crea e prova un VRM ↗</a></p><form id="social-profile"><label>Nome nella galleria<input id="social-name" required minlength="2" maxlength="32" autocomplete="nickname" placeholder="Come vuoi essere chiamato?"></label><div id="social-wardrobe"></div><button type="submit" class="social-primary">Salva avatar</button></form>
      <div id="social-identity" hidden><p id="social-identity-name"></p><button id="social-logout" type="button">Esci dall’account</button></div>
      <form id="social-login"><h3>Porta il tuo avatar negli incontri</h3><p>Accedi con il tuo account. La visita individuale resta libera.</p><label>Email<input id="social-email" type="email" autocomplete="email" required maxlength="254"></label><label>Password<input id="social-password" type="password" autocomplete="current-password" required></label><div class="social-actions"><button type="submit" class="social-primary">Accedi</button><button type="submit" name="signup" value="signup" disabled hidden>Crea account</button></div><button type="button" id="social-reset-password">Password dimenticata?</button><p id="social-signup-note">Per creare un account usa almeno 12 caratteri e conferma l’email ricevuta.</p></form>
    </div></section>
    <section data-social-panel="visits" hidden><div id="social-room-start"><div id="social-resume-area" hidden><p>Hai un incontro recente in questa scheda.</p><button type="button" id="social-resume" class="social-primary">Riprendi incontro</button></div><h3>Visita la mostra insieme.</h3><p>Crea un incontro e condividi l’invito. Fino a 16 persone, avatar visibili e chat di gruppo. Gli inviti scadono dopo 24 ore.</p><div class="social-room-forms"><form id="social-create"><label>Nome dell’incontro<input id="social-room-name" required minlength="2" maxlength="60" placeholder="Una sera in galleria"></label><button class="social-primary">Crea incontro</button></form><form id="social-join"><label>Invito ricevuto<input id="social-invite" required placeholder="Incolla il link o il codice" autocomplete="off" maxlength="500"></label><button>Partecipa</button></form></div></div>
      <div id="social-room-active" hidden><div class="social-room-title"><div><span class="eyebrow">INCONTRO PRIVATO</span><h3 id="social-room-title"></h3><p id="social-connection" role="status"></p></div><button id="social-copy">Copia invito</button></div><input id="social-share-link" readonly aria-label="Link di invito" hidden><div class="social-room-layout"><div><h4>Presenti</h4><ul id="social-people"></ul></div><div><button type="button" id="social-chat-new" hidden></button><div id="social-messages" tabindex="0" role="log" aria-label="Messaggi dell’incontro" aria-live="polite"></div><form id="social-chat"><label class="sr-only" for="social-message">Messaggio</label><input id="social-message" placeholder="Scrivi al gruppo…" maxlength="500" required autocomplete="off"><button>Invia</button></form></div></div><div class="social-actions"><button id="social-voice" type="button" disabled>Collega voce</button><button id="social-mic" type="button" hidden>Attiva microfono</button><span id="social-voice-status" role="status">Voce non attiva</span></div><p class="social-caption">Raggiungi porta all’ultima posizione ricevuta; le distanze sono in linea d’aria. I messaggi sono visibili ai partecipanti. Il microfono si attiva solo premendo Attiva microfono. La voce è una conversazione di gruppo.</p><div class="social-actions"><button id="social-wave" type="button">Saluta 👋</button><button id="social-return" class="social-primary">Torna nella galleria</button><button id="social-leave">Lascia incontro</button><button id="social-end" hidden>Termina per tutti</button></div></div>
      <details id="social-blocked"><summary>Persone bloccate</summary><ul id="social-blocks"></ul></details>
      <form id="social-report" hidden><h4>Segnala un comportamento</h4><label>Descrivi cosa è successo<textarea id="social-report-reason" required minlength="3" maxlength="500"></textarea></label><div class="social-actions"><button>Invia segnalazione</button><button type="button" id="social-report-cancel">Annulla</button></div></form>
    </section>
    <section data-social-panel="editions" hidden><h3>Opere da collezionare.</h3><p>Stampe, edizioni digitali e NFT. Ogni offerta riporta prezzo e diritti inclusi; il pagamento si completa sulla pagina del venditore.</p><button id="social-store-refresh">Aggiorna disponibilità</button><div id="social-editions"></div><p class="social-caption">Il possesso di un NFT non attribuisce automaticamente i diritti d’autore. Consulta i termini della singola opera.</p></section>`;
  const $=s=>dialog.querySelector(s),note=(text,error=false)=>{$('#social-notice').textContent=text;$('#social-notice').dataset.error=String(error);};
  const element=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
  let avatar={...DEFAULT_AVATAR},profile=null,room=null,service,layer=null,reportTarget=null,presentCount=null,chatAtBottom=true,previewRenderer,previewScene,previewCamera,previewMesh,previewWalking=false,previewWaveUntil=0,previewWaveTimer=0,previewFrame=0,previewTime=0;
  let meetingStorage;try{meetingStorage=globalThis.sessionStorage;}catch{}
  const bookmark=createMeetingBookmark(meetingStorage);
  let recovering=false;
  const incoming=entry.invite||null;
  function refreshEntry(){
    $('#social-invitation').hidden=!incoming||!!room;
    $('#social-entry-step').textContent=!service?.user?'1 · Accedi o crea un account per partecipare.':!profile?'2 · Scegli il nome e salva il tuo avatar.':'3 · Il tuo avatar è pronto: apri l’invito e premi Partecipa.';
  }
  const presence=createMeetingPresence(),people=new Map(),messageRows=new Map(),unread=createUnreadMessages();
  const sender=createChatSender({getRoom:()=>room?.id,getDraft:()=>$('#social-message').value,setDraft:value=>{$('#social-message').value=value;},post:(id,body)=>service.rpc('chat',{room:id,body})});
  const chatVisible=()=>dialog.open&&!document.hidden&&!$('[data-social-panel=visits]').hidden;
  function updateChatBadge(){
    const count=unread.count,open=document.querySelector('#social-open');
    open.textContent=`Incontri${presentCount===null?'':` · ${presentCount}`}${count?` · +${count}`:''}`;
    open.setAttribute('aria-label',`Incontri${count?`, ${count} messaggi non letti`:''}`);
    $('#social-unread').textContent=count?`${count} nuovi`:'';
    const button=$('#social-chat-new');button.hidden=!count;button.textContent=count===1?'Mostra il nuovo messaggio':`Mostra ${count} nuovi messaggi`;
  }
  function readLatest(){const log=$('#social-messages');log.scrollTop=log.scrollHeight;chatAtBottom=true;unread.markRead();updateChatBadge();}
  $('#social-chat-new').onclick=()=>{readLatest();$('#social-messages').focus();};
  $('#social-messages').addEventListener('scroll',()=>{if(!chatVisible())return;const log=$('#social-messages');chatAtBottom=log.scrollHeight-log.scrollTop-log.clientHeight<40;if(chatAtBottom){unread.markRead();updateChatBadge();}});
  $('#social-message').addEventListener('input',()=>sender.edited());
  try{avatar=normalizeAvatar(JSON.parse(localStorage.getItem('ua-avatar-draft')||'null'));}catch{}
  let serviceError;
  try{service=await createSocialService();}catch(error){serviceError=error.message;note(error.message,true);}
  function refreshResume(){const saved=bookmark.read(service?.user?.id);$('#social-resume-area').hidden=!!room||!profile||!saved;if(saved)$('#social-resume').textContent=`Riprendi «${saved.name}»`;}
  function refreshIdentity(){const user=service?.user;$('#social-login').hidden=!!user;$('#social-identity').hidden=!user;$('#social-identity-name').textContent=user?'Account collegato'+(profile?` · ${profile.name}`:''):'';refreshResume();refreshEntry();}
  async function run(button,work){if(button)button.disabled=true;try{await work();}catch(error){note(error.message,true);refreshIdentity();if(!service?.user)resetRoom();}finally{if(button)button.disabled=false;}}
  const requireAccount=()=>{if(!service)throw Error(serviceError||'Connessione non disponibile.');if(!service.user)throw Error('Accedi dalla scheda Il mio avatar.');if(!profile)throw Error('Salva il tuo avatar prima di creare o raggiungere un incontro.');};
  function renderPreview(){
    if(!previewRenderer)return;
    const rotation=previewMesh?.rotation.y??-.32;
    if(previewMesh){previewScene.remove(previewMesh);previewMesh.userData.dispose();}
    previewMesh=createAvatar(avatar,'',mesh=>{if(mesh!==previewMesh)return;$('#social-model-status').textContent=mesh.userData.status==='ready'?'Modello Atelier pronto.':'Modello Atelier non disponibile: anteprima essenziale attiva.';drawPreview();animatePreview();});$('#social-model-status').textContent=avatar.model==='atelier'?'Caricamento del modello Atelier…':'';previewMesh.rotation.y=rotation;previewMesh.userData.animate(.1,0);previewScene.add(previewMesh);drawPreview();animatePreview();
  }
  function drawPreview(){
    if(!previewRenderer)return;
    const host=$('#social-preview'),width=host.clientWidth,height=host.clientHeight;
    // Match the responsive CSS box; mobile uses a shorter preview than desktop.
    if(width<=0||height<=0)return;
    previewRenderer.setSize(width,height,false);previewCamera.aspect=width/height;
    previewCamera.updateProjectionMatrix();previewRenderer.render(previewScene,previewCamera);
  }
  function animatePreview(){
    if(previewFrame||!previewMesh)return;
    const frame=time=>{
      previewFrame=0;
      if(!dialog.open||document.hidden||$('[data-social-panel=avatar]').hidden)return;
      if(time-previewTime>=33){previewMesh.userData.animate(Math.min(.1,(time-previewTime)/1000),time,previewWalking?1:0,time<previewWaveUntil);previewTime=time;previewRenderer.render(previewScene,previewCamera);}
      if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)previewFrame=requestAnimationFrame(frame);
    };
    previewFrame=requestAnimationFrame(frame);
  }
  dialog.addEventListener('close',()=>{cancelAnimationFrame(previewFrame);previewFrame=0;clearTimeout(previewWaveTimer);previewWaveUntil=0;});
  function startPreview(){
    if(previewRenderer){drawPreview();animatePreview();return;}
    try{previewRenderer=new T.WebGLRenderer({antialias:true,alpha:true});previewRenderer.setPixelRatio(Math.min(devicePixelRatio,1.5));previewScene=new T.Scene();previewScene.add(new T.HemisphereLight(0xffffff,0x777080,2.5));const light=new T.DirectionalLight(0xffffff,3);light.position.set(-2,3,-4);previewScene.add(light);previewCamera=new T.PerspectiveCamera(34,1,.1,20);previewCamera.position.set(0,1.05,-3.7);previewCamera.lookAt(0,.95,0);const canvas=previewRenderer.domElement;canvas.setAttribute('aria-label','Avatar personalizzabile');$('#social-preview').append(canvas);let last=null;canvas.addEventListener('pointerdown',e=>{last=e.clientX;canvas.setPointerCapture(e.pointerId);});canvas.addEventListener('pointermove',e=>{if(last===null)return;previewMesh.rotation.y+=(e.clientX-last)*.015;last=e.clientX;drawPreview();});for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,()=>{last=null;});renderPreview();}catch{$('#social-preview').textContent='Anteprima 3D non disponibile su questo dispositivo. Puoi comunque personalizzare e salvare l’avatar.';}
  }
  for(const [id,walking] of [['social-avatar-idle',false],['social-avatar-walk',true]])$('#'+id).onclick=()=>{previewWalking=walking;$('#social-avatar-idle').setAttribute('aria-pressed',String(!walking));$('#social-avatar-walk').setAttribute('aria-pressed',String(walking));animatePreview();};
  $('#social-avatar-wave').onclick=()=>{if(!previewMesh)return;previewWaveUntil=performance.now()+3000;const still=window.matchMedia('(prefers-reduced-motion: reduce)').matches;if(still){previewMesh.userData.animate(0,performance.now(),0,true);drawPreview();}else animatePreview();clearTimeout(previewWaveTimer);previewWaveTimer=setTimeout(()=>{previewWaveUntil=0;if(previewMesh){previewMesh.userData.animate(0,performance.now(),previewWalking?1:0,false);drawPreview();}},3000);};
  $('#social-avatar-detail').onclick=()=>{if(!previewCamera)return;const button=$('#social-avatar-detail'),detail=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',String(detail));button.textContent=detail?'Mostra corpo':'Mostra viso';previewCamera.position.set(0,detail?1.52:1.05,detail?-1.15:-3.7);previewCamera.lookAt(0,(detail?1.52:.95)*avatar.height/100,0);drawPreview();};
  let previewEditTimer;
  const studio=mountAvatarStudio($('#social-wardrobe'),{initial:avatar,note,onChange(value){
    avatar=value;try{localStorage.setItem('ua-avatar-draft',JSON.stringify(avatar));}catch{}
    clearTimeout(previewEditTimer);previewEditTimer=setTimeout(renderPreview,80);
  }});
  function applyAvatar(value){studio.load(value);}
  // Sale «Plastico»: al posto dell'editor dell'avatar, nome e colore della figurina. Stessi dati di prima (outfit).
  if(figurine){
    const tabButton=dialog.querySelector('[data-social-tab=avatar]');tabButton.textContent='La mia figurina';
    dialog.querySelector('.social-heading .eyebrow').textContent='UNCONVENTIONART · INCONTRI';
    dialog.querySelector('.social-heading h2').textContent='Incontri nelle sale';
    for(const hidden of [dialog.querySelector('.social-preview-area'),$('#social-wardrobe'),dialog.querySelector('a[href="/avatar-lab.html"]')?.parentElement])if(hidden)hidden.hidden=true;
    const fieldset=element('fieldset');fieldset.className='social-figurina';fieldset.append(element('legend','Colore della sciarpa'));
    const paint=()=>{for(const b of fieldset.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.colore===avatar.outfit));};
    COLORI_FIGURINA.forEach((colore,i)=>{const b=element('button');b.type='button';b.dataset.colore=colore;b.style.background=colore;b.setAttribute('aria-label',`Colore ${i+1}`);b.onclick=()=>{avatar={...avatar,model:'classic',outfit:colore};try{localStorage.setItem('ua-avatar-draft',JSON.stringify(avatar));}catch{}paint();onAvatar(avatar);};fieldset.append(b);});
    $('#social-profile').insertBefore(fieldset,$('#social-profile button[type=submit]'));
    if(!COLORI_FIGURINA.includes(avatar.outfit))avatar={...avatar,outfit:COLORI_FIGURINA[0]};
    paint();onAvatar(avatar);
    $('#social-profile button[type=submit]').textContent='Salva figurina';const loginTitle=$('#social-login h3');if(loginTitle)loginTitle.textContent='Accedi agli Incontri';
    const loadStudio=studio.load;studio.load=value=>{loadStudio(value);avatar={...avatar,...normalizeAvatar(value)};paint();onAvatar(avatar);};
  }
  async function loadProfile(){if(!service?.user){refreshIdentity();return;}const data=await service.rpc('profile');profile=data.profile;if(profile){$('#social-name').value=profile.name;applyAvatar(profile.avatar);}$('#social-blocks').replaceChildren();for(const blocked of data.blocks){const li=element('li',blocked.name+' '),button=element('button','Sblocca');button.onclick=()=>run(button,async()=>{await service.rpc('unblock',{target:blocked.id});li.remove();note('Blocco rimosso.');});li.append(button);$('#social-blocks').append(li);}refreshIdentity();}
  $('#social-profile').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{if(!service?.user)throw Error('Accedi per salvare l’avatar nel tuo account. Le scelte restano su questo dispositivo.');profile=await service.rpc('save_profile',{name:$('#social-name').value.trim(),avatar:{...avatar}});refreshIdentity();note('Avatar salvato. Ora puoi partecipare agli incontri.');if(incoming)tab('visits');});});
  $('#social-login').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{if(!service)throw Error(serviceError);const email=$('#social-email').value.trim(),password=$('#social-password').value;if(e.submitter?.value==='signup'){if(!ISCRIZIONE_APERTA)throw Error('Si entra solo su invito.');if(password.length<12)throw Error('Usa una password di almeno 12 caratteri.');const logged=await service.signup(email,password);$('#social-password').value='';if(!logged){note('Controlla la tua email per confermare l’account, poi torna qui e accedi.');return;}}else{await service.login(email,password);$('#social-password').value='';}await loadProfile();note(profile?'Bentornato. Il tuo avatar è pronto.':'Accesso effettuato. Scegli il nome e salva il tuo avatar.');});});
  $('#social-entry-next').onclick=()=>{tab(service?.user&&profile?'visits':'avatar');if(!service?.user)$('#social-email').focus();else if(!profile)$('#social-name').focus();else $('#social-invite').focus();};
  $('#social-reset-password').onclick=()=>run($('#social-reset-password'),async()=>{
    if(!service)throw Error(serviceError);const email=$('#social-email');if(!email.reportValidity())return;
    await service.requestPasswordReset(email.value.trim());note('Se l’indirizzo è registrato, riceverai un link per scegliere una nuova password.');
  });
  $('#social-recovery').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{
    const password=$('#social-new-password').value;
    if(password!==$('#social-password-confirm').value)throw Error('Le due password non coincidono.');
    await service.changePassword(password);$('#social-new-password').value=$('#social-password-confirm').value='';
    recovering=false;$('#social-recovery').hidden=true;await loadProfile();note('Password aggiornata. Puoi riprendere la visita.');
  });});
  function resetRoom(forget=false){connections.stop();poller.stop();room=null;if(forget)bookmark.clear();sender.reset();$('#social-chat button').disabled=false;$('#social-message').value='';unread.reset();messageRows.clear();chatAtBottom=true;clearPresence();$('#social-room-start').hidden=false;$('#social-room-active').hidden=true;$('#social-count').textContent='';updateChatBadge();$('#social-people').replaceChildren();$('#social-messages').replaceChildren();$('#social-report').hidden=true;refreshResume();}
  $('#social-logout').onclick=()=>run($('#social-logout'),async()=>{if(room)try{await service.rpc('leave',{room:room.id});}catch{}resetRoom(true);try{await service.logout();}finally{profile=null;recovering=false;$('#social-recovery').hidden=true;refreshIdentity();}note('Hai lasciato l’account.');});
  function renderState(data){
    const participants=data.participants.filter(p=>safePose(p));
    connections.sync(participants);
    if(!layer&&getScene())layer=createAvatarLayer(getScene(),wake,undefined,{figurine,autori});
    layer?.sync(participants,service.user?.id);
    presentCount=participants.length;$('#social-count').textContent=String(presentCount);
    presence.sync(participants,service.user?.id);
    const ids=new Set(participants.map(p=>p.id)),origin=getPose();
    for(const [id,row] of people)if(!ids.has(id)){row.li.remove();people.delete(id);}
    for(const p of participants){
      let row=people.get(p.id);
      if(!row){
        const li=element('li'),name=element('strong'),location=element('span');location.className='social-person-location';li.append(name,location);
        row={li,name,location};people.set(p.id,row);
        if(p.id!==service.user.id){
          const reach=element('button','Raggiungi'),block=element('button','Blocca'),report=element('button','Segnala');
          reach.type=block.type=report.type='button';
          reach.onclick=()=>run(reach,async()=>{const current=presence.get(p.id);if(!room||!current)throw Error('Presenza non aggiornata. Attendi il prossimo aggiornamento.');if(!reachParticipant)throw Error('Entra nella galleria per raggiungere una persona.');reachParticipant(current);dialog.close();});
          block.onclick=()=>run(block,async()=>{await service.rpc('block',{room:room.id,target:p.id});connections.stopVoice();presence.remove(p.id);row.li.remove();people.delete(p.id);await loadProfile();note('Persona bloccata: avatar e messaggi sono nascosti a entrambi.');});
          report.onclick=()=>{reportTarget=p.id;$('#social-report').hidden=false;$('#social-report-reason').focus();};
          li.append(reach,block,report);row.reach=reach;
        }
        $('#social-people').append(li);
      }
      row.name.textContent=p.name+(p.id===service.user.id?' · tu':'')+(p.wave===true?' · saluta 👋':'');
      row.location.textContent=participantLocation(p,p.id===service.user.id?null:origin);
      if(row.reach)row.reach.setAttribute('aria-label',`Raggiungi ${p.name}`);
    }
    const log=$('#social-messages'),visible=chatVisible();
    const anchor=visible&&!chatAtBottom?[...log.children].find(node=>node.getBoundingClientRect().bottom>log.getBoundingClientRect().top):null;
    const anchorTop=anchor?.getBoundingClientRect().top;
    unread.sync(data.messages,service.user?.id,visible&&chatAtBottom);
    const messageIds=new Set(data.messages.map(m=>m.id));
    for(const [id,row] of messageRows)if(!messageIds.has(id)){row.node.remove();messageRows.delete(id);}
    let cursor=log.firstChild;
    for(const message of data.messages){
      let row=messageRows.get(message.id);
      if(!row){const node=element('p'),name=element('strong'),body=element('span');node.append(name,body);row={node,name,body};messageRows.set(message.id,row);}
      if(row.name.textContent!==message.name+' ')row.name.textContent=message.name+' ';
      if(row.body.textContent!==message.body)row.body.textContent=message.body;
      if(row.node===cursor)cursor=cursor.nextSibling;else log.insertBefore(row.node,cursor);
    }
    if(visible&&chatAtBottom)log.scrollTop=log.scrollHeight;
    else if(anchor?.isConnected)log.scrollTop+=anchor.getBoundingClientRect().top-anchorTop;
    updateChatBadge();
  }
  function clearPresence(){layer?.clear();presence.clear();people.clear();$('#social-people').replaceChildren();presentCount=null;$('#social-count').textContent='';updateChatBadge();}
  const poller=createSocialPoller({
    async request(){const pose=safePose(getPose());if(!pose)throw Error('La galleria sta ancora caricando.');return service.rpc('tick',{room:room.id,position:pose});},
    onData(data){renderState(data);$('#social-connection').textContent=`Collegato · ${data.participants.length} presenti`;},
    onError(error){clearPresence();$('#social-connection').textContent='Connessione interrotta · nuovo tentativo…';if(['ua_room_denied','ua_suspended','ua_room_full'].includes(error.code)||!service?.user){resetRoom(['ua_room_denied','ua_suspended'].includes(error.code));note(error.message,true);refreshIdentity();}},
  });
  const connections=createSocialConnections({service:()=>service,getRoom:()=>room,getPose,onSnapshot:renderState,
    onPoses(poses){const updates=new Map(poses.filter(p=>safePose(p)).map(p=>[p.id,p]));const participants=[...people.keys()].map(id=>presence.get(id)).filter(Boolean).map(p=>({...p,...updates.get(p.id)}));layer?.sync(participants,service.user?.id);connections.sync(participants);},
    pausePolling:()=>poller.stop(),resumePolling:()=>resumeRoom(),onStatus:message=>{$('#social-connection').textContent=message;},
    onVoice(connected,mic){$('#social-voice').textContent=connected?'Scollega voce':'Collega voce';$('#social-mic').hidden=!connected;$('#social-mic').textContent=mic?'Disattiva microfono':'Attiva microfono';$('#social-voice-status').textContent=connected?(mic?'Microfono acceso':'In ascolto · microfono spento'):'Voce scollegata';}});
  connections.available().then(c=>{$('#social-voice').disabled=!c.voice;$('#social-voice-status').textContent=c.voice?'Voce disponibile · microfono spento':'Voce non ancora attiva';});
  $('#social-voice').onclick=()=>run($('#social-voice'),()=>connections.toggleVoice());
  $('#social-mic').onclick=()=>run($('#social-mic'),()=>connections.toggleMicrophone());
  function pauseRoom(message){connections.stop();poller.stop();clearPresence();if(room)$('#social-connection').textContent=message;}
  function resumeRoom(){if(!room||document.hidden)return;if(navigator.onLine===false){pauseRoom('Sei offline · l’incontro riprende quando torna la connessione.');return;}$('#social-connection').textContent='Collegamento in corso…';poller.start();}
  async function activate(next){if(room&&room.id!==next.id)try{await service.rpc('leave',{room:room.id});}catch{}resetRoom();room=next;clearPendingInvite(meetingStorage);refreshEntry();bookmark.remember(room,service.user?.id);refreshResume();$('#social-room-start').hidden=true;$('#social-room-active').hidden=false;$('#social-room-title').textContent=room.name;$('#social-end').hidden=!room.owner;$('#social-share-link').hidden=true;note('Incontro aperto. Torna nella galleria per muoverti insieme agli altri.');resumeRoom();void connections.start();}
  $('#social-resume').onclick=()=>run($('#social-resume'),async()=>{requireAccount();try{await activate(await bookmark.resume(service));}finally{refreshResume();}});
  $('#social-create').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{requireAccount();await activate(await service.rpc('create',{name:$('#social-room-name').value.trim()}));});});
  $('#social-join').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{requireAccount();const invite=inviteCode($('#social-invite').value);if(!invite)throw Error('Inserisci un invito valido.');await activate(await service.rpc('join',{invite}));});});
  $('#social-copy').onclick=()=>run($('#social-copy'),async()=>{const url=invitationURL(room.invite);$('#social-share-link').value=url;try{await navigator.clipboard.writeText(url);note('Invito copiato. Condividilo con chi vuoi incontrare.');}catch{$('#social-share-link').hidden=false;$('#social-share-link').select();note('Copia il link mostrato.');}});
  $('#social-chat').addEventListener('submit',async e=>{
    e.preventDefault();if(sender.busy)return;const button=$('#social-chat button');button.disabled=true;
    try{if(await sender.send())note('Messaggio inviato.');}
    catch(error){note(error.message,true);refreshIdentity();if(!service?.user)resetRoom();}
    finally{button.disabled=sender.busy;}
  });
  $('#social-wave').onclick=()=>run($('#social-wave'),async()=>{if(!room)throw Error('Partecipa prima a un incontro.');await service.rpc('emote',{room:room.id,gesture:'wave'});note('Saluto inviato ai partecipanti.');});
  $('#social-leave').onclick=()=>run($('#social-leave'),async()=>{await service.rpc('leave',{room:room.id});resetRoom(true);note('Hai lasciato l’incontro.');});
  $('#social-end').onclick=()=>run($('#social-end'),async()=>{await service.rpc('close',{room:room.id});resetRoom(true);note('Incontro terminato per tutti.');});
  $('#social-report').addEventListener('submit',e=>{e.preventDefault();run(e.submitter,async()=>{await service.rpc('report',{room:room.id,target:reportTarget,reason:$('#social-report-reason').value.trim()});$('#social-report').hidden=true;$('#social-report-reason').value='';note('Segnalazione registrata per la revisione.');});});
  $('#social-report-cancel').onclick=()=>{$('#social-report').hidden=true;};
  async function loadOffers(){
    const area=$('#social-editions');area.replaceChildren(element('p','Caricamento delle edizioni…'));
    try{if(!service)throw Error(serviceError);const offers=await service.offers(),works=getCatalogue()?.works||[];area.replaceChildren();let count=0;
      for(const offer of offers){const url=offerURL(offer),work=works.find(w=>w.id===offer.work_id);if(!url||!work)continue;count++;const card=element('article'),image=element('img');image.src=work.preview||work.image;image.alt=work.title;image.loading='lazy';const type={print:'Stampa',digital:'Edizione digitale',nft:'NFT'}[offer.kind];card.append(image,element('span',type),element('h4',work.title),element('p',new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(offer.amount_minor/100)),element('p',offer.rights));if(offer.kind==='nft')card.append(element('p',`${offer.chain} · Token ${offer.token_id}`),element('small',`Contratto: ${offer.contract}`));const link=element('a',offer.kind==='nft'?'Vedi su OpenSea ↗':'Vai al pagamento ↗');link.href=url;link.target='_blank';link.rel='noopener noreferrer';card.append(link);area.append(card);}
      if(!count)area.append(element('p','Le opere sono visitabili. Non ci sono ancora edizioni o NFT messi in vendita.'));
    }catch(error){area.replaceChildren(element('p','Disponibilità non verificabile in questo momento. Riprova.'));}
  }
  $('#social-store-refresh').onclick=()=>run($('#social-store-refresh'),loadOffers);
  function tab(name){for(const panel of dialog.querySelectorAll('[data-social-panel]'))panel.hidden=panel.dataset.socialPanel!==name;for(const button of dialog.querySelectorAll('[data-social-tab]'))button.setAttribute('aria-pressed',String(button.dataset.socialTab===name));if(name==='avatar'&&!figurine)startPreview();if(name==='editions')loadOffers();if(name==='visits'&&chatAtBottom&&chatVisible())readLatest();}
  for(const button of dialog.querySelectorAll('[data-social-tab]'))button.onclick=()=>tab(button.dataset.socialTab);
  $('.social-close').onclick=$('#social-return').onclick=()=>dialog.close();
  window.addEventListener('resize',()=>{if(dialog.open)drawPreview();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseRoom('Incontro in pausa · torna qui per ricollegarti.');return;}animatePreview();resumeRoom();});
  window.addEventListener('pagehide',()=>pauseRoom('Incontro in pausa · torna qui per ricollegarti.'));
  window.addEventListener('pageshow',event=>{if(event.persisted)resumeRoom();});
  window.addEventListener('offline',()=>pauseRoom('Sei offline · l’incontro riprende quando torna la connessione.'));
  window.addEventListener('online',resumeRoom);
  if(incoming)$('#social-invite').value=incoming;
  let callbackNotice='';
  if(service&&entry.auth){try{recovering=await service.acceptCallback(entry.auth);$('#social-recovery').hidden=!recovering;$('#social-recovery-account').textContent=service.user?.email||'';callbackNotice=recovering?'Imposta la nuova password qui sopra.':'Email confermata. Scegli il tuo avatar e continua.';}catch(error){callbackNotice=error.message;}finally{entry.auth=null;}}
  refreshIdentity();
  if(service) {
    service.settings().then(settings=>{
      const signup=$('button[name="signup"]');
      signup.disabled=!ISCRIZIONE_APERTA||settings.disable_signup===true||settings.external?.email===false;signup.hidden=signup.disabled;
      $('#social-signup-note').textContent=signup.disabled?'Si entra solo su invito: usa un account già abilitato.':'Per creare un account usa almeno 12 caratteri e conferma l’email ricevuta.';
    }).catch(()=>{$('#social-signup-note').textContent='Registrazioni temporaneamente non verificabili. Riprova più tardi.';});
  }
  if(service?.user)await run(null,loadProfile);
  return {getStatus(){return room?`${room.name} · ${presentCount??0} presenti`:'Visita individuale';},wave(){$('#social-wave').click();},open(){refreshResume();refreshEntry();tab(room||(profile&&incoming)||(profile&&bookmark.read(service?.user?.id))?'visits':'avatar');if(callbackNotice){note(callbackNotice);callbackNotice='';}else if(incoming&&!room)note(service?.user&&profile?'Invito pronto. Premi Partecipa per entrare.':'Completa l’accesso e salva il tuo avatar per partecipare.');},update(dt,time){connections.update(time);return layer?.update(dt,time)||false;}};
}
