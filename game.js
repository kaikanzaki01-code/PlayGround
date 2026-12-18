import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';

const $=s=>document.querySelector(s), sceneCanvas=$('#scene');
const saveKey='lastToySave', settingsKey='lastToySettings';
let renderer,scene,camera,clock,audioCtx,masterGain;
let gameStarted=false,paused=true,ended=false,hidden=false,crouched=false;
let yaw=0,pitch=0,totalTime=0,fuses=0,tapes=0,powered=false,gateOpen=false;
let keys={},touchStart=null,touchLook=null,moveAxis={x:0,y:0};
const colliders=[],interactables=[],hidingSpots=[];
let gateBars=[];
const spawn=new THREE.Vector3(0,1.7,18), gatePos=new THREE.Vector3(0,0,-20);
const monster={mesh:null,active:false,stun:0};

function initAudio(){if(audioCtx)return;audioCtx=new (window.AudioContext||window.webkitAudioContext)();masterGain=audioCtx.createGain();masterGain.gain.value=.45;masterGain.connect(audioCtx.destination)}
function sound(type='tone'){if(!audioCtx)return;const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type=type==='door'?'sawtooth':'sine';o.frequency.value=type==='door'?55:type==='pickup'?480:220;g.gain.setValueAtTime(.08,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+.25);o.connect(g);g.connect(masterGain);o.start();o.stop(audioCtx.currentTime+.25)}
function toast(text){const el=$('#toast');el.textContent=text;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),2200)}
function speak(text,forced=false){const el=$('#caption');if(!forced&&!$('#captions').checked)return;el.textContent=text;el.classList.add('show');clearTimeout(speak.t);speak.t=setTimeout(()=>el.classList.remove('show'),3200)}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function isMobile(){return matchMedia('(pointer:coarse)').matches}

function mat(color,rough=.85,metal=.05){return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal})}
function box(w,h,d,color,x,y,z,collide=true){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);if(collide)colliders.push({x,z,w,d});return m}
function cylinder(r,h,color,x,y,z){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,12),mat(color));m.position.set(x,y,z);m.castShadow=true;scene.add(m);return m}

