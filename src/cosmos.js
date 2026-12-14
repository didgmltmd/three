import {
  AdditiveBlending, BackSide, BufferGeometry, DataTexture, Float32BufferAttribute,
  Group, IcosahedronGeometry, InstancedMesh, LinearFilter, MathUtils, Matrix4, Mesh,
  InstancedBufferGeometry, InstancedBufferAttribute, Object3D, PlaneGeometry, Points, RedFormat, RepeatWrapping, ShaderMaterial,
  SphereGeometry, Vector3
} from 'three'

const tau = Math.PI*2
const random = () => MathUtils.seededRandom()
const positionShader = `
  varying vec2 st;
  varying vec3 local;
  void main() {
    st=uv;
    local=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const turbulence = `
  uniform float time;
  uniform sampler2D field;
  float noise(vec2 p){
    vec2 q=fract(p);
    return texture2D(field,(floor(p)+q*q*(3.-2.*q)+.5)/256.).r;
  }
  float fbm(vec2 p){
    mat2 turn=mat2(1.68,-1.22,1.22,1.68);
    float a=noise(p)*.52;
    p=turn*p+5.; a+=noise(p)*.26;
    p=turn*p+9.; a+=noise(p)*.13;
    p=turn*p+7.; a+=noise(p)*.065;
    return a+noise(turn*p)*.0325;
  }
