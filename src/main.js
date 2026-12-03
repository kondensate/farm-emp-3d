import * as THREE from 'three';
import './styles/main.css';

const SAVE_KEY = 'farm-empire-3d-save-v1';
const CROPS = {
  wheat: { name: 'Пшеница', icon: '🌾', seed: 12, sell: 28, grow: 34, color: 0xe7bd4c, xp: 5 },
  carrot: { name: 'Морковь', icon: '🥕', seed: 18, sell: 44, grow: 48, color: 0xf28a32, xp: 7 },
  tomato: { name: 'Помидор', icon: '🍅', seed: 25, sell: 62, grow: 60, color: 0xe64b3c, xp: 9 },
  corn: { name: 'Кукуруза', icon: '🌽', seed: 32, sell: 82, grow: 76, color: 0xf1c94c, xp: 11 },
  strawberry: { name: 'Клубника', icon: '🍓', seed: 40, sell: 110, grow: 92, color: 0xe84d65, xp: 13 },
  pumpkin: { name: 'Тыква', icon: '🎃', seed: 55, sell: 155, grow: 118, color: 0xe98935, xp: 16 },
  sunflower: { name: 'Подсолнух', icon: '🌻', seed: 48, sell: 138, grow: 105, color: 0xf6d34c, xp: 14 },
  potato: { name: 'Картофель', icon: '🥔', seed: 20, sell: 52, grow: 55, color: 0xc49b67, xp: 8 }
};

const initialState = () => ({
  coins: 5000, gems: 100, level: 1, xp: 0,
  x: 0, z: 8, inventory: { wheat: 8, carrot: 4, tomato: 0, corn: 0, strawberry: 0, pumpkin: 0, sunflower: 0, potato: 0 },
  seeds: { wheat: 12, carrot: 6, tomato: 3, corn: 0, strawberry: 0, pumpkin: 0, sunflower: 0, potato: 0 },
  crops: [], animals: [{ type: 'chicken', x: 12, z: 7, productAt: Date.now() + 60000 }],
  buildings: [], vehicle: false, day: 0, weather: 'sunny', quests: { harvest: 0, plant: 0, sold: 0 }, settings: { sound: true, quality: 'auto' }, transactions: []
});

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (saved) return { ...initialState(), ...saved, inventory: { ...initialState().inventory, ...saved.inventory }, seeds: { ...initialState().seeds, ...saved.seeds } };
  } catch (error) { console.warn('Save could not be loaded:', error); }
  return initialState();
}