function makeTexture(label,bands=false){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');x.fillStyle=bands?'#24302c':'#c1bdad';x.fillRect(0,0,512,512);if(bands){for(let i=0;i<30;i++){x.fillStyle=i%3?'#202a27':'#3a4440';x.fillRect(0,i*18,512,10)}}else{x.fillStyle='#5a5b52';x.font='bold 54px monospace';x.fillText(label,35,90);x.font='20px monospace';x.fillText('HAPPY DREAMS TOYS',35,470)}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t}

function init3D(){
  renderer=new THREE.WebGLRenderer({canvas:sceneCanvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;scene=new THREE.Scene();scene.background=new THREE.Color(0x111714);scene.fog=new THREE.FogExp2(0x111714,.022);camera=new THREE.PerspectiveCamera(74,innerWidth/innerHeight,.08,120);camera.position.copy(spawn);
  clock=new THREE.Clock();resize();addEventListener('resize',resize);
  const hemi=new THREE.HemisphereLight(0x879b91,0x17130f,.42);scene.add(hemi);
  for(const [x,z] of [[0,12],[-12,2],[12,2],[-10,-10],[10,-10],[0,-19]]){const lamp=new THREE.PointLight(0xb6c5a1,22,17,2);lamp.position.set(x,4.2,z);scene.add(lamp);const bulb=new THREE.Mesh(new THREE.SphereGeometry(.12,8,6),new THREE.MeshBasicMaterial({color:0xb6c5a1}));bulb.position.copy(lamp.position);scene.add(bulb)}
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(52,56),new THREE.MeshStandardMaterial({map:makeTexture('',true),roughness:.9}));floor.rotation.x=-Math.PI/2;floor.position.z=-3;floor.receiveShadow=true;scene.add(floor);
  box(52,.8,1,0x292d29,0,.4,22);box(16,.8,1,0x292d29,-18,.4,-25);box(16,.8,1,0x292d29,18,.4,-25);box(1,5,48,0x292d29,-26,2,-2);box(1,5,48,0x292d29,26,2,-2);
  // Factory rooms and corridors
  box(12,5,.7,0x303531,-20,2.5,-5);box(12,5,.7,0x303531,20,2.5,-5);box(.7,5,16,0x303531,-14,2.5,-13);box(.7,5,16,0x303531,14,2.5,-13);
  box(6,5,.7,0x303531,-17,2.5,-20);box(6,5,.7,0x303531,17,2.5,-20);
  box(16,.6,.8,0x606050,0,3.8,-24,false);box(.8,4,1,0x4b4d45,-8,2,-24);box(.8,4,1,0x4b4d45,8,2,-24);
  // Sliding security gate in the central exit passage.
  for(let i=-5;i<=5;i++){const b=new THREE.Mesh(new THREE.BoxGeometry(.24,4,.18),mat(0x5d625d));b.position.set(i*1.35,2,-20);b.castShadow=true;b.receiveShadow=true;scene.add(b);gateBars.push(b)}

  // Environment details
  for(let i=0;i<16;i++){const x=(i%4-1.5)*13,z=-6-Math.floor(i/4)*7;if(i!==5&&i!==10){const d=box(2.4,2.2,2.4,0x3d403a,x,1.1,z,true);d.rotation.y=(i%3-.8)*.2}}
  for(let i=0;i<20;i++){const p=cylinder(.04,1.5,0x7d806e,(Math.random()*44)-22,.75,(Math.random()*48)-24);p.rotation.z=.25+Math.random()*.8}

  makeInteractable('Fusível A',new THREE.Vector3(-10,1,10),'fuse');makeInteractable('Fusível B',new THREE.Vector3(10,1,1),'fuse');makeInteractable('Fusível C',new THREE.Vector3(-10,1,-16),'fuse');
  makeInteractable('Painel elétrico',new THREE.Vector3(0,1.25,-17),'panel');makeInteractable('Portão',gatePos.clone().add(new THREE.Vector3(0,1,-.4)),'gate');
  makeInteractable('Fita VHS 1',new THREE.Vector3(-11,1,14),'tape');makeInteractable('Fita VHS 2',new THREE.Vector3(11,1,2),'tape');makeInteractable('Fita VHS 3',new THREE.Vector3(10,1,-13),'tape');
  for(const p of [new THREE.Vector3(-10,1,-4),new THREE.Vector3(10,1,-10),new THREE.Vector3(10,1,10)]){const c=cylinder(1.5,2,0x40463f,p.x,1,p.z);c.scale.z=.55;hidingSpots.push(p)}

  monster.mesh=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.7,1.8,4,8),mat(0x151918,.7));body.position.y=1.8;body.castShadow=true;monster.mesh.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.55,12,8),mat(0x202b27));head.position.y=3.05;monster.mesh.add(head);const eye=new THREE.Mesh(new THREE.SphereGeometry(.09,8,6),new THREE.MeshBasicMaterial({color:0xb6fff0}));eye.position.set(0,3.1,.5);monster.mesh.add(eye);monster.mesh.position.set(0,0,-13);scene.add(monster.mesh);
  bindUI();animate();
}

function makeInteractable(name,pos,type){const m=new THREE.Mesh(new THREE.BoxGeometry(type==='fuse'||type==='tape'?.35:.8, type==='fuse'||type==='tape'? .35:1.4,.25),mat(type==='fuse'?0xb1a45c:type==='tape'?0x262d29:0x6a4e3d));m.position.copy(pos);m.castShadow=true;scene.add(m);interactables.push({name,pos,type,mesh:m,taken:false})}

function resize(){if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio($('#quality').checked?Math.min(devicePixelRatio,1.7):1);renderer.setSize(innerWidth,innerHeight,false)}
function requestLock(){if(!isMobile()&&sceneCanvas.requestPointerLock)sceneCanvas.requestPointerLock()}
function saveGame(){localStorage.setItem(saveKey,JSON.stringify({position:[camera.position.x,camera.position.y,camera.position.z],yaw,pitch,fuses,tapes,powered,gateOpen}))}
function loadGame(){try{const s=JSON.parse(localStorage.getItem(saveKey));if(!s)return false;camera.position.set(s.position[0],s.position[1],s.position[2]);yaw=s.yaw||0;pitch=s.pitch||0;fuses=s.fuses||0;tapes=s.tapes||0;powered=s.powered||false;gateOpen=s.gateOpen||false;let fuseIndex=0,tapeIndex=0;for(const o of interactables){if(o.type==='fuse'&&fuseIndex++<fuses){o.taken=true;o.mesh.visible=false}if(o.type==='tape'&&tapeIndex++<tapes){o.taken=true;o.mesh.visible=false}}return true}catch{return false}}
function beginGame(cont){initAudio();gameStarted=true;paused=false;hidden=false;crouched=false;ended=false;camera.position.copy(spawn);yaw=0;pitch=0;if(cont)loadGame();else{fuses=0;tapes=0;powered=false;gateOpen=false;monster.active=false;monster.mesh.visible=true;monster.mesh.position.set(-10,0,-13);for(const o of interactables){o.taken=false;o.mesh.visible=true}for(const b of gateBars)b.position.y=2;localStorage.removeItem(saveKey)}$('#menu').classList.add('hidden');$('#menu').classList.remove('visible');$('#hud').classList.remove('hidden');$('#chapter-card').classList.remove('hidden');$('#chapter-card').classList.add('visible');setTimeout(()=>{$('#chapter-card').classList.add('hidden');$('#chapter-card').classList.remove('visible')},2600);speak('A recepção está vazia. Encontre os fusíveis.');updateHUD();if(isMobile())$('#touch-controls').classList.remove('hidden');requestLock()}