`
const glow = {transparent:true, blending:AdditiveBlending,depthWrite:false}
function material(uniforms, fragment, options={}) {
  return new ShaderMaterial({uniforms,vertexShader:positionShader,
    fragmentShader:'varying vec2 st; varying vec3 local;\n'+turbulence+fragment,...options})
}

function photosphere(uniforms){
  const sun=new Group()
  const core=new Mesh(new SphereGeometry(3.38,96,64), material(uniforms,`
    uniform mat4 modelMatrix;
    void main(){
      vec3 dir=normalize(local);
      vec2 p=st*vec2(84.,42.);
      float t=time*.34;
      float knots=fbm(p*.24+vec2(t*.3,t*.2));
      vec2 curl=vec2(fbm(p+t*.6),fbm(p+12.-t*.54));
      float granules=fbm(p*5.+curl*7.)*.46+fbm(p*12.+curl*8.+t)*.28;
      float heat=knots*.48+granules+curl.y*.28-.22;
      vec3 normalW=normalize(mat3(modelMatrix)*dir);
      float limb=dot(normalW,normalize(cameraPosition-normalW*3.38));
      vec3 plasma=mix(vec3(.96,.12,.009),vec3(1.,.77,.18),smoothstep(.19,.65,heat));
      plasma+=vec3(.42,.52,.85)*smoothstep(.56,.94,heat);
      plasma+=vec3(.16,.13,.08)*max(0.,limb);
      plasma+=vec3(.9,.61,.25)*pow(1.-clamp(limb,0.,1.),5.);
      gl_FragColor=vec4(plasma,1.);
    }`))
  sun.add(core)
  // 태양 가장자리의 불꽃과 긴 광선은 실제 카메라 거리로 투영한 원반에 그린다.
  const corona=new Mesh(new PlaneGeometry(2,2),material(uniforms,`
    void main(){
      vec2 p=local.xy*4.8;
      float r=length(p);
      vec2 dir=p/max(.0001,r);
      float t=time*.34;
      float h=max(0.,r-1.);
      float flow=fbm(dir*13.+r*3.-t);
      float flame=fbm(dir*60.+flow*6.-t*2.);
      float ray=noise(dir*180.+flow*4.);
      float billow=fbm(dir*5.+t*.3);
      float fire=exp(-h*(14.-9.*flow))*(.17+flame*flame*2.4+ray*.22);
      fire+=exp(-h*33.)*(.86+flame*1.45);
      float dust=exp(-h*1.55)*(.17+.52*billow+.14*ray);
      float streak=exp(-abs(p.y)*22.)*.3+exp(-abs(p.y)*125.)*.52;
      vec3 c=vec3(1.,.29,.035)*fire+vec3(1.,.36,.095)*dust;
      c+=vec3(1.,.56,.24)*streak*exp(-h*.82);
      gl_FragColor=vec4(c,(1.-smoothstep(3.8,4.8,r))*smoothstep(.91,1.01,r));
    }`,glow))
  corona.renderOrder=1
  sun.add(corona)

  // 자기력선을 따라 휘어지는 플라스마 입자
  const arches=[]
  for(let j=0;j<48;j++){
    const a=random()*tau, b=random()*Math.PI
    const base=new Vector3(Math.cos(a)*Math.sin(b),Math.cos(b),Math.sin(a)*Math.sin(b))
    const tangent=new Vector3(-Math.sin(a),0,Math.cos(a))
    const height=.15+random()**2*.78
    for(let k=0;k<240;k++){
      const u=Math.PI*random()
      const vertex=base.clone().multiplyScalar(3.33+height*Math.sin(u)+random()*.045)
      vertex.addScaledVector(tangent,Math.cos(u)*height*.72+random()*.08)
      arches.push(...vertex.toArray())
    }
  }
  const lines=new BufferGeometry()
  lines.setAttribute('position',new Float32BufferAttribute(arches,3))
  const loops=new Points(lines,new ShaderMaterial({uniforms,...glow,
    vertexShader:`
      uniform float time;
      varying float power;
      void main(){
        float wave=sin(dot(position,vec3(1.5,2.3,1.2))+time*.84);
        power=.2+wave*.15;
        vec3 p=position*(.988+.024*wave);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp(78./-eye.z,1.,14.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying float power;
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(1.,.28,.03,power*(1.-smoothstep(.0,.5,d)));
      }`}))
  sun.add(loops)
  return {sun,update(cam,t) {
    const dist=cam.position.length()
    corona.scale.setScalar(4.8*3.38/Math.sqrt(Math.max(.12,1-(3.38/dist)**2)))
    sun.rotation.y=t*.042
    corona.lookAt(cam.position)
  }}
}

function makeSky(uniforms){
  // 카메라의 위치만 따라가는 천구. 가까운 별가루와 달리 이동 시 시차가 없다.
  const sky=new Mesh(new SphereGeometry(450,72,48),material(uniforms,`
    uniform sampler2D skyMap;
    void main(){
      vec3 d=normalize(local);
      vec2 p=d.xy*2.6+d.z*vec2(.31,-.66);
      float cloud=fbm(p*3.7+fbm(p*1.9)*2.1);
      float arm=d.y-d.x*.32-.32+(cloud-.5)*.38;
      float mist=pow(cloud,2.4)*exp(-abs(arm)*3.1);
      vec3 sky=vec3(.009,.014,.035)+vec3(.16,.26,.5)*mist;
      sky+=vec3(.1,.075,.16)*cloud*cloud;
      sky+=texture2D(skyMap,st).rgb*vec3(.83,.89,1.14);
      gl_FragColor=vec4(sky,1.);
    }`,{side:BackSide,depthWrite:false}))
  sky.renderOrder=-10
  sky.rotation.set(-.22,-1.3,-.4)
  return sky
}

function starField(uniforms){
  const positions=[],size=[]
  for(let j=0;j<14200;j++){
    const a=random()*tau, v=random()*2-1, c=Math.sqrt(1-v*v)
    const r=j<12100?172+random()*132:12+random()*66
    positions.push(c*Math.sin(a)*r,v*r,c*Math.cos(a)*r)
    size.push(random()**5)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(positions,3))
  g.setAttribute('intensity',new Float32BufferAttribute(size,1))
  const dust=new Points(g,new ShaderMaterial({...glow,uniforms,
    vertexShader:`
      attribute float intensity;
      uniform float time, pixels;
      varying float shine;
      void main() {
        vec4 v=modelViewMatrix*vec4(position,1.);
        float nearby=1.-smoothstep(0.,46.,-v.z);
        shine=(.15+.75*intensity)*(.86+.14*sin(time*1.7+position.y))*smoothstep(0.,3.,-v.z);
        gl_PointSize=pixels*(1.1+intensity*3.6+nearby*1.5);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying float shine;
      void main(){
        float r=2.*length(gl_PointCoord-.5);
        gl_FragColor=vec4(.76,.86,1.,shine*(1.-smoothstep(.0,1.,r)));
      }`}))
  return dust
}

// 카메라의 전후 투영 차이를 이용해, 비행 속도와 깊이에 맞는 잔광을 만든다.
function lightTrails(uniforms){
  const geometry=new InstancedBufferGeometry()
  const quad=new PlaneGeometry(2,2)
  geometry.index=quad.index
  geometry.setAttribute('position',quad.attributes.position)
  const centers=[]
  for(let i=0;i<16000;i++)centers.push((random()-.5)*100,(random()-.5)*48,(random()-.5)*100)
  geometry.setAttribute('center',new InstancedBufferAttribute(new Float32Array(centers),3))
  const streaks=new Mesh(geometry,new ShaderMaterial({
    ...glow, uniforms,
    vertexShader:`
      uniform mat4 prior;
      uniform vec2 screen;
      uniform float shutter;
      attribute vec3 center;
      varying float brightness;
      varying vec2 corner;
      void main(){
        corner=position.xy;
        vec4 now=projectionMatrix*viewMatrix*vec4(center,1.);
        vec4 then=prior*vec4(center,1.);
        if(now.w<.35 || then.w<.2 || now.w>26.){
          gl_Position=vec4(2.,2.,2.,1.);
          brightness=0.;
          return;
        }
        vec2 delta=(then.xy/then.w-now.xy/now.w)*screen*shutter;
        float speed=length(delta);
        vec2 axis=delta/max(.00001,speed);
        float near=1.-smoothstep(1.,26.,now.w);
        float width=.7+1.8*near*near;
        vec2 offset=axis*min(speed,145.)*(position.y*.5+.5)
                   +vec2(-axis.y,axis.x)*position.x*width;
        now.xy+=offset*now.w/screen;
        brightness=(.07+.65*near)*smoothstep(.4,13.,speed);
        gl_Position=now;
      }`,
    fragmentShader:`
      varying float brightness;
      varying vec2 corner;
      void main(){
        float falloff=(1.-abs(corner.x))*(.5-.5*corner.y);
        gl_FragColor=vec4(.75,.84,1.,brightness*falloff);
      }`,
  }))
  streaks.frustumCulled=false
  streaks.renderOrder=3
  return streaks
}

function asteroidBelt(uniforms){
  const rocks=new IcosahedronGeometry(1,0)
  const rockShader=new ShaderMaterial({
    uniforms, vertexShader:`
      varying vec3 world;
      varying vec3 normalW;
      void main(){
        mat4 m=modelMatrix*instanceMatrix;
        world=(m*vec4(position,1.)).xyz;
        normalW=normalize(mat3(m)*normal);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,fragmentShader:`
      varying vec3 world;
      varying vec3 normalW;
      void main(){
        float incidence=dot(normalize(-world),normalize(normalW));
        float light=.084+.88*max(0.,incidence);
        vec3 c=vec3(.75,.65,.57)*light + vec3(.05,.064,.09);
        gl_FragColor=vec4(c,1.);
      }`})
  const belt=new InstancedMesh(rocks,rockShader,6600)
  const transform=new Object3D()
  for(let j=0;j<belt.count;j++){
    const a=random()*tau
    const width=random()+random()-1
    const r=15.8+width*1.84
    const size=.013+random()**6*.081
    transform.position.set(Math.cos(a)*r,(random()+random()-1)*.56,Math.sin(a)*r)
    transform.rotation.set(random()*tau,random()*tau,random()*tau)
    transform.scale.set(size,size*(.5+random()*.5),size*(.64+random()*.86))
    transform.updateMatrix()
    belt.setMatrixAt(j,transform.matrix)
  }
  return belt
}

