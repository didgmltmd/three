import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server=process.env.ORBIT_URL ? null : await preview({preview:{host:'127.0.0.1',port:0}})
const root=process.env.ORBIT_URL || server.resolvedUrls.local[0]
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:1366,height:768},hasTouch:true,
    deviceScaleFactor:process.env.GITHUB_ACTIONS ? .65 : 1})
  page.setDefaultTimeout(18000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{ if(msg.type()==='error') {console.error(msg.text());errors.push(msg.text())} })
  const maps=new Set()
  page.on('response',r=>{
    if(r.status()>=400)errors.push(r.url())
    if(r.url().includes('/maps/')){
      if(!r.url().startsWith(new URL('maps/',root).href))errors.push(r.url())
      if(r.status()===304&&maps.has(r.url()))return
      if(r.headers()['content-type']?.startsWith('image/'))maps.add(r.url())
      else errors.push([r.url(),r.status(),r.headers()['content-type']])
    }
  })
  await page.addInitScript(()=>{
    const draw=WebGL2RenderingContext.prototype.drawElements
    window.draws=0
    WebGL2RenderingContext.prototype.drawElements=function(...args){
      window.draws++
      return draw.apply(this,args)
    }
    const RealAudio=window.AudioContext
    window.AudioContext=class extends RealAudio {constructor(){super();window.testAudio=this}}
  })
  await page.goto(root)
  await page.waitForFunction(()=>window.draws>=3)
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForSelector('#system .orbiter[style]')
  await page.mouse.move(680,330)
  const fly=async(delta,hash)=>{
    await page.mouse.wheel(0,delta)
    await page.waitForSelector('body.flying')
    await page.waitForURL('**/#'+hash)
    await page.waitForSelector('body:not(.flying)')
  }
  await fly(110,'mercury')
  await fly(110,'venus')
  await fly(-110,'mercury')
  await fly(-110,'orbits')
  console.log('스크롤 왕복 통과')
  await page.click('#motion')
  const positions=()=>page.locator('.orbiter').evaluateAll(items=>items.map(b=>[b.textContent,Math.round(b.offsetLeft),Math.round(b.offsetTop),Math.round(b.offsetWidth),b.hidden]))
  console.log('시점',await positions())
  const before=JSON.stringify(await positions())
  await page.mouse.move(450,200)
  await page.mouse.down()
  await page.mouse.move(600,320,{steps:4})
  await page.mouse.up()
  await page.waitForFunction(old=>JSON.stringify([...document.querySelectorAll('.orbiter')].map(b=>[b.textContent,Math.round(b.offsetLeft),Math.round(b.offsetTop),Math.round(b.offsetWidth),b.hidden]))!==old,before)
  await page.mouse.wheel(0,-120)
  await page.click('#home')
  await page.click('#names')
  await page.waitForSelector('.orbiter span',{state:'hidden'})
  await page.click('#names')
  await page.click('#tour')
  await page.waitForSelector('#film:not([hidden])')
  await page.waitForFunction(()=>Number(document.querySelector('#seek').value)>.1)
  await page.click('#play-film')
  for(const [value,chapter] of [[6,'토성'],[12,'목성'],[23,'지구'],[31,'태양'],[37,'전경']]){
    await page.locator('#seek').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'))},value)
    await page.waitForFunction(word=>document.querySelector('#shot').textContent.includes(word),chapter)
    await page.waitForTimeout(200)
  }
  await page.keyboard.press('Escape')
  await page.waitForSelector('#tour')
  await page.click('#motion')
  await page.click('[data-view=explore]')
  await page.waitForSelector('#explore:not([hidden])')
  await page.waitForURL('**/#mercury')
  await page.locator('.choice').nth(5).click()
  await page.waitForURL('**/#saturn')
  const layout=()=>page.evaluate(()=>{
    const box=s=>document.querySelector(s).getBoundingClientRect()
    const profile=box('#profile'),rail=box('.rail')
    const {width,height}=box('#stage')
    const item=box('.choice[aria-current] .mini')
    return {
      w:width,h:height,top:Math.round(profile.top),gap:Math.round(rail.top-profile.bottom),
      hero:Math.round(box('h1').width),lines:Math.round(box('#description').height/parseFloat(getComputedStyle(document.querySelector('#description')).lineHeight)),
      icon:Math.round(item.width),overflow:Math.max(0,document.body.scrollWidth-width),
      title:document.querySelector('h1').textContent
    }
  })
  for(const [width,height] of [[1366,768],[1920,1080],[1024,768],[820,1180],[390,844],[360,740],[375,667],[320,568],[844,390],[1280,800]]){
    await page.setViewportSize({width,height})
    const l=await layout()
    console.log(width,height,'간격',l.gap,'줄 수',l.lines)
    assert(l.gap>0&&l.overflow===0&&l.icon>10)
  }
  assert.equal(await page.textContent('h1'),'Saturn')
  await page.mouse.move(900,300)
  await page.mouse.down()
  await page.mouse.move(965,382,{steps:4})
  await page.mouse.up()
  await page.locator('#reset').waitFor()
  await page.keyboard.down('Shift')
  await page.mouse.wheel(0,-240)
  await page.keyboard.up('Shift')
  await page.waitForSelector('body.zoom')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#reset',{state:'hidden'})
  await page.click('#sound')
  await page.waitForFunction(()=>window.testAudio?.state==='running')
  for(const [i,id] of ['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune'].entries()){
    await page.locator('.choice').nth(i).click()
    await page.waitForFunction(name=>document.querySelector('h1').textContent===name,id)
    await page.waitForTimeout(650)
    await page.click('#more')
    assert.equal(await page.locator('dialog[open] dd').count(),5)
    await page.keyboard.press('Escape')
    console.log(id,(await layout()).lines)
  }
  await page.click('#sound')
  await page.waitForFunction(()=>window.testAudio?.state==='suspended')
  await page.click('#next')
  await page.waitForURL('**/#mercury')
  await page.keyboard.press('ArrowLeft')
  await page.waitForURL('**/#neptune')
  await page.click('[data-view=compare]')
  await page.locator('select').first().selectOption('5')
  await page.locator('select').last().selectOption('2')
  assert.match(await page.textContent('#ratio'),/9.45/)
  await page.click('[data-view=orbits]')
  await page.click('#motion')
  await page.click('#speed')
  assert.match(await page.textContent('#speed'),/15/)
  await page.locator('.orbiter').nth(4).click()
  await page.waitForURL('**/#jupiter')
  await page.setViewportSize({width:390,height:844})
  await page.tap('.choice:nth-child(6)')
  await page.waitForURL('**/#saturn')
  await page.tap('#more')
  await page.tap('dialog button')
  const touch=await page.context().newCDPSession(page)
  const pinch=(type,points)=>touch.send('Input.dispatchTouchEvent',{
    type, touchPoints:points.map((x,id)=>({x,y:250,id}))
  })
  await pinch('touchStart',[170])
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:170,y:95,id:0}]})
  await pinch('touchEnd',[])
  await page.waitForURL('**/#uranus')
  await page.waitForSelector('body:not(.flying)')
  console.log('모바일 비행 통과')
  await pinch('touchStart',[170,220])
  await pinch('touchMove',[130,260])
  await pinch('touchEnd',[])
  await page.waitForSelector('body.zoom')
  await page.tap('#reset')
  await page.waitForSelector('#reset',{state:'hidden'})
  if(await page.isVisible('#full')) {
    await page.click('#full')
    await page.waitForFunction(()=>!!document.fullscreenElement)
    await page.click('#full')
    await page.waitForFunction(()=>!document.fullscreenElement)
  }
  console.log('WebGL 호출 수',await page.evaluate(()=>window.draws))
  await page.goto(root+'?tour')
  await page.waitForFunction(()=>Number(document.querySelector('#seek').value)>.2)
  await page.tap('#leave')
  await page.tap('[data-view=explore]')
  await page.waitForURL('**/#saturn')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2'?null:original.call(this,type,...args)
    }
  })
  await page.reload()
  await page.waitForSelector('#fallback .saturn')
  assert.equal(maps.size,13)
  await page.tap('.choice:nth-child(3)')
  await page.waitForSelector('#fallback .earth')
  await page.goBack()
  await page.waitForSelector('#fallback .saturn')
  assert.deepEqual(errors,[])
  console.log('브라우저 검증 통과')
} finally {
  await browser.close()
  await server?.close()
}