function updateHUD(){ $('#fuse-count').textContent=fuses;$('#tape-count').textContent=String(tapes).padStart(2,'0');$('#tape-small').textContent=tapes; if(!powered){$('#objective-text').textContent='Restaurar a energia';$('#objective-sub').textContent=`Recolha os fusíveis · ${fuses}/3`;}else if(!gateOpen){$('#objective-text').textContent='Abrir o portão';$('#objective-sub').textContent='Use o painel elétrico na área norte';}else{$('#objective-text').textContent='Escapar pela saída';$('#objective-sub').textContent='O portão está aberto. Corra.'}}

function toggleHide(){if(!gameStarted||paused)return;const near=hidingSpots.find(p=>camera.position.distanceTo(p)<2.5);if(!near){toast('NÃO HÁ ESCONDERIJO POR PERTO');return}hidden=!hidden;crouched=hidden;$(`#hide-label`).style.opacity=hidden?'1':'0';speak(hidden?'Você prende a respiração.':'Você deixa o esconderijo.')}

function interact(){if(!gameStarted||paused)return;let nearest=null,best=3;for(const o of interactables){if(o.taken)continue;const d=camera.position.distanceTo(o.pos);if(d<best){best=d;nearest=o}}if(!nearest)return;if(nearest.type==='fuse'){nearest.taken=true;nearest.mesh.visible=false;fuses++;sound('pickup');toast('FUSÍVEL ENCONTRADO');speak('Outro mecanismo antigo. Ele ainda funciona.')}if(nearest.type==='tape'){nearest.taken=true;nearest.mesh.visible=false;tapes++;sound('pickup');toast('FITA VHS COLETADA');speak('“Não acorde o rei dos brinquedos.”')}if(nearest.type==='panel'){if(fuses>=3&&!powered){powered=true;sound('door');toast('ENERGIA RESTAURADA');speak('Os geradores voltaram a roncar.')}else toast(`FALTAM ${3-fuses} FUSÍVEIS`)}if(nearest.type==='gate'){if(powered&&!gateOpen){gateOpen=true;sound('door');toast('PORTÃO ABERTO');speak('A saída está aberta. Vá.')}else toast('O PORTÃO NÃO TEM ENERGIA')}updateHUD();saveGame();}

function blockAt(p){if(p.x< -24.5||p.x>24.5||p.z< -23.5||p.z>20)return true;if(!gateOpen&&Math.abs(p.z+20)<.48&&Math.abs(p.x)<7.4)return true;for(const c of colliders){if(Math.abs(p.x-c.x)<c.w/2+.35&&Math.abs(p.z-c.z)<c.d/2+.35)return true}return false}
function movementInput(dt){const running=keys.ShiftLeft||keys.ShiftRight||moveAxis.run;const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-moveAxis.y;const side=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+moveAxis.x;const l=Math.hypot(forward,side)||1;const speed=(hidden?0:crouched?1.7:running?5.2:3.1)*dt;const dx=(-Math.sin(yaw)*forward+Math.cos(yaw)*side)/l*speed;const dz=(-Math.cos(yaw)*forward-Math.sin(yaw)*side)/l*speed;if(!hidden){const nx=camera.position.clone();nx.x+=dx;if(!blockAt(nx))camera.position.x=nx.x;const nz=camera.position.clone();nz.z+=dz;if(!blockAt(nz))camera.position.z=nz.z}camera.position.y=crouched?1.15:1.7+(Math.sin(totalTime*(running?11:7))*0.018*(forward||side?1:0));camera.rotation.set(pitch,yaw,0,'YXZ')}

