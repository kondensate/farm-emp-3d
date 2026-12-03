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
    this.scene.fog = new THREE.Fog(0xc8e6c0, 68, 175);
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
    this.createSurfaceMaterials();
    this.createWorld();
    this.createPlayer();
    this.createLights();
    this.createSkyDome();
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
    this.isMobile = mobile;
    this.renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance', alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.45 : 2));
    this.renderer.setSize(innerWidth, innerHeight);
    // Keep soft shadows on tablets too, with a smaller shadow map for stable frame rates.
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    document.getElementById('game-root').appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 280);
  }

  createSurfaceMaterials() {
    const makeTexture = (kind) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (kind === 'grass') {
        const g = ctx.createLinearGradient(0, 0, 512, 512);
        g.addColorStop(0, '#9bce79'); g.addColorStop(1, '#6fae64');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 5200; i++) {
          const x = Math.random() * 512, y = Math.random() * 512;
          ctx.fillStyle = Math.random() > .5 ? 'rgba(42,105,53,.13)' : 'rgba(232,239,160,.18)';
          ctx.beginPath(); ctx.ellipse(x, y, 1 + Math.random() * 2.4, .7 + Math.random() * 1.8, Math.random(), 0, Math.PI * 2); ctx.fill();
        }
      } else {
        ctx.fillStyle = '#b99568'; ctx.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 2800; i++) {
          const x = Math.random() * 512, y = Math.random() * 512, r = .5 + Math.random() * 2.4;
          ctx.fillStyle = Math.random() > .5 ? 'rgba(90,65,41,.16)' : 'rgba(241,215,164,.25)';
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      return texture;
    };
    this.grassTexture = makeTexture('grass');
    this.dirtTexture = makeTexture('dirt');
    this.grassTexture.repeat.set(22, 22);
    this.dirtTexture.repeat.set(5, 2);
    this.grassGroundMaterial = new THREE.MeshStandardMaterial({ map: this.grassTexture, color: 0xffffff, roughness: 1 });
    this.dirtGroundMaterial = new THREE.MeshStandardMaterial({ map: this.dirtTexture, color: 0xffffff, roughness: 1 });
    const patternTexture = (kind) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (kind === 'roof') {
        ctx.fillStyle = '#843f35'; ctx.fillRect(0, 0, 512, 512);
        for (let y = -24, row = 0; y < 560; y += 43, row++) {
          const offset = row % 2 ? 31 : 0;
          for (let x = -48 + offset; x < 560; x += 62) {
            ctx.fillStyle = '#71372f'; ctx.beginPath(); ctx.roundRect(x + 2, y + 5, 57, 38, 10); ctx.fill();
            ctx.fillStyle = (row + Math.floor(x / 62)) % 3 ? '#aa5143' : '#c16a55';
            ctx.beginPath(); ctx.roundRect(x + 3, y + 1, 55, 34, 10); ctx.fill();
            ctx.fillStyle = 'rgba(255,215,181,.25)'; ctx.fillRect(x + 9, y + 7, 39, 2);
          }
        }
      } else if (kind === 'wood') {
        const g = ctx.createLinearGradient(0, 0, 512, 0);
        g.addColorStop(0, '#765039'); g.addColorStop(.45, '#a87950'); g.addColorStop(1, '#674530');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 180; i++) {
          const y = Math.random() * 512;
          ctx.strokeStyle = Math.random() > .5 ? 'rgba(48,29,19,.22)' : 'rgba(239,194,136,.18)';
          ctx.lineWidth = .6 + Math.random() * 2; ctx.beginPath();
          ctx.moveTo(0, y); ctx.bezierCurveTo(150, y - 7, 330, y + 8, 512, y - 3); ctx.stroke();
        }
      } else {
        ctx.fillStyle = '#e7d8b8'; ctx.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 9000; i++) {
          const x = Math.random() * 512, y = Math.random() * 512;
          ctx.fillStyle = Math.random() > .5 ? 'rgba(112,91,65,.045)' : 'rgba(255,255,255,.16)';
          ctx.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
        }
      }
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      return t;
    };
    this.roofTexture = patternTexture('roof');
    this.woodTexture = patternTexture('wood');
    this.plasterTexture = patternTexture('plaster');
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
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 190, 1, 1), this.grassGroundMaterial);
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; this.scene.add(ground);

    // Soft, textured meadow details are instanced to keep draw calls low on iPad.
    const grassGeo = new THREE.ConeGeometry(0.055, 0.34, 4);
    const grass = new THREE.InstancedMesh(grassGeo, this.mat(0xffffff), this.isMobile ? 1550 : 2800);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < grass.count; i++) {
      const x = (Math.random() - .5) * 170, z = (Math.random() - .5) * 170;
      dummy.position.set(x, .12, z); dummy.rotation.set(0, Math.random() * Math.PI, (Math.random() - .5) * .22);
      dummy.scale.set(.55 + Math.random() * .7, .45 + Math.random() * 1.1, .55 + Math.random() * .7); dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
      grass.setColorAt(i, new THREE.Color().setHSL(.28 + Math.random() * .08, .35 + Math.random() * .25, .34 + Math.random() * .18));
    }
    grass.instanceMatrix.needsUpdate = true; if (grass.instanceColor) grass.instanceColor.needsUpdate = true; this.scene.add(grass);

    // Main yard paths and cultivated beds.
    const mainPath = new THREE.Mesh(new THREE.BoxGeometry(42, .075, 1.9), this.dirtGroundMaterial);
    mainPath.position.set(0, .04, -7); mainPath.receiveShadow = true; this.scene.add(mainPath);
    const sidePath = new THREE.Mesh(new THREE.BoxGeometry(1.9, .075, 32), this.dirtGroundMaterial.clone());
    sidePath.material.map.repeat.set(1, 4); sidePath.position.set(-15, .045, 1); sidePath.receiveShadow = true; this.scene.add(sidePath);
    const yard = new THREE.Mesh(new THREE.BoxGeometry(15, .13, 12), this.dirtGroundMaterial.clone());
    yard.material.map.repeat.set(3, 2); yard.position.set(8, .065, 1); yard.receiveShadow = true; this.scene.add(yard);
    this.addBox(this.scene, 8, .15, 1, 14.2, .08, 11.2, 0x795b3b);
    const barnPath = new THREE.Mesh(new THREE.BoxGeometry(15, .13, 10), this.dirtGroundMaterial.clone());
    barnPath.material.map.repeat.set(3, 2); barnPath.position.set(0, .07, -17); barnPath.receiveShadow = true; this.scene.add(barnPath);

    this.addFence(8, 1, 15, 12);
    this.addHouse(-6, -8, 0xe7d9bb, 0x9b5039, 1.35, 'ДОМ');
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
    this.createMeadowDetails();
    this.createGardenFeatures();
  }

  createMeadowDetails() {
    // Flower beds form clear, lush patches around the edges of the farm instead of random confetti.
    const patches = [
      { x: -31, z: -7, radius: 8, color: 0xe98bb0 },
      { x: -28, z: 19, radius: 7, color: 0x9dbcf2 },
      { x: 31, z: -14, radius: 8, color: 0xf4d56b },
      { x: 39, z: 17, radius: 7, color: 0xe9a1d1 },
      { x: -48, z: 3, radius: 9, color: 0xf3e7d0 }
    ];
    const count = this.isMobile ? 130 : 240;
    const dummy = new THREE.Object3D();
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.012, .018, .28, 5), this.mat(0x578e43), count);
    const petals = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .72 }), count * 5);
    const centers = new THREE.InstancedMesh(new THREE.SphereGeometry(.055, 7, 6), this.mat(0xe9c55d), count);
    let petalIndex = 0;
    for (let i = 0; i < count; i++) {
      const patch = patches[i % patches.length];
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * patch.radius;
      const x = patch.x + Math.cos(angle) * radius;
      const z = patch.z + Math.sin(angle) * radius;
      dummy.position.set(x, .17, z); dummy.rotation.set(0, Math.random() * Math.PI, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      stems.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, .34, z); dummy.scale.set(.8, .8, .8); dummy.updateMatrix(); centers.setMatrixAt(i, dummy.matrix);
      const color = new THREE.Color(patch.color);
      for (let p = 0; p < 5; p++) {
        const a = p * Math.PI * 2 / 5;
        dummy.position.set(x + Math.cos(a) * .095, .34 + Math.sin(a) * .025, z + Math.sin(a) * .095);
        dummy.rotation.set(0, -a, .18); dummy.scale.set(.72, 1.15, .42); dummy.updateMatrix();
        petals.setMatrixAt(petalIndex, dummy.matrix); petals.setColorAt(petalIndex, color); petalIndex++;
      }
    }
    stems.instanceMatrix.needsUpdate = true;
    petals.instanceMatrix.needsUpdate = true;
    centers.instanceMatrix.needsUpdate = true;
    if (petals.instanceColor) petals.instanceColor.needsUpdate = true;
    this.scene.add(stems, petals, centers);

    // Clumps of taller grass frame the paths and give the meadow a soft, layered edge.
    const grassCount = this.isMobile ? 1100 : 2100;
    const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(.055, .58, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), grassCount);
    for (let i = 0; i < grassCount; i++) {
      const patch = patches[i % patches.length];
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * (patch.radius + 2);
      const x = patch.x + Math.cos(a) * r;
      const z = patch.z + Math.sin(a) * r;
      dummy.position.set(x, .28, z);
      dummy.rotation.set((Math.random() - .5) * .24, Math.random() * Math.PI, 0);
      const s = .55 + Math.random() * .9;
      dummy.scale.set(s, .7 + Math.random(), s); dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
      grass.setColorAt(i, new THREE.Color().setHSL(.25 + Math.random() * .1, .38, .28 + Math.random() * .2));
    }
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    this.scene.add(grass);

    // Rounded shrubs soften the edges of paths and buildings.
    for (let i = 0; i < (this.isMobile ? 20 : 36); i++) {
      const x = (Math.random() - .5) * 64;
      const z = (Math.random() - .5) * 54;
      if (Math.abs(x) < 12 && Math.abs(z) < 12) continue;
      const bush = this.addSphere(this.scene, x, .42, z, .62 + Math.random() * .35, .4, .62 + Math.random() * .35, i % 3 === 0 ? 0x3d8245 : 0x5c9e50, 12);
      bush.castShadow = true;
    }
  }

  addBeam(a,b,r,material,parent=this.scene) {
    const from=new THREE.Vector3(a[0],a[1],a[2]),to=new THREE.Vector3(b[0],b[1],b[2]);
    const dir=to.clone().sub(from);
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r*.82,r,dir.length(),9),material);
    mesh.position.copy(from).add(to).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
    mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }

  addFence(cx,cz,width,depth) {
    const wood=new THREE.MeshStandardMaterial({map:this.woodTexture,color:0xffffff,roughness:.9});
    const step=2.5;
    const xs=[];for(let x=-width/2;x<=width/2+.001;x+=step)xs.push(Math.min(x,width/2));
    const zs=[];for(let z=-depth/2;z<=depth/2+.001;z+=step)zs.push(Math.min(z,depth/2));
    const post=(x,z)=>{const p=new THREE.Mesh(new THREE.CylinderGeometry(.11,.16,1.08,10),wood);p.position.set(x,.54,z);p.castShadow=true;p.receiveShadow=true;this.scene.add(p);};
    for(const x of xs){post(cx+x,cz-depth/2);post(cx+x,cz+depth/2);}
    for(const z of zs){post(cx-width/2,cz+z);post(cx+width/2,cz+z);}
    for(let i=0;i<xs.length-1;i++)for(const y of [.34,.78]){
      this.addBeam([cx+xs[i],y,cz-depth/2],[cx+xs[i+1],y,cz-depth/2],.075,wood);
      this.addBeam([cx+xs[i],y,cz+depth/2],[cx+xs[i+1],y,cz+depth/2],.075,wood);
    }
    for(let i=0;i<zs.length-1;i++)for(const y of [.34,.78]){
      this.addBeam([cx-width/2,y,cz+zs[i]],[cx-width/2,y,cz+zs[i+1]],.075,wood);
      this.addBeam([cx+width/2,y,cz+zs[i]],[cx+width/2,y,cz+zs[i+1]],.075,wood);
    }
  }

    addHouse(x,z,wall,roof,scale=1,label='ДОМ') {
    const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);this.scene.add(g);
    const plasterMap=this.plasterTexture.clone();plasterMap.repeat.set(2,1.5);
    const wallMat=new THREE.MeshStandardMaterial({map:plasterMap,color:wall,roughness:.98});
    const walls=new THREE.Mesh(new THREE.BoxGeometry(7.2,2.8,5.2),wallMat);
    walls.position.y=1.42;walls.castShadow=true;walls.receiveShadow=true;g.add(walls);
    this.addBox(g,0,.12,0,7.42,.24,5.4,0x9a8b73);
    const wood=new THREE.MeshStandardMaterial({map:this.woodTexture,color:0xffffff,roughness:.9});
    const timber=(x,y,z,sx,sy,sz)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),wood);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);};
    for(const fx of [-3.45,3.45])timber(fx,1.48,0,.17,2.72,5.28);
    for(const fz of [-2.48,2.48])timber(0,1.48,fz,7.18,2.72,.16);

    // High-pitched tiled cottage roof with dark eaves and wooden gable trim.
    for(const side of [-1,1]){
      const roofMap=this.roofTexture.clone();roofMap.repeat.set(2.4,1.6);
      const roofMat=new THREE.MeshStandardMaterial({map:roofMap,color:roof,roughness:.9});
      const panel=new THREE.Mesh(new THREE.BoxGeometry(8.7,.24,4.0),roofMat);
      panel.position.set(0,4.05,side*1.42);panel.rotation.x=side*.57;panel.castShadow=true;panel.receiveShadow=true;g.add(panel);
      for(let row=0;row<5;row++){
        const edge=this.addBeam([-4.25,4.04-row*.29,side*(.18+row*.58)],[4.25,4.04-row*.29,side*(.18+row*.58)],.028,wood,g);
        edge.rotation.x+=side*.57;
      }
    }
    timber(0,5.12,0,8.85,.22,.28);
    // Decorative gable peak and round attic window.
    const gable=new THREE.Mesh(new THREE.ConeGeometry(3.9,2.25,3),new THREE.MeshStandardMaterial({map:plasterMap,color:wall,roughness:1}));
    gable.position.set(0,4.0,2.55);gable.rotation.y=Math.PI;gable.scale.set(1,.9,.22);gable.castShadow=true;g.add(gable);
    const round=new THREE.Mesh(new THREE.CircleGeometry(.27,24),new THREE.MeshStandardMaterial({color:0x8bc4d5,roughness:.22,metalness:.1}));
    round.position.set(0,4.12,2.82);g.add(round);
    for(let a=0;a<4;a++){const m=this.addBox(g,0,4.12,2.84,.045,.52,.025,0xf2e5c7);m.rotation.z=a*Math.PI/2;}

    const glass=new THREE.MeshStandardMaterial({color:0x8cc9dc,metalness:.18,roughness:.18});
    for(const wx of [-2.25,2.25]){
      this.addBox(g,wx,1.9,2.68,1.26,1.24,.16,0x76513a);
      const pane=new THREE.Mesh(new THREE.BoxGeometry(1.02,1.0,.07),glass);pane.position.set(wx,1.9,2.78);g.add(pane);
      for(const vx of [-.25,0,.25])this.addBox(g,wx+vx,1.9,2.83,.045,1.06,.035,0xf2e5cf);
      this.addBox(g,wx,1.9,2.84,1.08,.055,.035,0xf2e5cf);
      this.addBox(g,wx,1.34,2.94,1.34,.12,.42,0x9a744e);
      this.addBox(g,wx,1.2,3.02,1.2,.22,.08,0x775039);
    }

    // Deep front porch, steps, timber posts and a little bench.
    this.addBox(g,0,.18,3.88,4.25,.32,2.0,0xb98d5d);
    for(const px of [-1.84,1.84]){
      timber(px,1.52,4.62,.17,2.72,.17);
      this.addBox(g,px,2.86,4.62,.18,.18,.18,0xc19561);
    }
    timber(0,2.86,4.62,3.8,.18,.18);
    timber(0,2.48,4.62,3.7,.12,.12);
    this.addBox(g,0,1.02,4.05,2.3,.26,.62,0xa77b50);
    this.addBox(g,0,.56,4.38,2.8,.22,.74,0x986f49);

    // Warm porch lanterns, flower boxes, chimney and neatly stacked firewood.
    for(const side of [-1,1]){
      const lx=side*2.7;timber(lx,2.25,4.58,.1,.38,.1);
      const lantern=new THREE.Mesh(new THREE.BoxGeometry(.28,.34,.28),new THREE.MeshStandardMaterial({color:0xffd77b,emissive:0xffb33e,emissiveIntensity:.42}));
      lantern.position.set(lx,2,4.58);g.add(lantern);
      this.addBox(g,side*2.22,1.28,3.02,1.12,.16,.34,0x98633f);
      for(let i=0;i<6;i++)this.addSphere(g,side*2.22-.45+i*.18,1.48+Math.random()*.08,3.05,.085,.12,.085,[0xe87d9d,0xf4d76b,0xb38be8][i%3],8);
    }
    this.addBox(g,-2.35,4.52,-.85,.72,2.45,.72,0x955b49);
    this.addBox(g,-2.35,5.78,-.85,.92,.18,.92,0x75463b);
    for(let i=0;i<5;i++)timber(2.7,.35+i*.13,-1.65+i*.12,1.25,.1,.22);
    this.interactables.push({x,z,radius:5,type:'house',label});
  }

    addBarn(x,z) {
    const g=new THREE.Group();g.position.set(x,0,z);this.scene.add(g);
    const barnMap=this.woodTexture.clone();barnMap.repeat.set(2,2);
    const wallMat=new THREE.MeshStandardMaterial({map:barnMap,color:0xb94f42,roughness:.96});
    const walls=new THREE.Mesh(new THREE.BoxGeometry(10,4.5,7.2),wallMat);
    walls.position.y=2.25;walls.castShadow=true;walls.receiveShadow=true;g.add(walls);
    for(let y=.4;y<4.4;y+=.48)this.addBox(g,0,y,3.64,9.95,.055,.05,y%0.96<.48?0xd98b75:0x9b483d);
    for(const px of [-4.85,4.85])this.addBox(g,px,2.25,3.7,.22,4.55,.18,0x713e35);
    // Steep red tiled roof, ridge and exposed gable timbers.
    const timber=new THREE.MeshStandardMaterial({map:this.woodTexture,color:0xffffff,roughness:.9});
    for(const side of [-1,1]){
      const map=this.roofTexture.clone();map.repeat.set(2.4,1.5);
      const panel=new THREE.Mesh(new THREE.BoxGeometry(10.9,.26,4.15),new THREE.MeshStandardMaterial({map,color:0xffffff,roughness:.91}));
      panel.position.set(0,5.05,side*1.55);panel.rotation.x=side*.53;panel.castShadow=true;panel.receiveShadow=true;g.add(panel);
      for(let row=0;row<6;row++){
        this.addBeam([-5.25,5-row*.26,side*(.2+row*.55)],[5.25,5-row*.26,side*(.2+row*.55)],.026,timber,g);
      }
    }
    this.addBeam([-5.2,5.05,0],[5.2,5.05,0],.13,timber,g);
    this.addBox(g,0,1.58,3.72,4.1,3.15,.16,0xf3dfbd);
    this.addBox(g,0,1.58,3.83,.18,3.1,.08,0xb94f42);
    for(const side of [-1,1])this.addBox(g,side*2.18,1.58,3.83,.18,3.1,.08,0xb94f42);
    this.addBox(g,0,3.2,3.85,4.5,.18,.1,0x713f36);
    // Small loft window and hay bales make the barn feel lived in.
    this.addBox(g,0,4.15,3.68,1.15,.72,.12,0x713e35);
    this.addBox(g,0,4.15,3.76,.84,.48,.06,0x91c1c6);
    for(let i=0;i<4;i++){
      const bale=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.8,10),this.mat(0xd3ad62));
      bale.rotation.z=Math.PI/2;bale.position.set(-2.2+i*1.1,.43,-1.2);g.add(bale);
    }
    this.interactables.push({x,z,radius:7,type:'barn',label:'Амбар'});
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
    const waterGeo = new THREE.CircleGeometry(12, 72);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x5bbfd0, roughness: .18, metalness: .12,
      transparent: true, opacity: .94
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2; water.position.set(x, .05, z);
    water.scale.set(1.25, .78, 1); water.receiveShadow = true; this.scene.add(water);

    const bank = new THREE.Mesh(new THREE.RingGeometry(11.6, 13.2, 72), this.mat(0xd2bd91));
    bank.rotation.x = -Math.PI / 2; bank.position.set(x, .035, z);
    bank.scale.set(1.25, .78, 1); bank.receiveShadow = true; this.scene.add(bank);

    // Low-cost animated ripples give the lake a gentle breeze-driven surface.
    const ripples = [];
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(.55, .72, 48),
        new THREE.MeshBasicMaterial({ color: 0xe2fbf4, transparent: true, opacity: .25, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x + (i % 2 ? 2.2 : -2.4), .075 + i * .001, z + (i - 1.5) * 1.3);
      ring.scale.set(.7, .7, 1); this.scene.add(ring);
      ripples.push({ mesh: ring, phase: i * 1.7 });
    }
    const position = water.geometry.attributes.position;
    this.waterSurface = { mesh: water, base: position.array.slice(), ripples, x, z, time: 0 };
    this.addBox(this.scene,x+12,.35,z,9,.35,1.4,0x9a7046);
    // Reeds along the lakeside.
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const rx = x + Math.cos(angle) * (13 + Math.random() * 1.4);
      const rz = z + Math.sin(angle) * (8 + Math.random() * 1.2);
      const stem = this.addBox(this.scene, rx, .65, rz, .07, 1.2 + Math.random() * .5, .07, 0x72964a);
      stem.rotation.z = (Math.random() - .5) * .32;
      this.addSphere(this.scene, rx, 1.25, rz, .1, .32, .1, 0x8c7840, 7);
    }
    this.addLabel(this.scene,x,1,z,'ОЗЕРО');
  }

    addTree(x,z,scale=1) {
    const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);this.scene.add(g);
    const trunkMat=this.mat(0x765039);
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.3,.48,3.1,10),trunkMat);
    trunk.position.y=1.42;trunk.castShadow=true;trunk.receiveShadow=true;g.add(trunk);
    for(let i=0;i<3;i++){
      const angle=i*Math.PI*2/3;
      const branch=new THREE.Mesh(new THREE.CylinderGeometry(.07,.17,1.8,7),trunkMat);
      branch.position.set(Math.cos(angle)*.48,2.45,Math.sin(angle)*.48);
      branch.rotation.z=Math.cos(angle)*-.48;branch.rotation.x=Math.sin(angle)*.48;branch.castShadow=true;g.add(branch);
    }
    // A softly irregular, vertex-coloured canopy reads as foliage rather than a stack of toy spheres.
    const geo=new THREE.SphereGeometry(1.8,24,18);
    const p=geo.attributes.position;
    const colors=[];
    for(let i=0;i<p.count;i++){
      const x0=p.getX(i),y0=p.getY(i),z0=p.getZ(i);
      const ripple=1+.055*Math.sin(x0*8+z0*5)*Math.cos(y0*7+z0*3);
      p.setXYZ(i,x0*ripple,y0*ripple,z0*ripple);
      const shade=THREE.MathUtils.clamp(.56+y0*.15+Math.sin(x0*9+z0*7)*.07,.3,.85);
      const c=new THREE.Color().setHSL(.31+Math.sin(z0*4)*.012,.43,shade*.52);
      colors.push(c.r,c.g,c.b);
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
    const crown=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
    crown.position.set(0,3.55,0);crown.scale.set(1.05,.95,1);crown.castShadow=true;crown.receiveShadow=true;g.add(crown);
    for(const side of [-1,1]){
      const lobe=new THREE.Mesh(new THREE.SphereGeometry(1.02,16,12),this.mat(side<0?0x43894b:0x5ba354));
      lobe.position.set(side*.92,3.0,.22);lobe.scale.set(1.05,.88,1);lobe.castShadow=true;g.add(lobe);
    }
    this.addSphere(g,0,.13,0,1.08,.16,1.08,0x679d50,10);
    return g;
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
    // Layered tree line surrounding the playable clearing.
    for(let i=0;i<48;i++){
      const angle=Math.random()*Math.PI*2;
      const radius=54+Math.random()*24;
      this.addTree(Math.cos(angle)*radius,Math.sin(angle)*radius,.78+Math.random()*.55);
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
    const g = new THREE.Group(); g.position.set(x,0,z); this.scene.add(g);
    const bodyColor = type === 'cow' ? 0xf0eadf : type === 'sheep' ? 0xf5eee1 : type === 'duck' ? 0xe5bd59 : type === 'horse' ? 0x9d6943 : 0xf2d6ae;
    const body = this.addSphere(g,0,.82,0,.78,.56,.48,bodyColor,14);
    const headPivot = new THREE.Group(); headPivot.position.set(.5,1.15,.02); g.add(headPivot);
    this.addSphere(headPivot,.12,.06,0,.34,.34,.3,bodyColor,12);
    this.addSphere(headPivot,.28,-.04,.24,.2,.13,.1,type==='cow'?0xe6b8a9:0xe9a33e,10);
    this.addSphere(headPivot,.3,.16,.27,.045,.045,.04,0x28251f,8);
    if(type==='cow') {
      this.addSphere(g,-.18,.92,.4,.27,.24,.09,0x4b4038,10);
      this.addSphere(g,.12,.65,-.43,.22,.25,.08,0x4b4038,10);
      for(const hx of [-.04,.42]) {
        const horn=new THREE.Mesh(new THREE.ConeGeometry(.09,.42,8),this.mat(0xd8c9a9));
        horn.position.set(hx,.46,-.02); horn.rotation.z=-.25; headPivot.add(horn);
      }
    }
    if(type==='sheep') {
      for(let i=0;i<9;i++) {
        const a=i*Math.PI*2/9;
        this.addSphere(g,Math.cos(a)*.46,1.05+Math.sin(a)*.2,Math.sin(a)*.34,.31,.32,.3,0xfff8ec,10);
      }
      this.addSphere(headPivot,.09,.31,0,.22,.22,.21,0xf0c9ad,10);
    }
    if(type==='chicken'||type==='duck') {
      this.addSphere(g,-.15,.94,.38,.34,.2,.12,type==='duck'?0xd4a347:0xe8c6a0,10);
      this.addSphere(g,.12,1.18,0,.1,.14,.1,0xc64e43,8);
      this.addSphere(headPivot,.36,.0,.27,.12,.08,.17,type==='duck'?0xe99532:0xe7a342,8);
      if(type==='duck') this.addSphere(g,-.55,.7,-.02,.16,.12,.28,0xffffff,9);
    }
    if(type==='horse') {
      const neck=this.addBox(g,.48,1.24,0,.3,.9,.28,0x9d6943);
      neck.rotation.z=-.28;
      for(let i=0;i<7;i++) this.addSphere(g,.3+i*.06,1.55-i*.04,-.11,.07,.12,.08,0x48342b,7);
    }
    this.animalMeshes.push({group:g,type,x,z,phase:Math.random()*7,body,headPivot,legs:[],tail:null});
    const animal=this.animalMeshes[this.animalMeshes.length-1];
    // Four articulated legs. Their pivots swing in opposite pairs when the animal wanders.
    for(const lx of [-.48,.42]) for(const lz of [-.28,.28]) {
      const leg=new THREE.Group(); leg.position.set(lx,.58,lz); g.add(leg);
      this.addBox(leg,0,-.27,0,.14,.58,.14,type==='duck'?0xe49a39:type==='chicken'?0xd49b40:0x806044);
      animal.legs.push(leg);
    }
    const tail = this.addSphere(g,-.8,1.12,-.02,.12,.38,.12,type==='cow'?0x4b4038:0xb38a5d,8);
    tail.rotation.z=-.45; animal.tail=tail;
    return animal;
  }

    createGardenFeatures() {
    const wood=new THREE.MeshStandardMaterial({map:this.woodTexture,color:0xffffff,roughness:.9});
    const soilMat=this.mat(0x68472f);
    const addBed=(x,z,w,d)=>{
      const soil=new THREE.Mesh(new THREE.BoxGeometry(w,.22,d),soilMat);
      soil.position.set(x,.12,z);soil.receiveShadow=true;this.scene.add(soil);
      this.addBeam([x-w/2,.32,z-d/2],[x+w/2,.32,z-d/2],.12,wood);
      this.addBeam([x-w/2,.32,z+d/2],[x+w/2,.32,z+d/2],.12,wood);
      this.addBeam([x-w/2,.32,z-d/2],[x-w/2,.32,z+d/2],.12,wood);
      this.addBeam([x+w/2,.32,z-d/2],[x+w/2,.32,z+d/2],.12,wood);
    };
    const plant=(type,x,z,scale=1)=>{
      const g=new THREE.Group();g.position.set(x,.25,z);g.scale.setScalar(scale);this.scene.add(g);
      this.addBox(g,0,.4,0,.08,.8,.08,0x4c8d45);
      for(let j=0;j<5;j++){
        const a=j*Math.PI*2/5;
        const leaf=this.addSphere(g,Math.cos(a)*.25,.42+(j%2)*.12,Math.sin(a)*.22,.32,.075,.15,[0x4d963f,0x65ad4e,0x78b95d][j%3],10);
        leaf.rotation.y=-a;leaf.rotation.z=Math.sin(a)*.32;
      }
      if(type==='tomato'){
        for(let j=0;j<4;j++)this.addSphere(g,(j%2?-.22:.22),.52+Math.floor(j/2)*.22,.16,.17,.18,.17,0xe3493e,12);
      }else if(type==='pumpkin'){
        const p=this.addSphere(g,0,.2,0,.45,.37,.44,0xe88d34,14);
        for(let j=0;j<6;j++){const a=j*Math.PI/3;this.addSphere(g,Math.cos(a)*.29,.2,Math.sin(a)*.29,.085,.34,.085,0xd9752d,9);}
        this.addBox(g,0,.58,0,.08,.22,.08,0x578942);
      }else if(type==='strawberry'){
        for(let j=0;j<4;j++){
          this.addSphere(g,(j-1.5)*.15,.12,.17,.12,.17,.12,0xe94e69,10);
          this.addSphere(g,(j-1.5)*.15,.24,.17,.075,.025,.075,0xffe6a1,7);
        }
      }else if(type==='corn'){
        this.addBox(g,.14,.7,.08,.18,.5,.18,0xe9c452);
      }else{
        this.addSphere(g,0,.78,0,.18,.22,.18,0x8dbd5c,9);
      }
    };

    // Three distinct kitchen-garden beds with wooden edges and clear planted rows.
    addBed(-14,3,9,5);
    addBed(-14,-3,9,4.5);
    addBed(17,-2,10,6);
    for(let row=0;row<3;row++)for(let col=0;col<5;col++){
      plant(row===1?'strawberry':'tomato',-17.2+col*1.6,1.45+row*1.45,.78);
    }
    for(let row=0;row<2;row++)for(let col=0;col<5;col++){
      plant('corn',-17.2+col*1.6,-4.05+row*1.65,.82);
    }
    for(let row=0;row<2;row++)for(let col=0;col<4;col++){
      plant('pumpkin',13.5+col*2.15,-3.9+row*2.25,.92);
    }

    // Large, striped showpiece watermelon, styled after the supplied reference.
    const melon=new THREE.Group();melon.position.set(-1.6,0,1.25);this.scene.add(melon);
    const melonScale=new THREE.Vector3(1.12,1.0,1);
    const rindMat=new THREE.MeshStandardMaterial({color:0x55a34c,roughness:.3,metalness:.015});
    const rind=new THREE.Mesh(new THREE.SphereGeometry(2.05,56,40),rindMat);
    rind.position.y=2.02;rind.scale.copy(melonScale);rind.castShadow=true;rind.receiveShadow=true;melon.add(rind);
    for(let i=0;i<10;i++){
      const stripeGeo=new THREE.SphereGeometry(2.067,18,28,i*Math.PI*2/10,.12,0,Math.PI);
      const stripe=new THREE.Mesh(stripeGeo,new THREE.MeshStandardMaterial({color:i%2?0x286b3c:0x347a40,roughness:.42}));
      stripe.position.y=2.02;stripe.scale.copy(melonScale);stripe.castShadow=true;melon.add(stripe);
    }
    const stemCurve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(0,3.98,0),new THREE.Vector3(.05,4.25,.03),new THREE.Vector3(.38,4.3,-.08)
    ]);
    melon.add(new THREE.Mesh(new THREE.TubeGeometry(stemCurve,18,.075,8,false),this.mat(0x426e35)));
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      const leaf=this.addSphere(melon,Math.cos(a)*1.32,.32,Math.sin(a)*1.2,.9,.09,.38,0x4d9847,12);
      leaf.rotation.y=-a;leaf.rotation.z=(i%2?-.18:.18);
      const vein=this.addBeam([Math.cos(a)*.72,.35,Math.sin(a)*.66],[Math.cos(a)*1.55,.35,Math.sin(a)*1.42],.018,this.mat(0x38783c),melon);
    }

    // A timber trellis with climbing vine leaves creates the layered garden silhouette.
    for(const x of [-23,-5]){
      const post=new THREE.Mesh(new THREE.CylinderGeometry(.1,.14,3.3,10),wood);
      post.position.set(x,1.65,9);post.castShadow=true;this.scene.add(post);
    }
    this.addBeam([-23,3.2,9],[-5,3.2,9],.12,wood);
    for(let i=0;i<22;i++){
      const x=-22+i*.78;
      const vine=this.addSphere(this.scene,x,1.4+Math.sin(i*.8)*.5,8.92,.1,.54,.1,0x478344,8);
      vine.rotation.z=Math.sin(i)*.35;
      for(let j=0;j<2;j++){
        const leaf=this.addSphere(this.scene,x+(j?-.18:.18),1.42+Math.cos(i+j)*.25,8.84,.22,.075,.14,0x6bad50,8);
        leaf.rotation.z=(j?-.45:.45);
      }
    }

    // Stepping stones and warm garden lanterns lead the eye from the cottage to the beds.
    for(let i=0;i<8;i++){
      const stone=new THREE.Mesh(new THREE.CylinderGeometry(.36,.42,.12,7),this.mat(0x938c7c));
      stone.position.set(-6+Math.sin(i*.65)*.55,.08,1+i*1.02);
      stone.rotation.y=i*.4;stone.receiveShadow=true;this.scene.add(stone);
    }
    for(const spot of [[-22,-1],[5,11],[24,0]]){
      const x=spot[0],z=spot[1];
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(.065,.1,3.25,8),wood);
      pole.position.set(x,1.62,z);pole.castShadow=true;this.scene.add(pole);
      this.addBeam([x,3.18,z],[x+.42,3.18,z],.06,wood);
      const glow=new THREE.Mesh(new THREE.BoxGeometry(.3,.42,.3),new THREE.MeshStandardMaterial({color:0xffe2a0,emissive:0xffbd5b,emissiveIntensity:.42,roughness:.25}));
      glow.position.set(x+.28,2.88,z);this.scene.add(glow);
      const cap=new THREE.Mesh(new THREE.ConeGeometry(.34,.22,4),wood);cap.position.set(x+.28,3.19,z);cap.rotation.y=Math.PI/4;this.scene.add(cap);
    }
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
    // World-space floating title cards were removed for a more immersive environment.
    return null;
  }

    addSign(x,z,text) {
    this.addBox(this.scene,x,.9,z,.25,1.8,.25,0x795337);
    const board=this.addBox(this.scene,x,1.8,z,.2,.8,3,0xc99a5c); board.rotation.y=Math.PI/2;
    this.addLabel(this.scene,x,2.8,z,text);
  }

  createPlayer() {
    this.player=new THREE.Group();this.scene.add(this.player);
    this.body=new THREE.Group();this.player.add(this.body);

    // A small storybook farmer girl, with a soft cream dress and long dark hair.
    const dressMat=new THREE.MeshStandardMaterial({color:0xf0e8d8,roughness:.92});
    const dress=new THREE.Mesh(new THREE.CylinderGeometry(.28,.55,.88,24,2),dressMat);
    dress.position.y=1.34;dress.castShadow=true;dress.receiveShadow=true;this.body.add(dress);
    const apron=new THREE.Mesh(new THREE.CylinderGeometry(.17,.3,.62,20),new THREE.MeshStandardMaterial({color:0xd9e2cc,roughness:1}));
    apron.position.set(0,1.42,-.22);this.body.add(apron);
    const bodice=new THREE.Mesh(new THREE.CylinderGeometry(.22,.29,.48,20),dressMat);
    bodice.position.y=1.91;bodice.castShadow=true;this.body.add(bodice);
    this.addSphere(this.body,0,2.29,0,.31,.34,.3,0xf0c9a5,18);
    const hairMat=this.mat(0x302a35,.98);
    const hairCap=new THREE.Mesh(new THREE.SphereGeometry(.34,20,16),hairMat);
    hairCap.position.set(0,2.38,.075);hairCap.scale.set(1.05,.94,1.02);hairCap.castShadow=true;this.body.add(hairCap);
    const backHair=new THREE.Mesh(new THREE.BoxGeometry(.56,.94,.2),hairMat);
    backHair.position.set(0,1.84,.26);backHair.castShadow=true;this.body.add(backHair);
    for(const side of [-1,1]){
      const lock=new THREE.Mesh(new THREE.CapsuleGeometry(.085,.62,5,9),hairMat);
      lock.position.set(side*.27,1.94,.13);lock.rotation.z=side*-.08;lock.castShadow=true;this.body.add(lock);
      this.addSphere(this.body,side*.19,2.27,-.245,.055,.08,.035,0xe8b6a0,8);
      this.addSphere(this.body,side*.115,2.31,-.282,.025,.035,.018,0x352c2d,8);
    }
    this.addSphere(this.body,0,2.06,0,.24,.1,.24,0xf5eee2,12);
    this.addSphere(this.body,0,1.94,.34,.11,.08,.06,0xb85f4c,8);

    this.arms=[];
    for(const side of [-1,1]){
      const arm=new THREE.Group();arm.position.set(side*.34,1.86,0);this.body.add(arm);
      this.addSphere(arm,0,-.25,0,.105,.34,.11,0xf0e8d8,12);
      this.addSphere(arm,0,-.51,-.015,.095,.105,.09,0xf0c9a5,10);
      this.arms.push(arm);
    }
    this.legs=[];
    for(const side of [-1,1]){
      const leg=new THREE.Group();leg.position.set(side*.19,.88,0);this.body.add(leg);
      this.addBox(leg,0,-.28,0,.15,.65,.16,0x634d48);
      this.addSphere(leg,0,-.59,.08,.16,.13,.27,0x49332d,10);
      this.legs.push(leg);
    }
    this.player.position.set(this.state.x,0,this.state.z);
    this.player.rotation.y=Math.PI;
  }

  createLights() {
    this.ambient = new THREE.HemisphereLight(0xe4f6ff, 0x66884a, 1.65); this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xffe6bd, 2.7);
    this.sun.position.set(-35, 55, 30); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.isMobile ? 768 : 1536, this.isMobile ? 768 : 1536);
    this.sun.shadow.camera.left = -48; this.sun.shadow.camera.right = 48;
    this.sun.shadow.camera.top = 48; this.sun.shadow.camera.bottom = -48;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 135;
    this.sun.shadow.bias = -.00012; this.sun.shadow.normalBias = .025;
    this.sun.shadow.radius = this.isMobile ? 3 : 4;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    // Gentle fill light prevents deep black shadows beneath porches and trees.
    const fill = new THREE.DirectionalLight(0xd5edff, .42); fill.position.set(25, 18, -28); this.scene.add(fill);
  }

  createSkyDome() {
    // Smooth gradient sky and warm sunlight, with no external skybox assets.
    const geo=new THREE.SphereGeometry(185,48,28);
    const pos=geo.attributes.position,colors=[];
    const horizon=new THREE.Color(0xd0edf0),upper=new THREE.Color(0x65b5e7),zenith=new THREE.Color(0x3c8fc9);
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i)/185;
      const t=THREE.MathUtils.clamp((y+.05)/.7,0,1);
      const c=new THREE.Color();
      if(t<.48)c.copy(horizon).lerp(upper,t/.48);
      else c.copy(upper).lerp(zenith,(t-.48)/.52);
      const glow=Math.exp(-Math.pow((y-.16)*5,2))*.08;
      c.lerp(new THREE.Color(0xffe7bd),glow);
      colors.push(c.r,c.g,c.b);
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    this.skyDome=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,depthWrite:false,fog:false}));
    this.skyDome.frustumCulled=false;this.skyDome.renderOrder=-10;this.scene.add(this.skyDome);
    this.sunDisc=new THREE.Mesh(new THREE.SphereGeometry(3.1,20,16),new THREE.MeshBasicMaterial({color:0xfff0cc,toneMapped:false}));
    this.sunGlow=new THREE.Mesh(new THREE.SphereGeometry(7.5,20,16),new THREE.MeshBasicMaterial({color:0xffe2a8,transparent:true,opacity:.18,depthWrite:false}));
    this.scene.add(this.sunDisc,this.sunGlow);
  }

  restoreCrops() {
    for(const crop of this.state.crops) this.createCropMesh(crop);
  }

  createCropMesh(crop) {
    const data = CROPS[crop.type]; if (!data) return;
    const g = new THREE.Group(); g.position.set(crop.x, .17, crop.z); this.scene.add(g);
    const stage = Math.min(3, Math.floor((Date.now() - crop.plantedAt) / (data.grow * 1000 / 3)));
    const growth = [.34, .57, .81, 1][stage] * (crop.giant ? 1.65 : 1);
    const leafGreen = [0x4e963f, 0x63ad4f, 0x78b95d];
    const leaf = (x,y,z,sx,sy,sz,rot=0) => {
      const m = this.addSphere(g,x,y,z,sx,sy,sz,leafGreen[(Math.floor((x+2)*3)+stage)%leafGreen.length],9);
      m.rotation.z = rot; return m;
    };
    const fruit = (x,y,z,sx,sy,sz,color=data.color) => this.addSphere(g,x,y,z,sx,sy,sz,color,12);
    const stem = (height=1.05) => this.addBox(g,0,height/2,0,.1,height,.1,0x438542);
    const flowerHead = (color=0xf5c84f) => {
      const center = fruit(0,1.05,0,.22,.2,.13,0x79502c);
      for (let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        const petal=fruit(Math.cos(a)*.27,1.05+Math.sin(a)*.27,0,.14,.24,.09,color);
        petal.rotation.z=-a;
      }
    };
    // Soil collar grounds every crop; the silhouette and produce differ by seed.
    const soil = new THREE.Mesh(new THREE.CircleGeometry(.55,20), this.mat(0x765137));
    soil.rotation.x=-Math.PI/2; soil.position.y=.015; g.add(soil);

    switch (crop.type) {
      case 'wheat':
        for(let stalk=0;stalk<5;stalk++) {
          const x=(stalk-2)*.17, h=.55+stalk*.08;
          const s=this.addBox(g,x,h*.45,0,.055,h,.055,0x649846);
          s.rotation.z=(stalk-2)*.05;
          for(let side of [-1,1]) {
            const blade=leaf(x+side*.12,h*.43,0,.22,.055,.09,side*.4);
          }
          if(stage>=2) {
            const ear=fruit(x,h+.16,0,.1,.28,.1,0xe3bd55);
            for(let k=0;k<4;k++) fruit(x+(k%2?-.08:.08),h+.06-k*.07,.04,.07,.11,.07,0xe9ca69);
          }
        }
        break;
      case 'corn':
        stem(1.25);
        leaf(.28,.35,0,.43,.09,.16,-.45); leaf(-.3,.62,0,.45,.09,.16,.42);
        leaf(.28,.88,0,.42,.09,.15,-.35); leaf(-.3,1.08,0,.38,.08,.14,.35);
        if(stage>=2) fruit(.18,.67,.16,.2,.46,.2,0xe8c24f);
        if(stage>=3) for(let k=0;k<8;k++) fruit(.18+(k%2)*.08,.38+Math.floor(k/2)*.09,.31,.055,.065,.055,0xf5d66b);
        break;
      case 'carrot':
        stem(.62);
        for(let i=0;i<7;i++) { const a=i*Math.PI*2/7; leaf(Math.cos(a)*.24,.55+Math.random()*.25,Math.sin(a)*.2,.11,.34,.1,(Math.random()-.5)*.8); }
        if(stage>=2) {
          const root=new THREE.Mesh(new THREE.ConeGeometry(.25,.78,10),this.mat(0xef8736));
          root.position.set(0,-.12,.02); root.rotation.x=Math.PI; g.add(root);
          this.addBox(g,0,.05,.02,.08,.16,.08,0x4d873e);
        }
        break;
      case 'potato':
        stem(.65); leaf(.28,.48,0,.33,.13,.2,-.4); leaf(-.28,.55,0,.34,.13,.2,.4);
        leaf(0,.82,.22,.28,.13,.19,0);
        if(stage>=2) for(let i=0;i<3;i++) fruit((i-1)*.25,.04,.16,.22,.15,.16,0xc39a68);
        break;
      case 'tomato':
        stem(1.0); leaf(.25,.45,0,.38,.12,.19,-.4); leaf(-.27,.68,.02,.38,.12,.19,.4);
        leaf(.18,.92,0,.34,.1,.17,-.35);
        if(stage>=2) fruit(.14,.55,.25,.25,.24,.22,0xe24b3c);
        if(stage>=3) {fruit(-.22,.75,.19,.22,.21,.2,0xe94e3d);fruit(.33,.9,0,.2,.2,.2,0xd93f38);}
        break;
      case 'strawberry':
        stem(.45);
        for(let i=0;i<5;i++){const a=i*Math.PI*2/5;leaf(Math.cos(a)*.3,.34,Math.sin(a)*.25,.2,.07,.13,Math.cos(a));}
        if(stage>=2) for(let i=0;i<3;i++) fruit((i-1)*.22,.12,.18,.13,.2,.13,0xe94e69);
        if(stage>=3) for(let i=0;i<3;i++) fruit((i-1)*.22,.12,.18,.035,.035,.035,0xffe6a1);
        break;
      case 'pumpkin':
        stem(.28); leaf(.35,.25,0,.38,.08,.24,-.25); leaf(-.3,.25,.08,.35,.08,.23,.35);
        if(stage>=2) {
          const p=fruit(0,.24,0,.58,.48,.56,0xe98b34);
          p.rotation.y=.3;
          for(let i=0;i<5;i++){const a=i*Math.PI*2/5;const rib=fruit(Math.cos(a)*.37,.25,Math.sin(a)*.37,.1,.42,.1,0xd9772d);}
        }
        break;
      case 'sunflower':
        stem(1.3); leaf(.32,.45,0,.42,.09,.18,-.4); leaf(-.3,.75,0,.4,.09,.18,.4);
        if(stage>=2) flowerHead();
        if(stage>=3) fruit(0,1.05,.08,.13,.13,.1,0x4f3725);
        break;
    }
    g.scale.setScalar(growth);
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
    this.sun.intensity=.28+daylight*2.55;this.ambient.intensity=.68+daylight*1.25;
    this.sun.color.setHSL(.105 + daylight * .005, .55, .72);
    const sky=new THREE.Color().setHSL(.56,.5,.28+daylight*.32);this.scene.background=sky;this.scene.fog.color.copy(sky);
    this.sun.position.set(-35*Math.cos(this.dayTime*Math.PI*2),25+daylight*45,25*Math.sin(this.dayTime*Math.PI*2));
    if(this.sunDisc&&this.sunGlow){
      const sunDirection=this.sun.position.clone().normalize().multiplyScalar(155);
      this.sunDisc.position.copy(sunDirection);
      this.sunGlow.position.copy(sunDirection);
    }
    this.clouds.forEach(c=>{c.position.x+=dt*.35;if(c.position.x>90)c.position.x=-90;});
    this.animalMeshes.forEach(a=>{
      a.phase += dt;
      const moving = Math.sin(a.phase * .45);
      a.group.position.x = a.x + moving * .55;
      a.group.position.z = a.z + Math.cos(a.phase * .3) * .4;
      a.group.rotation.y = Math.sin(a.phase * .4) * .3;
      a.body.position.y = .82 + Math.abs(Math.sin(a.phase * 2.2)) * .035;
      a.headPivot.rotation.z = Math.sin(a.phase * 1.3) * .07;
      a.legs.forEach((leg,i)=>{ leg.rotation.x = Math.sin(a.phase * 3 + (i % 2) * Math.PI) * .32; });
      if(a.tail) a.tail.rotation.z = -.45 + Math.sin(a.phase * 2.5) * .18;
    });
    if (this.waterSurface) {
      const w = this.waterSurface; w.time += dt;
      const attr = w.mesh.geometry.attributes.position;
      for (let i=0;i<attr.count;i++) {
        const x=w.base[i*3], y=w.base[i*3+1];
        const radius=Math.sqrt(x*x+y*y);
        attr.setZ(i, Math.sin(x*.72+w.time*1.35)*.035 + Math.cos(y*.55-w.time)*.026 + Math.sin(radius*.8-w.time*1.6)*.018);
      }
      attr.needsUpdate=true; w.mesh.geometry.computeVertexNormals();
      w.ripples.forEach(r=>{
        const t=(w.time*.16+r.phase*.37)%1;
        r.mesh.scale.setScalar(.45+t*1.9);
        r.mesh.material.opacity=(1-t)*.22;
      });
    }
    this.updatePlayer(dt);
    this.updateCropVisuals();
    this.updateCamera();
    if(performance.now()-this.lastSave>12000){this.save();this.lastSave=performance.now();}
    this.renderUI();
  }

  updatePlayer(dt) {
    const forward=(this.keys.KeyW||this.keys.ArrowUp?1:0)+(this.keys.KeyS||this.keys.ArrowDown?-1:0)-this.move.z;
    const side=(this.keys.KeyD||this.keys.ArrowRight?1:0)-(this.keys.KeyA||this.keys.ArrowLeft?1:0)+this.move.x;
    const len=Math.hypot(forward,side)||1,speed=(this.keys.ShiftLeft||this.keys.ShiftRight?9:5.2)*(this.inVehicle?1.55:1);
    if(forward||side){
      const angle=this.yaw,dx=(side*Math.cos(angle)-forward*Math.sin(angle))/len,dz=(-forward*Math.cos(angle)-side*Math.sin(angle))/len;
      this.player.position.x=THREE.MathUtils.clamp(this.player.position.x+dx*speed*dt,-88,88);
      this.player.position.z=THREE.MathUtils.clamp(this.player.position.z+dz*speed*dt,-88,88);
      this.player.rotation.y=Math.atan2(dx,dz);
      this.body.position.y=Math.abs(Math.sin(performance.now()*.012))*.08;
      this.arms.forEach((a,i)=>a.rotation.x=Math.sin(performance.now()*.012+i*Math.PI)*.45);
      if (this.legs) this.legs.forEach((leg,i)=>leg.rotation.x=Math.sin(performance.now()*.012+i*Math.PI)*.45);
    }else{this.body.position.y=0;this.arms.forEach(a=>a.rotation.x=0);if(this.legs)this.legs.forEach(leg=>leg.rotation.x=0);}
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