export function cosmos(texture){
  MathUtils.seededRandom(83761)
  const field=new DataTexture(Uint8Array.from({length:65536},()=>random()*256),256,256,RedFormat)
  field.wrapS=field.wrapT=RepeatWrapping
  field.magFilter=field.minFilter=LinearFilter
  field.needsUpdate=true
  const uniforms={
    time:{value:0},field:{value:field},skyMap:{value:texture('stars_milky_way.jpg')},pixels:{value:1},
    prior:{value:new Matrix4()},screen:{value:[1,1]},shutter:{value:0},
  }
  const group=new Group()
  const sky=makeSky(uniforms)
  const belt=asteroidBelt(uniforms)
  const plasma=photosphere(uniforms)
  const last=new Matrix4()
  const trails=lightTrails(uniforms)
  group.add(sky,starField(uniforms),belt,plasma.sun,trails)
  return {group,update(cam,t,days,dpr,dt,expose){
    uniforms.prior.value.copy(last)
    last.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    uniforms.screen.value=[cam.view.fullWidth*.5,cam.view.fullHeight*.5]
    uniforms.shutter.value=Math.min(2.1,.027/Math.max(dt,.001))
    trails.visible=expose && t>.15
    uniforms.time.value=t
    uniforms.pixels.value=dpr
    sky.position.copy(cam.position)
    plasma.update(cam,t)
    belt.rotation.y=days*.0048+t*.009
  }}
}