function updateTarget(){if(!gameStarted||paused)return;let nearest=null,best=2.5;for(const o of interactables){if(o.taken)continue;const d=camera.position.distanceTo(o.pos);if(d<best){best=d;nearest=o}}const h=$('#interact-hint');h.classList.toggle('hidden',!nearest)}
function updateWorld(dt){totalTime+=dt;for(const o of interactables){if(!o.taken&&(o.type==='fuse'||o.type==='tape'))o.mesh.rotation.y+=dt*(o.type==='tape'?1:2)}for(const b of gateBars)b.position.y=THREE.MathUtils.damp(b.position.y,gateOpen?6:2,3,dt);if(powered&&gateOpen){monster.active=false;monster.mesh.visible=false}else{const dist=camera.position.distanceTo(monster.mesh.position);if(powered&&!hidden)monster.active=true;if(monster.active&&!hidden&&dist>1.25){const dir=camera.position.clone().sub(monster.mesh.position);dir.y=0;if(dir.length()>0){dir.normalize();monster.mesh.position.addScaledVector(dir,dt*(powered?2.15:1.15));monster.mesh.lookAt(camera.position.x,1,camera.position.z)} }else if(monster.active&&hidden){monster.mesh.position.z+=dt*.2}else if(dist<1.25&&!hidden){camera.position.copy(spawn);hidden=false;crouched=false;$(`#hide-label`).style.opacity='0';toast('VOCÊ FOI ENCONTRADO');speak('A fábrica te devolveu à recepção.');monster.mesh.position.set(0,0,-13)}}if(gateOpen&&camera.position.z< -21&&camera.position.x>-8&&camera.position.x<8)completeChapter();$('#danger').style.opacity=clamp((5-camera.position.distanceTo(monster.mesh.position))/5,0,.42)}

function completeChapter(){if(ended)return;ended=true;paused=true;saveGame();sound('door');$('#hud').classList.add('hidden');$('#ending').classList.remove('hidden');$('#ending').classList.add('visible');speak('O Rei dos Brinquedos está esperando. Capítulo dois: o Jardim dos Brinquedos.',true)}

function showSettings(){const s=$('#settings');s.classList.remove('hidden');s.classList.add('visible')}
function hideSettings(){const s=$('#settings');s.classList.add('hidden');s.classList.remove('visible')}
function pauseGame(){if(!gameStarted||ended)return;paused=true;$('#pause').classList.remove('hidden');$('#pause').classList.add('visible');document.exitPointerLock?.()}
function resumeGame(){if(ended)return;$('#pause').classList.add('hidden');$('#pause').classList.remove('visible');paused=false;requestLock();if(audioCtx?.state==='suspended')audioCtx.resume()}

