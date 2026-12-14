import {
  DoubleSide, Group, Mesh, OrthographicCamera, RingGeometry, Scene,
  ShaderMaterial, SphereGeometry, TextureLoader, Vector3, WebGLRenderer,
} from 'three'
import { planets } from './planets.js'
import { makeFlight } from './flight.js'

const mapNames = { earth: 'earth_daymap', venus: 'venus_atmosphere' }
// CSS 변수 속 상대 URL은 스타일시트 위치를 기준으로 해석되므로 문서 기준으로 먼저 확정한다.
const maps = new URL('maps/',document.baseURI).href
const tilts = [-.12, .1, -.26, .27, .12, .39, -1.35, .34, .02]
const colors = ['#d7d2c9','#ffca88','#6bb8ff','#ff9c65','#ffdfb9','#ffd294','#87f5fa','#6095ff','#ddddde']

export function miniature(i, size) {
  const el = document.createElement('i')
  el.className = 'mini ' + planets[i].id
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = `--map:url('${maps}${mapNames[planets[i].id] || planets[i].id}.jpg');--size:${size};--tilt:${-tilts[i]}rad`
  if (i === 5) el.append(document.createElement('i'))
  return el
}

// 월드 공간에서 광선과 고리 평면의 교점을 구해 행성에 드리우는 그림자를 계산한다.
// 지도 색은 디스플레이 RGB로 읽고, 출력 전에 별도의 색 공간 변환을 적용하지 않는다.
const vertexShader = `
  varying vec3 n, p;
  varying vec2 st;
  uniform vec3 center;
  uniform float radius;
  void main() {
    n = normalize(vec3(vec4(normalMatrix * normal,0.) * viewMatrix));
    p = ((modelMatrix * vec4(position,1.)).xyz - center) / radius;
    st = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`
const shared = `
  varying vec3 n, p;
  varying vec2 st;
  uniform vec3 axis, glow;
  uniform sampler2D rings;
  uniform float opacity;
  uniform vec3 lightDir,center;
  uniform float radius,solar;
  vec4 ringAt(float r) {
    return texture2D(rings, vec2(clamp((r-1.105)/1.225, 0., 1.),.5));
  }
  float grain() {
    return fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))))-.5;
  }
`
const surfaceShader = shared + `
  uniform sampler2D surface, clouds, night;
  uniform float phase;
  uniform int planet;
  void main() {
    vec3 N = normalize(n);
    float sun = dot(N,lightDir);
    float day = pow(max(0.,(sun+.065)/1.065),.52);
    vec3 V=normalize(cameraPosition-center-p*radius);
    float edge=1.-clamp(mix(N.z,dot(V,N),solar),0.,1.);
    vec3 base = texture2D(surface,st).rgb;
    vec3 city = vec3(0.);
    if(planet==2) {
      float cloud = texture2D(clouds,vec2(fract(st.x+phase),st.y)).r;
      base = mix(base*vec3(.93,1.03,1.16),vec3(1.),cloud*.93);
      city = texture2D(night,st).rgb * (1.-smoothstep(-.4,.08,sun)) * .88;
    }
    if(planet==5) {
      float lat = st.y*1000.;
      base = (base-.7)*1.18+.7;
      base *= vec3(1.04,.995,.972) + .009*sin(lat*1.7)+.005*sin(lat*.73);
      float plane = dot(lightDir,axis);
      float t = -dot(p,axis) / (abs(plane)<.001 ? .001 : plane);
      float r = length(p+lightDir*t);
      if(t>0. && r<2.33 && r>1.105) day *= 1.-.78*ringAt(r).a;
    }
    vec3 color = base*(vec3(.078,.088,.12) + day*vec3(1.19,1.105,1.01)) + city;
    color+=solar*base*vec3(.085,.108,.166)*(.5+.5*N.y);
    color+=solar*vec3(.09,.14,.27)*pow(edge,2.)*(1.-day);
    if(planet==2) color+=vec3(.95,.75,.53)*pow(max(0.,dot(reflect(-lightDir,N),V)),40.)*.38;
    float scatter = smoothstep(-.4,.6,sun);
    color += glow * pow(edge,3.) * (.045+.46*scatter);
    color += pow(edge,8.)*(.06+.36*scatter)*vec3(.81,.87,1.);
    color += grain()*.015;
    gl_FragColor=vec4(color,opacity);
  }
`
const ringShader = shared + `
  void main(){
    float r = length(p);
    vec4 band = ringAt(r);
    float closest = length(p-lightDir*min(dot(p,lightDir),0.));
    float shadow = smoothstep(.91,1.02,closest);
    float light = .84 + .135*dot(lightDir,p);
    float dust = sin(r*724.)*.045 + sin(r*377.)*.03 + grain()*.058;
    vec3 color = (band.rgb*vec3(1.87,1.8,1.64)+vec3(.135,.11,.09)+dust)
                 *light*mix(.125,1.,shadow);
    gl_FragColor=vec4(color,opacity*pow(band.a,.77));
  }
`
const haloShader = shared + `
  void main(){
    float d = length(p);
    float h = max(0., d-1.);
    float light = smoothstep(-.82,.85,dot(normalize(p),lightDir));
    gl_FragColor=vec4(glow, opacity*light*(.20*exp(-h*49.)+.07*exp(-h*6.))*(1.-smoothstep(.0,.58,h)));
  }
`