class FarmGame {
  constructor() {
    this.state = loadState();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd5f2);
    this.scene.fog = new THREE.Fog(0x9bd5f2, 55, 145);
    this.clock = new THREE.Clock();
    this.keys = {};
    this.move = { x: 0, z: 0 };
    this.yaw = 0;
    this.pitch = -0.3;
    this.cameraDistance = 13;
    this.isPointerLocked = false;
    this.actionMode = 'plant';
    this.selectedCrop = 'wheat';
    this.inVehicle = false;
    this.interactables = [];
    this.cropMeshes = new Map();
    this.animalMeshes = [];
    this.lastSave = 0;
    this.dayTime = 0.34;
    this.soundContext = null;
    this.createRenderer();
    this.createWorld();
    this.createPlayer();
    this.createLights();
    this.createUI();
    this.bindInput();
    this.restoreCrops();
    this.animate();
    this.renderUI();
    window.addEventListener('beforeunload', () => this.save());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
  }

  createRenderer() {
    const mobile = matchMedia('(max-width: 760px)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
    this.renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.35 : 1.8));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = !mobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    document.getElementById('game-root').appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 260);
  }

  mat(color, roughness = 0.9) { return new THREE.MeshStandardMaterial({ color, roughness }); }
  addBox(parent, x, y, z, sx, sy, sz, color, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), this.mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = !!opts.shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  addSphere(parent, x, y, z, sx, sy, sz, color, segments = 12) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segments, Math.max(8, segments - 2)), this.mat(color));
    mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.castShadow = true; parent.add(mesh); return mesh;
  }

  createWorld() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 190, 1, 1), this.mat(0x78b967));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; this.scene.add(ground);
    // Decorative grass tufts are batched into one instanced mesh.
    const grassGeo = new THREE.ConeGeometry(0.055, 0.35, 4);
    const grassMat = this.mat(0x4f9d4f);
    const grass = new THREE.InstancedMesh(grassGeo, grassMat, 1250);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 1250; i++) {
      const x = (Math.random() - 0.5) * 170, z = (Math.random() - 0.5) * 170;
      if (Math.abs(x) < 28 && Math.abs(z) < 24) continue;
      dummy.position.set(x, 0.14, z); dummy.rotation.y = Math.random() * Math.PI; dummy.scale.setScalar(0.5 + Math.random() * 0.8); dummy.updateMatrix(); grass.setMatrixAt(i, dummy.matrix);
    }
    grass.instanceMatrix.needsUpdate = true; this.scene.add(grass);

    // Main farm plot and walkable paths.
    this.addBox(this.scene, 0, 0.025, -7, 42, 0.06, 1.8, 0xc7a77a);
    this.addBox(this.scene, -15, 0.03, 1, 1.8, 0.07, 32, 0xc7a77a);
    this.addBox(this.scene, 8, 0.06, 1, 15, 0.12, 12, 0x684d34);
    this.addBox(this.scene, 8, 0.13, 1, 14.2, 0.08, 11.2, 0x795b3b);
    this.addBox(this.scene, 0, 0.07, -17, 15, 0.13, 10, 0x76513a);
    this.addFence(8, 1, 15, 12);
    this.addHouse(-6, -8, 0xe5d0a6, 0x99523b, 1.35, 'ДОМ');
    this.addBarn(11, -11);
    this.addShed(-15, 8);
    this.addGreenhouse(22, 7);
    this.addWell(-13, -10);
    this.addWindmill(29, -17);
    this.addLake(-31, 12);
    this.createOrchard(-31, -22);
    this.createForest();
    this.createVillage();
    this.createFields();
    this.createAnimals();
    this.createClouds();
    this.createBoundary();
    this.addSign(0, -2, 'МОЯ ФЕРМА');
  }

  addFence(cx, cz, width, depth) {
    const postMat = 0xead8b4, railMat = 0xf0dfbd;
    for (let x = -width/2; x <= width/2; x += 2.5) {
      this.addBox(this.scene, cx+x, 0.55, cz-depth/2, 0.16, 1.1, 0.16, postMat);
      this.addBox(this.scene, cx+x, 0.55, cz+depth/2, 0.16, 1.1, 0.16, postMat);
    }
    for (let z = -depth/2; z <= depth/2; z += 2.5) {
      this.addBox(this.scene, cx-width/2, 0.55, cz+z, 0.16, 1.1, 0.16, postMat);
      this.addBox(this.scene, cx+width/2, 0.55, cz+z, 0.16, 1.1, 0.16, postMat);
    }
    for (const y of [0.35, 0.85]) {
      this.addBox(this.scene, cx, y, cz-depth/2, width, 0.12, 0.12, railMat);
      this.addBox(this.scene, cx, y, cz+depth/2, width, 0.12, 0.12, railMat);
      this.addBox(this.scene, cx-width/2, y, cz, 0.12, 0.12, depth, railMat);
      this.addBox(this.scene, cx+width/2, y, cz, 0.12, 0.12, depth, railMat);
    }
  }

  addHouse(x, z, wall, roof, scale = 1, label = 'ДОМ') {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); this.scene.add(g);
    this.addBox(g, 0, 1.35, 0, 7, 2.7, 5, wall, { shadow: true });
    const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.6, 4), this.mat(roof));
    roofMesh.position.set(0, 3.9, 0); roofMesh.rotation.y = Math.PI/4; roofMesh.scale.z = 0.78; roofMesh.castShadow = true; g.add(roofMesh);
    this.addBox(g, 0, 1, 2.56, 1.15, 2, 0.12, 0x70462f);
    for (const wx of [-2.2, 2.2]) {
      this.addBox(g, wx, 1.85, 2.57, 0.9, 0.85, 0.12, 0x8dd3e7);
      this.addBox(g, wx, 1.85, 2.65, 0.08, 0.95, 0.06, 0xf5ebd4);
    }
    this.addBox(g, 0, 0.12, 3.8, 3.2, 0.24, 1.6, 0xc7a77a);
    this.addLabel(g, 0, 5.15, 0, label);
    this.interactables.push({ x, z, radius: 5, type: 'house', label });
  }

  addBarn(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); this.scene.add(g);
    this.addBox(g, 0, 2.3, 0, 10, 4.6, 7, 0xb9473c, { shadow: true });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.7, 3.1, 4), this.mat(0x693c32));
    roof.position.set(0, 5.5, 0); roof.rotation.y = Math.PI/4; roof.castShadow = true; g.add(roof);
    this.addBox(g, 0, 1.6, 3.56, 3.8, 3.2, 0.14, 0xf2d9b2);
    this.addBox(g, 0, 1.6, 3.68, 0.16, 3.2, 0.08, 0xb9473c);
    this.addLabel(g, 0, 6.7, 0, 'АМБАР');
    this.interactables.push({ x, z, radius: 7, type: 'barn', label: 'Амбар' });
  }

  addShed(x, z) {
    this.addHouse(x, z, 0xd8c49a, 0x526d7d, 0.72, 'ГАРАЖ');
    this.interactables.push({ x, z, radius: 5, type: 'garage', label: 'Гараж' });
  }

  addGreenhouse(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); this.scene.add(g);
    this.addBox(g, 0, 1.6, 0, 10, 0.18, 7, 0x65834d);
    for (const x1 of [-4.7, 4.7]) for (const z1 of [-3.2, 3.2]) this.addBox(g, x1, 1.6, z1, 0.12, 3.2, 0.12, 0xe3eee0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(10, 0.12, 7), new THREE.MeshStandardMaterial({ color:0xb8e7dd, transparent:true, opacity:0.36, roughness:0.2 }));
    roof.position.y = 3.1; g.add(roof);
    this.addLabel(g, 0, 4, 0, 'ТЕПЛИЦА');
    this.interactables.push({ x, z, radius: 6, type: 'greenhouse', label: 'Теплица' });
  }

  addWell(x, z) {
    const g = new THREE.Group(); g.position.set(x,0,z); this.scene.add(g);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05,1.2,0.9,12), this.mat(0xb4a38c)); base.position.y=.45; g.add(base);
    this.addBox(g, 0, 1.6, 0, 2.6, .18, .18, 0x765037);
    this.addBox(g, 0, 2.25, 0, .18, 1.4, .18, 0x765037);
    this.addLabel(g, 0, 3.1, 0, 'КОЛОДЕЦ');
  }

  addWindmill(x,z) {
    const g = new THREE.Group(); g.position.set(x,0,z); this.scene.add(g);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.3,2,7,8), this.mat(0xe4ddc8)); tower.position.y=3.5; g.add(tower);
    const hub = this.addSphere(g,0,6.6,1.2,.35,.35,.35,0x765037);
    for(let i=0;i<4;i++){const blade=this.addBox(g,0,6.6,1.45,0.38,4,0.2,0xf5e8cd); blade.rotation.z=i*Math.PI/2;}
    this.addLabel(g,0,8.3,0,'МЕЛЬНИЦА');
  }

  addLake(x,z) {
    const water = new THREE.Mesh(new THREE.CircleGeometry(12,48), new THREE.MeshStandardMaterial({color:0x56b9d1,roughness:.25,metalness:.08}));
    water.rotation.x=-Math.PI/2; water.position.set(x,.04,z); water.scale.set(1.25,.78,1); this.scene.add(water);
    const bank = new THREE.Mesh(new THREE.RingGeometry(11.6,13.2,48),this.mat(0xcab78b)); bank.rotation.x=-Math.PI/2; bank.position.set(x,.03,z); bank.scale.set(1.25,.78,1); this.scene.add(bank);
    this.addBox(this.scene,x+12,.35,z,9,.35,1.4,0x9a7046);
    this.addLabel(this.scene,x,1,z,'ОЗЕРО');
  }

  addTree(x,z,scale=1) {
    const trunk=this.addBox(this.scene,x,.9*scale,z,.55*scale,1.8*scale,.55*scale,0x805133);
    const crown=this.addSphere(this.scene,x,2.4*scale,z,1.5*scale,1.7*scale,1.5*scale,0x3f8e4c,10);
    crown.position.y=2.3*scale;
    const crown2=this.addSphere(this.scene,x-.75*scale,2.1*scale,z+.15*scale,1.0*scale,1.1*scale,1.0*scale,0x62a956,10);
    crown2.position.y=2.4*scale;
  }

  createOrchard(x,z) {
    for(let r=0;r<3;r++) for(let c=0;c<4;c++){
      const tx=x+c*5, tz=z+r*5; this.addTree(tx,tz,.9);
      const fruitColor=[0xd8483f,0xe5bc4e,0x7951a5][(r+c)%3];
      for(let f=0;f<3;f++) this.addSphere(this.scene,tx+(Math.random()-.5)*1.5,2.7+Math.random()*.6,tz+(Math.random()-.5)*1.5,.18,.18,.18,fruitColor,8);
    }
    this.addLabel(this.scene,x+7,5,z-3,'ФРУКТОВЫЙ САД');
  }

  createForest() {
    for(let i=0;i<95;i++){
      const angle=Math.random()*Math.PI*2, radius=52+Math.random()*27;
      this.addTree(Math.cos(angle)*radius,Math.sin(angle)*radius,.7+Math.random()*.75);
    }
  }

  createVillage() {
    const positions=[[-48,-31],[-56,-22],[-47,-12],[-59,-4],[-44,0]];
    positions.forEach((p,i)=>this.addHouse(p[0],p[1],[0xe3caa5,0xd7d8bd,0xe7c69b][i%3],[0x9c5e44,0x526d7d,0x7d6346][i%3],.65,'ДЕРЕВНЯ'));
    this.addBox(this.scene,-51,.05,-17,2,.1,45,0xc3a77c);
  }

  createFields() {
    for(let row=0;row<5;row++) {
      this.addBox(this.scene,-12,.14,-17+row*2.15,13,.12,1.75,0x8b6842);
      for(let col=0;col<9;col++) {
        const x=-17+col*1.25,z=-17+row*2.15;
        this.addBox(this.scene,x,.23,z,.07,.08,1.1,0x6a4e32);
      }
    }
    this.addLabel(this.scene,-11,2,-23,'ПОЛЯ');
  }

  createAnimals() {
    this.spawnAnimalModel('chicken',12,7);
    this.spawnAnimalModel('cow',20,17);
    this.spawnAnimalModel('sheep',24,18);
    this.spawnAnimalModel('duck',-25,17);
  }

  spawnAnimalModel(type,x,z) {
    const g=new THREE.Group(); g.position.set(x,0,z); this.scene.add(g);
    const white=type==='cow'||type==='sheep'||type==='duck'?0xf3eee2:0xe9c9a0;
    this.addSphere(g,0,.8,0,.8,.58,.48,white,12);
    this.addSphere(g,.55,1.18,.05,.38,.38,.34,white,12);
    if(type==='cow') {
      this.addSphere(g,-.1,.85,.39,.25,.24,.1,0x4a3c35);
      for(const hx of [-.75,.75]) {this.addSphere(g,hx,1.5,.05,.1,.24,.1,0xe9ddc9);this.addSphere(g,hx,1.68,.05,.08,.08,.08,0x765037);}
    }
    if(type==='chicken'||type==='duck') {
      this.addSphere(g,.8,1.2,.2,.1,.1,.18,type==='duck'?0xe9a33e:0xf0a444);
      this.addSphere(g,.62,1.3,.32,.045,.045,.045,0x25231f);
      this.addSphere(g,.56,1.48,.02,.1,.2,.1,0xc84d42);
    }
    for(const lx of [-.45,.42]) for(const lz of [-.25,.25]) this.addBox(g,lx,.28,lz,.13,.55,.13,0x806044);
    this.animalMeshes.push({group:g,type,x,z,phase:Math.random()*7});
  }

  createClouds() {
    this.clouds=[];
    for(let i=0;i<12;i++){
      const g=new THREE.Group(); g.position.set((Math.random()-.5)*150,23+Math.random()*15,(Math.random()-.5)*130); this.scene.add(g);
      for(let j=0;j<5;j++) this.addSphere(g,(j-2)*1.6,Math.random()*.8,Math.random()*.8,2.5,1.2,1.6,0xffffff,10);
      this.clouds.push(g);
    }
  }

  createBoundary() {
    const boundary=new THREE.Mesh(new THREE.RingGeometry(91,93,96),new THREE.MeshBasicMaterial({color:0x4e8d55,side:THREE.DoubleSide}));
    boundary.rotation.x=-Math.PI/2; boundary.position.y=.07; this.scene.add(boundary);
  }

  addLabel(parent,x,y,z,text) {
    const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=128;
    const ctx=canvas.getContext('2d'); ctx.fillStyle='rgba(58,48,36,.78)'; ctx.roundRect(10,10,492,108,24); ctx.fill();
    ctx.fillStyle='#fff7e7'; ctx.font='bold 48px system-ui'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(text,256,64);
    const tex=new THREE.CanvasTexture(canvas); const m=new THREE.Mesh(new THREE.PlaneGeometry(5,1.25),new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));
    m.position.set(x,y,z); m.rotation.y=0; parent.add(m); return m;
  }

  addSign(x,z,text) {
    this.addBox(this.scene,x,.9,z,.25,1.8,.25,0x795337);
    const board=this.addBox(this.scene,x,1.8,z,.2,.8,3,0xc99a5c); board.rotation.y=Math.PI/2;
    this.addLabel(this.scene,x,2.8,z,text);
  }

  createPlayer() {
    this.player=new THREE.Group(); this.scene.add(this.player);
    this.body=new THREE.Group(); this.player.add(this.body);
    this.addSphere(this.body,0,1.35,0,.47,.63,.3,0x4f86c6,14);
    this.addSphere(this.body,0,2.15,0,.38,.38,.37,0xf0c69d,14);
    this.addSphere(this.body,0,2.55,0,.48,.16,.46,0xd5a64d,14);
    this.addBox(this.body,0,2.38,0,.9,.13,.86,0xd5a64d);
    this.addBox(this.body,-.18,.52,0,.22,.85,.25,0x634d3d);
    this.addBox(this.body,.18,.52,0,.22,.85,.25,0x634d3d);
    this.arms=[];
    for(const side of [-1,1]) {
      const arm=new THREE.Group(); arm.position.set(side*.48,1.7,0); this.body.add(arm);
      this.addBox(arm,0,-.25,0,.2,.65,.22,0x4f86c6);
      this.arms.push(arm);
    }
    this.player.position.set(this.state.x,0,this.state.z);
  }

  createLights() {
    this.ambient=new THREE.HemisphereLight(0xe8f7ff,0x688d4c,2.0); this.scene.add(this.ambient);
    this.sun=new THREE.DirectionalLight(0xfff0d2,2.5); this.sun.position.set(-35,55,30); this.sun.castShadow=true;
    this.sun.shadow.mapSize.set(1024,1024); this.sun.shadow.camera.left=-55; this.sun.shadow.camera.right=55; this.sun.shadow.camera.top=55; this.sun.shadow.camera.bottom=-55;
    this.sun.shadow.bias=-.00015; this.scene.add(this.sun); this.scene.add(this.sun.target);
  }

  restoreCrops() {
    for(const crop of this.state.crops) this.createCropMesh(crop);
  }

  createCropMesh(crop) {
    const data=CROPS[crop.type]; if(!data) return;
    const g=new THREE.Group(); g.position.set(crop.x,.2,crop.z); this.scene.add(g);
    const stage=Math.min(3,Math.floor((Date.now()-crop.plantedAt)/(data.grow*1000/3)));
    const height=[.18,.45,.8,1.15][stage] * (crop.giant?1.7:1);
    const stem=this.addBox(g,0,height/2,0,.12,height,.12,0x4b963e);
    const leaf=this.addSphere(g,.25,height*.6,0,.32,.12,.17,0x55a94a,8); leaf.rotation.z=-.3;
    const leaf2=this.addSphere(g,-.24,height*.48,0,.3,.11,.17,0x65b451,8); leaf2.rotation.z=.3;
    if(stage>=2) this.addSphere(g,0,height*.85,0,.23,.25,.23,data.color,10);
    if(stage>=3) {
      for(let i=0;i<3;i++){const fruit=this.addSphere(g,(i-1)*.28,height*.8+(i%2)*.16,.13,.2,.22,.2,data.color,10);}
    }
    this.cropMeshes.set(crop.id,{group:g,stage});
  }

  updateCropVisuals() {
    for(const crop of this.state.crops) {
      const data=CROPS[crop.type], stage=Math.min(3,Math.floor((Date.now()-crop.plantedAt)/(data.grow*1000/3)));
      const entry=this.cropMeshes.get(crop.id);
      if(!entry||entry.stage!==stage){if(entry)this.scene.remove(entry.group);this.cropMeshes.delete(crop.id);this.createCropMesh(crop);}
    }
  }

  bindInput() {
    window.addEventListener('resize',()=>{this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);});
    window.addEventListener('keydown',e=>{this.keys[e.code]=true;if(['Space','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();if(e.code==='KeyE')this.interact();if(e.code==='KeyF')this.toggleVehicle();if(e.code==='Space')this.jump();if(e.code==='Digit1')this.setMode('plant');if(e.code==='Digit2')this.setMode('water');if(e.code==='Digit3')this.setMode('harvest');});
    window.addEventListener('keyup',e=>this.keys[e.code]=false);
    const canvas=this.renderer.domElement;
    canvas.addEventListener('click',e=>{if(e.pointerType==='mouse'&&e.detail>0)this.performAction();});
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    let lastX=0,lastY=0,touching=false;
    canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){lastX=e.clientX;lastY=e.clientY;touching=true;}});
    canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch'&&touching){const dx=e.clientX-lastX,dy=e.clientY-lastY;this.yaw-=dx*.006;this.pitch=THREE.MathUtils.clamp(this.pitch-dy*.004,-.85,.1);lastX=e.clientX;lastY=e.clientY;}});
    canvas.addEventListener('pointerup',()=>touching=false);
    this.createMobileControls();
  }

  createMobileControls() {
    const root=document.getElementById('ui-root');
    const mobile=document.createElement('div'); mobile.className='mobile-controls'; mobile.innerHTML=`
      <div class="stick" id="stick"><div class="stick-knob" id="stick-knob"></div></div>
      <div class="mobile-actions"><button data-act="jump">⬆</button><button data-act="action">✋</button><button data-act="interact">E</button><button data-act="vehicle">🚜</button></div>`;
    root.appendChild(mobile);
    const stick=mobile.querySelector('#stick'),knob=mobile.querySelector('#stick-knob');
    let active=false,center={x:0,y:0};
    stick.addEventListener('pointerdown',e=>{active=true;center={x:stick.getBoundingClientRect().left+stick.clientWidth/2,y:stick.getBoundingClientRect().top+stick.clientHeight/2};stick.setPointerCapture(e.pointerId);});
    stick.addEventListener('pointermove',e=>{if(!active)return;let dx=e.clientX-center.x,dy=e.clientY-center.y;const len=Math.hypot(dx,dy),max=39;if(len>max){dx=dx/len*max;dy=dy/len*max;}knob.style.transform=`translate(${dx}px,${dy}px)`;this.move.x=dx/max;this.move.z=dy/max;});
    const reset=()=>{active=false;knob.style.transform='translate(0,0)';this.move.x=0;this.move.z=0;};
    stick.addEventListener('pointerup',reset);stick.addEventListener('pointercancel',reset);
    mobile.querySelectorAll('button').forEach(btn=>btn.addEventListener('click',()=>{const a=btn.dataset.act;if(a==='jump')this.jump();if(a==='action')this.performAction();if(a==='interact')this.interact();if(a==='vehicle')this.toggleVehicle();}));
  }

  createUI() {
    const root=document.getElementById('ui-root');
    root.innerHTML=`
      <header class="topbar">
        <div class="profile glass"><div class="avatar">👩‍🌾</div><div class="profile-info"><b>Фермер</b><span>Уровень <strong id="level">1</strong></span><div class="xp"><i id="xpbar"></i></div></div></div>
        <div class="resources"><div class="resource glass">🪙 <b id="coins">5 000</b></div><div class="resource glass">💎 <b id="gems">100</b></div></div>
        <div class="top-actions"><button class="icon-btn glass" data-panel="map" title="Карта">🗺️</button><button class="icon-btn glass" data-panel="settings" title="Настройки">⚙️</button></div>
      </header>
      <div class="left-tools glass"><div class="weather" id="weather">☀️ Солнечно</div><div id="clock">08:00 • Весна</div><div class="tool-row"><button class="tool active" data-mode="plant">🌱<small>Сажать</small></button><button class="tool" data-mode="water">💧<small>Полить</small></button><button class="tool" data-mode="harvest">🧺<small>Сбор</small></button></div></div>
      <div class="right-menu"><button class="menu-btn glass" data-panel="inventory">🎒<span>Инвентарь</span></button><button class="menu-btn glass" data-panel="shop">🏪<span>Магазин</span></button><button class="menu-btn glass" data-panel="animals">🐮<span>Животные</span></button><button class="menu-btn glass" data-panel="quests">📜<span>Задания</span></button><button class="menu-btn glass" data-panel="garage">🚜<span>Гараж</span></button><button class="menu-btn glass" data-panel="build">🏡<span>Строить</span></button></div>
      <div class="bottom-bar glass"><div class="seed-select" id="seed-select"></div><div class="bottom-actions"><button id="action-button" class="primary-btn">🌱 Посадить</button><button id="save-button" class="round-btn" title="Сохранить">💾</button></div></div>
      <div id="toast" class="toast"></div><div id="panel-layer"></div>
      <div class="help glass">WASD — движение · Shift — бег · Space — прыжок · E — взаимодействие · 1/2/3 — инструменты</div>`;
    root.querySelectorAll('[data-panel]').forEach(b=>b.addEventListener('click',()=>this.openPanel(b.dataset.panel)));
    root.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>this.setMode(b.dataset.mode)));
    root.querySelector('#action-button').addEventListener('click',()=>this.performAction());
    root.querySelector('#save-button').addEventListener('click',()=>{this.save();this.toast('Игра сохранена!');});
    this.renderSeeds();
  }

  renderSeeds() {
    const box=document.getElementById('seed-select');
    box.innerHTML=Object.entries(CROPS).map(([id,c])=>`<button class="seed ${id===this.selectedCrop?'selected':''}" data-seed="${id}" title="${c.name}"><span>${c.icon}</span><small>${this.state.seeds[id]||0}</small></button>`).join('');
    box.querySelectorAll('[data-seed]').forEach(b=>b.addEventListener('click',()=>{this.selectedCrop=b.dataset.seed;this.renderSeeds();}));
  }

  setMode(mode) {
    this.actionMode=mode;
    document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));
    document.getElementById('action-button').textContent=({plant:'🌱 Посадить',water:'💧 Полить',harvest:'🧺 Собрать'})[mode];
  }

  renderUI() {
    document.getElementById('level').textContent=this.state.level;
    document.getElementById('coins').textContent=this.state.coins.toLocaleString('ru-RU');
    document.getElementById('gems').textContent=this.state.gems;
    const need=this.xpForLevel(this.state.level);document.getElementById('xpbar').style.width=Math.min(100,this.state.xp/need*100)+'%';
    document.getElementById('clock').textContent=this.getClockLabel();
    document.getElementById('weather').textContent=this.state.weather==='sunny'?'☀️ Солнечно':this.state.weather==='rain'?'🌧️ Дождь':'🌫️ Туман';
  }

  xpForLevel(level){return Math.floor(45+level*level*18);}
  addXP(amount){
    this.state.xp+=amount;
    while(this.state.level<100&&this.state.xp>=this.xpForLevel(this.state.level)){this.state.xp-=this.xpForLevel(this.state.level);this.state.level++;this.toast('Новый уровень: '+this.state.level+'! 🎉');this.state.coins+=this.state.level*100;}
    this.renderUI();
  }

  performAction() {
    const target=this.findNearbyCrop();
    if(this.actionMode==='plant'){
      if(target){this.toast('Здесь уже что-то растёт');return;}
      const seed=this.state.seeds[this.selectedCrop]||0;
      if(seed<=0){this.toast('Семена закончились — загляните в магазин');return;}
      const pos=this.getActionPosition();
      if(Math.abs(pos.x)>24||Math.abs(pos.z)>24){this.toast('Сажать можно только на территории полей');return;}
      const crop={id:crypto.randomUUID(),type:this.selectedCrop,x:Math.round(pos.x*2)/2,z:Math.round(pos.z*2)/2,plantedAt:Date.now(),wateredAt:0,giant:Math.random()<.025};
      this.state.seeds[this.selectedCrop]--;this.state.crops.push(crop);this.createCropMesh(crop);this.state.quests.plant++;this.addXP(2);this.renderSeeds();this.toast('Посажено: '+CROPS[crop.type].name+(crop.giant?' ✨ Редкий гигант!':''));this.save();
    } else if(this.actionMode==='water'){
      if(!target){this.toast('Подойдите к растению ближе');return;}
      target.wateredAt=Date.now();this.addXP(1);this.toast('Растение полито 💧');this.save();
    } else if(this.actionMode==='harvest'){
      if(!target){this.toast('Подойдите к зрелому растению');return;}
      const data=CROPS[target.type],stage=Math.min(3,Math.floor((Date.now()-target.plantedAt)/(data.grow*1000/3)));
      if(stage<3){this.toast('Урожай ещё растёт');return;}
      const count=target.giant?5:1;this.state.inventory[target.type]=(this.state.inventory[target.type]||0)+count;
      this.state.crops=this.state.crops.filter(c=>c.id!==target.id);const m=this.cropMeshes.get(target.id);if(m)this.scene.remove(m.group);this.cropMeshes.delete(target.id);
      this.state.quests.harvest+=count;this.addXP(data.xp*count);this.toast(`Собрано: ${data.name} ×${count}`);this.renderSeeds();this.save();
    }
    this.renderUI();
  }

  getActionPosition() {
    const forward=new THREE.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
    return {x:this.player.position.x+forward.x*2,z:this.player.position.z+forward.z*2};
  }

  findNearbyCrop() {
    const p=this.getActionPosition();let best=null,dist=2.5;
    for(const c of this.state.crops){const d=Math.hypot(c.x-p.x,c.z-p.z);if(d<dist){best=c;dist=d;}}
    return best;
  }

  findInteractable() {
    let found=null,distance=Infinity;
    for(const item of this.interactables){const d=Math.hypot(item.x-this.player.position.x,item.z-this.player.position.z);if(d<item.radius&&d<distance){found=item;distance=d;}}
    return found;
  }

  interact() {
    const item=this.findInteractable();
    if(item){if(item.type==='garage')this.openPanel('garage');else if(item.type==='barn')this.openPanel('animals');else if(item.type==='greenhouse')this.openPanel('shop');else this.toast('Добро пожаловать: '+item.label);return;}
    const animal=this.animalMeshes.find(a=>Math.hypot(a.x-this.player.position.x,a.z-this.player.position.z)<4);
    if(animal){this.feedAnimal(animal);return;}
    this.toast('Рядом нет объектов для взаимодействия');
  }

  feedAnimal(animal) {
    if((this.state.inventory.wheat||0)<1){this.toast('Нужна пшеница для корма');return;}
    this.state.inventory.wheat--;this.addXP(4);this.toast('Животное довольно! ❤️');this.save();
  }

  jump(){if(this.player.position.y<=.03)this.jumpVelocity=6.5;}

  toggleVehicle(){
    if(!this.state.vehicle){this.openPanel('garage');return;}
    this.inVehicle=!this.inVehicle;this.toast(this.inVehicle?'Вы за рулём трактора 🚜':'Вы вышли из трактора');
  }

  openPanel(name) {
    const layer=document.getElementById('panel-layer');
    const titles={inventory:'Инвентарь',shop:'Фермерский магазин',settings:'Настройки',map:'Карта фермы',quests:'Задания',garage:'Гараж и техника',animals:'Животные',build:'Строительство'};
    let content='';
    if(name==='inventory'){
      content='<h3>Запасы фермы</h3><div class="item-grid">'+Object.entries(CROPS).map(([id,c])=>`<div class="item-card"><span>${c.icon}</span><b>${c.name}</b><small>Урожай: ${this.state.inventory[id]||0} · Семена: ${this.state.seeds[id]||0}</small><button data-sell="${id}">Продать всё</button></div>`).join('')+'</div>';
    } else if(name==='shop'){
      content='<h3>Семена</h3><div class="item-grid">'+Object.entries(CROPS).map(([id,c])=>`<div class="item-card"><span>${c.icon}</span><b>${c.name}</b><small>Рост: ${c.grow} сек. · Продажа: ${c.sell} 🪙</small><button data-buy-seed="${id}">Купить семена · ${c.seed} 🪙</button></div>`).join('')+'</div><h3>Фермерские товары</h3><div class="item-card"><span>🐔</span><b>Курица</b><small>Производит яйца</small><button data-buy-animal="chicken">Купить · 450 🪙</button></div>';
    } else if(name==='settings'){
      content=`<h3>Настройки игры</h3><label class="setting-row">Звуковые эффекты <input id="sound-toggle" type="checkbox" ${this.state.settings.sound?'checked':''}></label><label class="setting-row">Качество графики <select id="quality"><option value="auto">Авто</option><option value="high">Высокое</option><option value="low">Экономное</option></select></label><button class="danger" id="reset-save">Сбросить сохранение</button>`;
    } else if(name==='map'){
      content='<h3>Исследуйте свою ферму</h3><div class="map-preview"><div class="map-house">🏡</div><div class="map-barn">🏠</div><div class="map-field">🌱🌱🌱</div><div class="map-lake">💧</div><div class="map-orchard">🌳🌳🌳</div><div class="map-player">📍</div></div><p>Дом · Амбар · Поля · Озеро · Сад · Лес · Деревня</p>';
    } else if(name==='quests'){
      const goals=[['Посадить 5 растений',this.state.quests.plant,5,'seed'],['Собрать 10 урожаев',this.state.quests.harvest,10,'harvest'],['Продать 100 товаров',this.state.quests.sold,100,'sell']];
      content='<h3>Ежедневные поручения</h3>'+goals.map(([title,value,goal,id])=>`<div class="quest"><b>${title}</b><span>${Math.min(value,goal)} / ${goal}</span><div class="quest-bar"><i style="width:${Math.min(100,value/goal*100)}%"></i></div>${value>=goal?'<small>Выполнено</small>':''}</div>`).join('');
    } else if(name==='garage'){
      content='<h3>Техника</h3><div class="item-card"><span>🚜</span><b>Маленький трактор</b><small>Скорость +35% · Можно ездить по ферме</small><button id="buy-tractor">'+(this.state.vehicle?'Уже куплен':'Купить · 2 500 🪙')+'</button></div>';
    } else if(name==='animals'){
      content='<h3>Ваше хозяйство</h3><div class="item-grid">'+this.animalMeshes.map(a=>`<div class="item-card"><span>${({cow:'🐄',chicken:'🐔',sheep:'🐑',duck:'🦆'}[a.type])}</span><b>${({cow:'Корова',chicken:'Курица',sheep:'Овца',duck:'Утка'}[a.type])}</b><small>Здоровье: отличное · Корм: нужен</small><button data-feed="1">Покормить пшеницей</button></div>`).join('')+'</div>';
    } else if(name==='build'){
      content='<h3>Улучшение фермы</h3><div class="item-grid"><div class="item-card"><span>🌷</span><b>Цветочная клумба</b><small>Украшает двор</small><button data-build="flower">Построить · 250 🪙</button></div><div class="item-card"><span>🪵</span><b>Новый забор</b><small>Уютный деревянный забор</small><button data-build="fence">Построить · 400 🪙</button></div><div class="item-card"><span>🌳</span><b>Фруктовое дерево</b><small>Расширьте сад</small><button data-build="tree">Посадить · 300 🪙</button></div></div>';
    }
    layer.innerHTML=`<div class="panel-backdrop"><section class="panel glass"><header><h2>${titles[name]}</h2><button class="close-panel">✕</button></header><div class="panel-content">${content}</div></section></div>`;
    layer.querySelector('.close-panel').addEventListener('click',()=>layer.innerHTML='');
    layer.querySelector('.panel-backdrop').addEventListener('click',e=>{if(e.target.classList.contains('panel-backdrop'))layer.innerHTML='';});
    layer.querySelectorAll('[data-buy-seed]').forEach(b=>b.addEventListener('click',()=>this.buySeeds(b.dataset.buySeed)));
    layer.querySelectorAll('[data-sell]').forEach(b=>b.addEventListener('click',()=>this.sellCrop(b.dataset.sell)));
    layer.querySelectorAll('[data-buy-animal]').forEach(b=>b.addEventListener('click',()=>this.buyAnimal()));
    layer.querySelectorAll('[data-feed]').forEach(b=>b.addEventListener('click',()=>this.feedAnimal(this.animalMeshes[0])));
    layer.querySelectorAll('[data-build]').forEach(b=>b.addEventListener('click',()=>this.buildDecoration(b.dataset.build)));
    const tractor=layer.querySelector('#buy-tractor');if(tractor)tractor.addEventListener('click',()=>this.buyTractor());
    const sound=layer.querySelector('#sound-toggle');if(sound)sound.addEventListener('change',()=>{this.state.settings.sound=sound.checked;this.save();});
    const quality=layer.querySelector('#quality');if(quality){quality.value=this.state.settings.quality;quality.addEventListener('change',()=>{this.state.settings.quality=quality.value;this.renderer.setPixelRatio(Math.min(devicePixelRatio,quality.value==='low'?0.8:quality.value==='high'?2:1.35));this.save();});}
    const reset=layer.querySelector('#reset-save');if(reset)reset.addEventListener('click',()=>{if(confirm('Удалить весь прогресс и начать заново?')){localStorage.removeItem(SAVE_KEY);location.reload();}});
  }

  buySeeds(id) {
    const c=CROPS[id],qty=5,cost=c.seed*qty;if(this.state.coins<cost){this.toast('Недостаточно монет');return;}
    this.state.coins-=cost;this.state.seeds[id]=(this.state.seeds[id]||0)+qty;this.record('Покупка семян',-cost);this.renderUI();this.renderSeeds();this.toast(`Куплено ${qty} × ${c.name}`);this.save();
  }

  sellCrop(id) {
    const qty=this.state.inventory[id]||0;if(!qty){this.toast('Нет урожая для продажи');return;}
    const earned=qty*CROPS[id].sell;this.state.inventory[id]=0;this.state.coins+=earned;this.state.quests.sold+=qty;this.addXP(qty*2);this.record('Продажа '+CROPS[id].name,earned);this.renderUI();this.toast(`Продано за ${earned} 🪙`);this.save();this.openPanel('inventory');
  }

  buyAnimal() {
    if(this.state.coins<450){this.toast('Недостаточно монет');return;}
    this.state.coins-=450;const x=13+Math.random()*6,z=10+Math.random()*5;this.state.animals.push({type:'chicken',x,z,productAt:Date.now()+60000});this.spawnAnimalModel('chicken',x,z);this.renderUI();this.toast('Курица куплена! 🐔');this.save();
  }

  buyTractor() {
    if(this.state.vehicle){this.toast('Трактор уже в гараже');return;}
    if(this.state.coins<2500){this.toast('Недостаточно монет');return;}
    this.state.coins-=2500;this.state.vehicle=true;this.renderUI();this.toast('Трактор куплен! Нажмите F рядом с домом');this.save();this.openPanel('garage');
  }

  buildDecoration(type) {
    const price={flower:250,fence:400,tree:300}[type];if(this.state.coins<price){this.toast('Недостаточно монет');return;}
    this.state.coins-=price;const x=this.player.position.x+3,z=this.player.position.z+2;
    if(type==='tree')this.addTree(x,z,1);
    if(type==='flower'){for(let i=0;i<8;i++){const flower=this.addSphere(this.scene,x+(Math.random()-.5)*2,.35,z+(Math.random()-.5)*2,.18,.18,.18,[0xe56ca1,0xf5d35f,0x9c83d8][i%3],8);}}
    if(type==='fence'){for(let i=0;i<4;i++)this.addBox(this.scene,x-2+i*1.3,.55,z,.12,1,.12,0xe9d5b3);this.addBox(this.scene,x,.5,z,5,.12,.12,0xe9d5b3);}
    this.state.buildings.push({type,x,z});this.addXP(10);this.renderUI();this.toast('Ферма стала уютнее!');this.save();
  }

  record(title,amount){this.state.transactions.unshift({title,amount,time:Date.now()});this.state.transactions=this.state.transactions.slice(0,20);}

  toast(message) {
    const t=document.getElementById('toast');t.textContent=message;t.classList.add('show');clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>t.classList.remove('show'),2300);
  }

  getClockLabel(){const h=Math.floor((this.dayTime%1)*24),minutes=Math.floor(((this.dayTime%1)*24-h)*60);const season=['Весна','Лето','Осень','Зима'][Math.floor(this.state.day/7)%4];return String(h).padStart(2,'0')+':'+String(minutes).padStart(2,'0')+' • '+season;}

  update(dt) {
    this.dayTime=(this.dayTime+dt/480)%1;
    const hour=this.dayTime*24,daylight=Math.max(.12,Math.sin((hour-6)/12*Math.PI));
    this.sun.intensity=.35+daylight*2.35;this.ambient.intensity=.75+daylight*1.25;
    const sky=new THREE.Color().setHSL(.56,.5,.28+daylight*.32);this.scene.background=sky;this.scene.fog.color.copy(sky);
    this.sun.position.set(-35*Math.cos(this.dayTime*Math.PI*2),25+daylight*45,25*Math.sin(this.dayTime*Math.PI*2));
    this.clouds.forEach(c=>{c.position.x+=dt*.35;if(c.position.x>90)c.position.x=-90;});
    this.animalMeshes.forEach(a=>{a.phase+=dt; a.group.position.x=a.x+Math.sin(a.phase*.45)*.55;a.group.position.z=a.z+Math.cos(a.phase*.3)*.4;a.group.rotation.y=Math.sin(a.phase*.4)*.3;});
    this.updatePlayer(dt);
    this.updateCropVisuals();
    this.updateCamera();
    if(performance.now()-this.lastSave>12000){this.save();this.lastSave=performance.now();}
    this.renderUI();
  }

  updatePlayer(dt) {
    const forward=(this.keys.KeyW||this.keys.ArrowUp?-1:0)+(this.keys.KeyS||this.keys.ArrowDown?1:0)-this.move.z;
    const side=(this.keys.KeyD||this.keys.ArrowRight?1:0)-(this.keys.KeyA||this.keys.ArrowLeft?1:0)+this.move.x;
    const len=Math.hypot(forward,side)||1,speed=(this.keys.ShiftLeft||this.keys.ShiftRight?9:5.2)*(this.inVehicle?1.55:1);
    if(forward||side){
      const angle=this.yaw,dx=(side*Math.cos(angle)-forward*Math.sin(angle))/len,dz=(-forward*Math.cos(angle)-side*Math.sin(angle))/len;
      this.player.position.x=THREE.MathUtils.clamp(this.player.position.x+dx*speed*dt,-88,88);
      this.player.position.z=THREE.MathUtils.clamp(this.player.position.z+dz*speed*dt,-88,88);
      this.player.rotation.y=Math.atan2(dx,dz);
      this.body.position.y=Math.abs(Math.sin(performance.now()*.012))*.08;
      this.arms.forEach((a,i)=>a.rotation.x=Math.sin(performance.now()*.012+i*Math.PI)*.45);
    }else{this.body.position.y=0;this.arms.forEach(a=>a.rotation.x=0);}
    if(this.jumpVelocity){this.player.position.y+=this.jumpVelocity*dt;this.jumpVelocity-=17*dt;if(this.player.position.y<0){this.player.position.y=0;this.jumpVelocity=0;}}
    this.state.x=this.player.position.x;this.state.z=this.player.position.z;
  }

  updateCamera() {
    const target=new THREE.Vector3(this.player.position.x,2.1+this.player.position.y,this.player.position.z);
    const horizontal=Math.cos(this.pitch)*this.cameraDistance;
    const desired=new THREE.Vector3(target.x+Math.sin(this.yaw)*horizontal,target.y+Math.sin(-this.pitch)*this.cameraDistance,target.z+Math.cos(this.yaw)*horizontal);
    this.camera.position.lerp(desired,.12);this.camera.lookAt(target);
  }

  animate() {
    requestAnimationFrame(()=>this.animate());
    const dt=Math.min(.05,this.clock.getDelta());this.update(dt);this.renderer.render(this.scene,this.camera);
  }

  save() {
    try{localStorage.setItem(SAVE_KEY,JSON.stringify(this.state));}catch(error){console.warn('Could not save game:',error);}
  }
}

new FarmGame();