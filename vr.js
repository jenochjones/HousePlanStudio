import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $=s=>document.querySelector(s);
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;renderer.xr.enabled=true;
document.body.appendChild(renderer.domElement);

const scene=new THREE.Scene();scene.background=new THREE.Color(0xbfe0ee);
scene.fog=new THREE.Fog(0xbfe0ee,60,220);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.05,500);
camera.position.set(14,10,16);
const rig=new THREE.Group();rig.add(camera);scene.add(rig);
const controls=new OrbitControls(camera,renderer.domElement);
controls.target.set(0,1.5,0);controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.495;

scene.add(new THREE.HemisphereLight(0xffffff,0x8a9a7a,1.0));
const sun=new THREE.DirectionalLight(0xfff2dd,2.1);sun.position.set(25,40,18);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-30;sun.shadow.camera.right=30;sun.shadow.camera.top=30;sun.shadow.camera.bottom=-30;
scene.add(sun);
const ground=new THREE.Mesh(new THREE.CircleGeometry(90,48),
  new THREE.MeshStandardMaterial({color:0x7fae62,roughness:1}));
ground.rotation.x=-Math.PI/2;ground.position.y=-.02;ground.receiveShadow=true;scene.add(ground);

// teleport marker
const marker=new THREE.Mesh(new THREE.RingGeometry(.22,.3,32),
  new THREE.MeshBasicMaterial({color:0xf2a541,side:THREE.DoubleSide}));
marker.rotation.x=-Math.PI/2;marker.position.y=.02;marker.visible=false;scene.add(marker);

let model=null;
function setStatus(t){$('#status').textContent=t;}
async function loadFile(file){
  if(!file)return;
  setStatus('Loading '+file.name+' …');
  try{
    const url=URL.createObjectURL(file);
    const gltf=await new GLTFLoader().loadAsync(url);
    URL.revokeObjectURL(url);
    if(model)scene.remove(model);
    model=gltf.scene;
    const scale=$('#units').value==='ft'?.3048:1;   // feet -> meters for true-to-life VR scale
    model.scale.setScalar(scale);
    model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    // center the house on the origin, sitting on the ground
    const box=new THREE.Box3().setFromObject(model),c=box.getCenter(new THREE.Vector3());
    model.position.set(-c.x,-box.min.y,-c.z);
    scene.add(model);
    const size=box.getSize(new THREE.Vector3());
    setStatus(`Loaded “${file.name}” — about ${size.x.toFixed(1)} × ${size.z.toFixed(1)} m, ${size.y.toFixed(1)} m tall. Press Enter VR.`);
    $('#enterVr').disabled=false;
    rig.position.set(0,0,size.z/2+4);
  }catch(e){setStatus('Could not load that file. Make sure it is a .glb exported from HousePlan Studio. ('+e.message+')');}
}
const drop=$('#drop'),fileInput=$('#file');
drop.onclick=()=>fileInput.click();
fileInput.onchange=()=>loadFile(fileInput.files[0]);
for(const ev of['dragover','dragenter'])drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('over');});
for(const ev of['dragleave','drop'])drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('over');});
drop.addEventListener('drop',e=>loadFile(e.dataTransfer.files[0]));
$('#units').onchange=()=>{if(model)setStatus('Re-upload the model to apply the new unit setting.');};

/* Controllers: laser pointer + trigger teleport */
const raycaster=new THREE.Raycaster(),tempMatrix=new THREE.Matrix4();
const controllers=[];
for(let i=0;i<2;i++){
  const c=renderer.xr.getController(i);
  const line=new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,0),new THREE.Vector3(0,0,-12)]),
    new THREE.LineBasicMaterial({color:0xf2a541}));
  c.add(line);rig.add(c);controllers.push(c);
  c.addEventListener('selectstart',()=>{
    if(marker.visible){rig.position.x=marker.position.x;rig.position.z=marker.position.z;}
  });
}
function updateTeleport(){
  marker.visible=false;
  if(!renderer.xr.isPresenting)return;
  for(const c of controllers){
    tempMatrix.identity().extractRotation(c.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld);
    raycaster.ray.direction.set(0,0,-1).applyMatrix4(tempMatrix);
    const hit=raycaster.intersectObject(ground)[0];
    if(hit&&hit.distance<25){marker.position.set(hit.point.x,.02,hit.point.z);marker.visible=true;break;}
  }
}
/* Thumbsticks: left = move (head-relative), right = snap turn */
let snapCooldown=0;
function updateSticks(dt){
  const session=renderer.xr.getSession();if(!session)return;
  for(const src of session.inputSources){
    const gp=src.gamepad;if(!gp||gp.axes.length<4)continue;
    const [x,y]=[gp.axes[2],gp.axes[3]];
    if(src.handedness==='left'&&(Math.abs(x)>.15||Math.abs(y)>.15)){
      const yaw=new THREE.Euler().setFromQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()),'YXZ').y;
      const speed=3.2*dt,sin=Math.sin(yaw),cos=Math.cos(yaw);
      rig.position.x+=(-sin*-y+cos*x)*speed;
      rig.position.z+=(-cos*-y-sin*x)*speed;
    }
    if(src.handedness==='right'&&Math.abs(x)>.7&&snapCooldown<=0){
      rig.rotation.y-=Math.sign(x)*Math.PI/6;snapCooldown=.35;
    }
  }
  snapCooldown-=dt;
}
$('#enterVr').onclick=async()=>{
  if(!navigator.xr){setStatus('WebXR is not available in this browser. Open this page in the Meta Quest Browser.');return;}
  try{
    if(!await navigator.xr.isSessionSupported('immersive-vr')){
      setStatus('No VR headset found. Open this page in the Meta Quest Browser to enter VR.');return;}
    camera.position.set(0,0,0);controls.enabled=false;
    const session=await navigator.xr.requestSession('immersive-vr',
      {optionalFeatures:['local-floor','bounded-floor']});
    await renderer.xr.setSession(session);
    session.addEventListener('end',()=>{camera.position.set(14,10,16);controls.enabled=true;});
  }catch(e){setStatus('Could not start VR: '+e.message);}
};
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);});
const clock=new THREE.Clock();
renderer.setAnimationLoop(()=>{const dt=Math.min(clock.getDelta(),.05);
  updateSticks(dt);updateTeleport();controls.update();renderer.render(scene,camera);});