function bindUI(){
  $('#new-game').addEventListener('click',()=>{initAudio();beginGame(false)});const cont=$('#continue-game');if(localStorage.getItem(saveKey)){cont.style.opacity='1';cont.addEventListener('click',()=>beginGame(true))}else{cont.style.opacity='.45';cont.addEventListener('click',()=>toast('NENHUM JOGO SALVO'))}
  $('#open-settings').addEventListener('click',showSettings);$('#pause-settings').addEventListener('click',showSettings);document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',hideSettings));
  $('#resume').addEventListener('click',resumeGame);$('#pause-button').addEventListener('click',pauseGame);$('#return-menu').addEventListener('click',()=>{gameStarted=false;paused=true;$('#pause').classList.add('hidden');$('#hud').classList.add('hidden');$('#menu').classList.remove('hidden');$('#menu').classList.add('visible');document.exitPointerLock?.()});$('#ending-menu').addEventListener('click',()=>{localStorage.removeItem(saveKey);ended=false;gameStarted=false;$('#ending').classList.add('hidden');$('#menu').classList.remove('hidden');$('#menu').classList.add('visible')});
  try{const s=JSON.parse(localStorage.getItem(settingsKey)||'{}');if(s.volume!==undefined)$('#volume').value=s.volume;if(s.sensitivity!==undefined)$('#sensitivity').value=s.sensitivity;if(s.captions!==undefined)$('#captions').checked=s.captions;if(s.quality!==undefined)$('#quality').checked=s.quality}catch{}
  $('#volume').addEventListener('input',e=>{if(masterGain)masterGain.gain.setTargetAtTime(Number(e.target.value)/100*.36,audioCtx.currentTime,.05)});document.querySelectorAll('#settings input').forEach(el=>el.addEventListener('change',()=>localStorage.setItem(settingsKey,JSON.stringify({volume:$('#volume').value,sensitivity:$('#sensitivity').value,captions:$('#captions').checked,quality:$('#quality').checked}))));$('#quality').addEventListener('change',resize);
  sceneCanvas.addEventListener('click',()=>{if(gameStarted&&!paused&&!isMobile())requestLock()});document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement===sceneCanvas)$('#pause').classList.add('hidden')});document.addEventListener('mousemove',e=>{if(document.pointerLockElement!==sceneCanvas||paused)return;const s=Number($('#sensitivity').value)*.00014;yaw-=e.movementX*s;pitch=clamp(pitch-e.movementY*s,-1.35,1.35)});
  document.addEventListener('keydown',e=>{keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.repeat)return;if(e.code==='KeyE'||e.code==='Space')interact();if(e.code==='KeyQ')toggleHide();if(e.code==='KeyC'){crouched=!crouched;if(!crouched)hidden=false;$(`#hide-label`).style.opacity=hidden?'1':'0'}if(e.code==='Escape'&&gameStarted&&!paused)pauseGame()});document.addEventListener('keyup',e=>keys[e.code]=false);
  const stick=$('#stick-zone'),knob=$('#stick-knob');stick.addEventListener('pointerdown',e=>{stick.setPointerCapture(e.pointerId);touchStart={id:e.pointerId,x:e.clientX,y:e.clientY};moveStick(e)});stick.addEventListener('pointermove',e=>{if(touchStart?.id===e.pointerId)moveStick(e)});for(const ev of ['pointerup','pointercancel'])stick.addEventListener(ev,e=>{if(touchStart?.id===e.pointerId){touchStart=null;moveAxis={x:0,y:0};knob.style.transform='translate(0,0)'}});function moveStick(e){if(!touchStart)return;const dx=e.clientX-touchStart.x,dy=e.clientY-touchStart.y,len=Math.hypot(dx,dy),scale=Math.min(1,len/42),x=len?dx/len*scale:0,y=len?dy/len*scale:0;moveAxis={x,y:-y};knob.style.transform=`translate(${x*28}px,${y*28}px)`}
  const look=$('#look-zone');look.addEventListener('pointerdown',e=>{look.setPointerCapture(e.pointerId);touchLook={id:e.pointerId,x:e.clientX,y:e.clientY}});look.addEventListener('pointermove',e=>{if(touchLook?.id!==e.pointerId)return;const dx=e.clientX-touchLook.x,dy=e.clientY-touchLook.y,s=Number($('#sensitivity').value)*.00058;yaw-=dx*s;pitch=clamp(pitch-dy*s,-1.2,1.2);touchLook.x=e.clientX;touchLook.y=e.clientY});for(const ev of ['pointerup','pointercancel'])look.addEventListener(ev,e=>{if(touchLook?.id===e.pointerId)touchLook=null});
  $('#touch-interact').addEventListener('pointerdown',e=>{e.preventDefault();interact()});$('#touch-crouch').addEventListener('pointerdown',()=>{crouched=!crouched;if(!crouched)hidden=false});$('#touch-hide').addEventListener('pointerdown',toggleHide);$('#touch-run').addEventListener('pointerdown',()=>moveAxis.run=true);for(const ev of ['pointerup','pointercancel','pointerleave'])$('#touch-run').addEventListener(ev,()=>moveAxis.run=false);
}

function animate(){requestAnimationFrame(animate);if(!renderer||!scene)return;const dt=Math.min(clock.getDelta(),.05);if(gameStarted&&!paused){movementInput(dt);updateTarget();updateWorld(dt);if(Math.floor(totalTime)%5===0&&Math.random()<.004)saveGame()}else if(!gameStarted&&monster.mesh){monster.mesh.position.y=Math.sin(totalTime*1.1)*.025;monster.mesh.rotation.y=Math.sin(totalTime*.22)*.12;totalTime+=dt}renderer.render(scene,camera)}

try{init3D()}catch(err){console.error(err);$('#loading-error').classList.remove('hidden')}