export function makeScene(canvas) {
  const gl = canvas.getContext('webgl2', { alpha:true, antialias:true })
  const renderer = gl && new WebGLRenderer({canvas, context:gl, alpha:true, antialias:true})
  const scene = new Scene()
  const camera = new OrthographicCamera(-1,1,1,-1,1,9000)
  camera.position.z = 4500
  const loader = new TextureLoader()
  const textures = new Map()
  function texture(name) {
    if (!textures.has(name)) {
      const tex = loader.load(maps+name, () => { dirty=true })
      tex.anisotropy = 4
      textures.set(name,tex)
    }
    return textures.get(name)
  }

  const sphere = new SphereGeometry(1,160,96)
  const ring = new RingGeometry(1.105,2.33,384).rotateX(-Math.PI/2)
  const halo = new RingGeometry(.89,1.6,192)
  const models = new Map()
  let flight
  const fallback = document.querySelector('#fallback')
  let dirty = true
  function create(i) {
    if (!renderer) {
      const el = miniature(i,'100%')
      fallback.append(el)
      return {el}
    }
    const group = new Group()
    const pivot = new Group()
    group.add(pivot)
    scene.add(group)
    const id = i===8?'moon':planets[i].id
    const uniforms = {
      planet:{value:i}, surface:{value:texture((mapNames[id] || id)+'.jpg')},
      rings:{value:i===5 ? texture('saturn_ring_alpha.png') : null},
      clouds:{value:i===2 ? texture('earth_clouds.jpg') : null},
      night:{value:i===2 ? texture('earth_nightmap.jpg') : null},
      axis:{value:new Vector3()}, center:{value:group.position}, radius:{value:1},
      glow:{value:new Vector3(...colors[i].slice(1).match(/../g).map(v=>parseInt(v,16)/255))},
      phase:{value:0}, opacity:{value:1}, solar:{value:0},
      lightDir:{value:new Vector3(-.820,.405,.404)},
    }
    function mesh(parent,geometry,fragmentShader,order) {
      const material = new ShaderMaterial({vertexShader,fragmentShader,uniforms,
        transparent:order!==1,depthWrite:order===1, ...(order===2 && {side:DoubleSide})})
      const item = new Mesh(geometry,material)
      item.renderOrder=order
      parent.add(item)
      return item
    }
    const body = mesh(pivot,sphere,surfaceShader,1)
    body.scale.y = [1,1,1,.995,.94,.914,.98,.983,1][i]
    if(i===5) mesh(pivot,ring,ringShader,2)
    const aura = mesh(group,halo,haloShader,0)
    aura.scale.y = body.scale.y
    return {group, pivot, body, aura, uniforms,tilt:tilts[i]}
  }
  function modelFor(i){
    if(!models.has(i))models.set(i,create(i))
    return models.get(i)
  }
  function fly(params){
    if(!flight){
      flight=makeFlight(texture,modelFor)
      scene.add(flight.group)
    }
    flight.group.visible=true
    const frame=flight.draw({...params,dpr:renderer.getPixelRatio()})
    renderer.render(scene,frame.camera)
    dirty=false
    return frame
  }

  function resize(w,h) {
    if (!renderer) return
    camera.left = -w/2
    camera.right = w/2
    camera.top = h/2
    camera.bottom = -h/2
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(4000000/(w*h))))
    renderer.setSize(w,h,false)
    dirty = true
  }
  function draw(items,w,h) {
    if(flight)flight.group.visible=false
    for(const model of models.values()) {
      if (renderer) model.group.visible=false
      else model.el.hidden=true
    }
    for (const {i,x,y,r,tilt=0,spin=0,roll=0,opacity=1} of items) {
      const {group,pivot,body,aura,uniforms,el}=modelFor(i)
      const angle = tilts[i]+roll
      if (el) {
        el.hidden=false
        Object.assign(el.style,{left:x+'px',top:y+'px',width:r*2+'px',opacity,
          transform:`rotate(${-angle+tilt*.6}rad)`})
        el.style.setProperty('--pos',(50-spin*40)+'%')
        continue
      }
      group.visible=true
      uniforms.solar.value=0
      uniforms.lightDir.value.set(-.820,.405,.404)
      group.position.set(x-w/2,h/2-y,0)
      group.scale.setScalar(r)
      pivot.rotation.set(.295+tilt,0,angle,'ZXY')
      aura.rotation.set(0,0,angle)
      body.rotation.y = (i===2 ? -2.6 : i===4 ? -1.5 : .47) + spin
      uniforms.axis.value.set(0,1,0).applyQuaternion(pivot.quaternion)
      uniforms.radius.value=r
      uniforms.phase.value=spin*.035
      uniforms.opacity.value=opacity
    }
    renderer?.render(scene,camera)
    dirty=false
  }
  fallback.hidden=!!renderer
  canvas.hidden=!renderer
  return {resize,draw,fly,webgl:!!renderer,get flight(){return flight},get dirty(){return dirty}}
}
