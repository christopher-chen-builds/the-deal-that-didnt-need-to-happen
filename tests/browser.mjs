import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {browser} from './chrome.mjs'
import {listen} from '../serve.mjs'

const capture=process.argv.includes('--capture')
const {server,url}=await listen()
const c=await browser().catch(e=>{server.close();throw e})
const {js,paint,send,size,events}=c
const $=s=>'document.querySelector('+JSON.stringify(s)+')'
const text=s=>js($(s)+'.textContent')
const click=async s=>{ await js($(s)+'.click()'); await paint() }
async function set(s,value,event='input') {
  await js(`${$(s)}.value=${JSON.stringify(value)};${$(s)}.dispatchEvent(new Event('${event}',{bubbles:true}))`)
}
async function key(key,code) {
  const data={key,code:key,windowsVirtualKeyCode:code,...(key==='Enter'?{text:String.fromCharCode(13)}:{})}
  await send('Input.dispatchKeyEvent',{type:'keyDown',...data})
  await send('Input.dispatchKeyEvent',{type:'keyUp',...data})
}
async function pointer(s, pos=.5) {
  const box=await js(`(()=>{const e=${$(s)};e.scrollIntoView({block:'center'});return e.getBoundingClientRect().toJSON()})()`)
  await paint()
  const x=box.x+box.width*pos,y=box.y+box.height/2
  for(const type of ['mousePressed','mouseReleased']) {
    await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})
  }
  await paint()
}
async function fits(note) {
  await paint()
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true,note+' page overflow')
  const outside=await js(`Array.from(document.querySelectorAll('svg text,button,select,input,td,h1,h2,summary')).filter(e=>{
    const b=e.getBoundingClientRect();return b.width && (b.right>innerWidth+1||b.left < -1)
  }).map(e=>e.textContent)`)
  assert.deepEqual(outside,[],note+' clipped content')
  assert.equal(await js("new Set([...document.querySelectorAll('[id]')].map(e=>e.id)).size===document.querySelectorAll('[id]').length"),true)
}
async function axe(note) {
  const errors=await js(`axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']})
    .then(r=>r.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))`)
  assert.deepEqual(errors,[],note)
  console.log('Accessibility pass:',note)
}
async function snapshot(name) {
  if(process.env.EVIDENCE) await c.shot(join(process.env.EVIDENCE,name+'.png'))
}
async function captureView(w,h,name) {
  await size(w,h)
  await js("window.scrollTo(0,0);document.activeElement.blur()")
  await fits(name)
  assert.equal(await text('#ceiling'),'$6.02m')
  assert.match(await text('#result'),/Buy leads by \$1.02m/)
  assert.equal(await text('#original'),'Original Buy $3.69m')
  assert.equal(await js("document.querySelector('#price').getBoundingClientRect().bottom<=innerHeight"),true,name+' price cut off')
  if(capture) await c.shot('docs/'+name+'.png')
}
try {
  await size(1440,900)
  await c.open(url)
  console.log('Browser:',(await send('Browser.getVersion')).product)
  assert.equal(await js('document.querySelectorAll("#votes button").length'),4)
  await js(await readFile('node_modules/axe-core/axe.min.js','utf8'))
  await axe('opening')
  await snapshot('opening-desktop')
  const fixtures=JSON.parse(await readFile('tests/snapshots.json','utf8'))
  for(const {inputs,expected} of Object.values(fixtures)) {
    const got=await js(`import('./model.js').then(m=>{const r=m.evaluate(${JSON.stringify(inputs)});return {...r.scores,threshold:r.threshold}})`)
    for(const [name,value] of Object.entries(expected)) assert.ok(Math.abs(got[name]-value)<1e-9)
  }
  console.log('All 12 Python fixtures reproduced in Chrome.')
  for(const [w,h] of [[320,650],[768,1024],[390,844]]) {
    await size(w,h);await fits('vote '+w)
  }
  await snapshot('opening-phone')
  for(const path of ['Build','Buy','Walk','Partner']) {
    await pointer('#votes .'+path)
    assert.ok((await text('#pick')).includes(path))
    assert.match(await text('#result'),/Partner leads by \$1.98m/)
    assert.equal(await js("document.querySelectorAll('#plot polyline').length"),3)
    if(path!=='Partner') await click('#restart')
  }
  await send('Emulation.setTouchEmulationEnabled',{enabled:true})
  const point=await js("(()=>{const b=document.querySelector('#price').getBoundingClientRect();return {x:b.left+b.width*.25,y:b.top+b.height/2}})()")
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
  await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await paint()
  assert.match(await text('#result'),/Buy leads/)
  await send('Emulation.setTouchEmulationEnabled',{enabled:false})
  await click('#reset')
  await pointer('#price',.25)
  assert.match(await text('#result'),/Buy leads/)
  await click('#reset')
  await js("document.querySelector('#price').focus()")
  await key('ArrowRight',39)
  assert.equal(await text('#priceVal'),'$8.05m')
  await set('#price',5)
  assert.match(await text('#window'),/up to 9 months/)
  await captureView(390,844,'mobile')
  await captureView(1440,900,'desktop')
  await captureView(1200,630,'share')
  await size(768,1024)
  await fits('tablet')
  await snapshot('tablet')
  await size(320,700)
  await fits('narrow')
  await snapshot('narrow')
  await size(720,450,2)
  await fits('200% equivalent 1440 x 900')
  await snapshot('double-density')
  await send('Emulation.setPageScaleFactor',{pageScaleFactor:2})
  assert.equal(await js('visualViewport.scale'),2)
  await fits('2x page zoom')
  await send('Emulation.setPageScaleFactor',{pageScaleFactor:1})
  await size(1440,900)
  await click('#pricePin')
  await set('#scenario','Expensive integration','change')
  assert.equal(await text('#priceVal'),'$5.00m')
  assert.equal(await text('#integrationVal'),'$5.00m')
  await click('#reset')
  assert.equal(await text('#pricePin'),'Pin')
  for(const [name,winner] of Object.entries({'Lower purchase price':'Buy','Build delay':'Partner','In-house advantage':'Build','Expensive integration':'Partner','Low demand':'Walk away','Original case':'Partner'})) {
    await set('#scenario',name,'change')
    assert.ok((await text('#result')).startsWith(winner+' leads'),name)
  }
  await click('#more')
  const ids=await js("Array.from(document.querySelectorAll('input[type=range]'),e=>e.id)")
  assert.equal(ids.length,11)
  for(const id of ids) {
    await click('#'+id+'Pin')
    assert.equal(await text('#'+id+'Pin'),'Pinned')
    await click('#'+id+'Pin')
    const current=await text('#'+id+'Val')
    await set('#'+id,0)
    assert.notEqual(await text('#'+id+'Val'),current)
    await set('#'+id,await js($('#'+id)+'.max'))
    assert.ok(!(await text('#result')).includes('NaN'))
    await click('#reset')
  }
  await set('#rate',0)
  assert.deepEqual(await js("Array.from(document.querySelectorAll('#money td:nth-child(5)'),e=>e.textContent)"),['6.000','7.813','8.000','0.000'])
  await set('#share',100)
  await set('#price',10)
  assert.match(await text('#result'),/tie at \$6.00m/)
  await set('#synergyDelay',60)
  assert.equal(await text('#money tr:nth-child(3) td:nth-child(4)'),'0.000')
  await set('#demand',0)
  assert.equal(await text('#ceiling'),'−$1.20m')
  await click('#reset')
  await click('#methodLink')
  assert.equal(await js("document.querySelector('#method').open"),true)
  await axe('expanded desktop')
  await size(390,844)
  await fits('expanded mobile')
  await axe('expanded mobile')
  await click('#more')
  await js("document.querySelector('#map button').focus()")
  await key('ArrowRight',39)
  assert.equal(await js("document.activeElement===document.querySelectorAll('#map button')[1]"),true)
  await key('Enter',13)
  assert.equal(await text('#synergyDelayVal'),'4 mo')
  assert.equal(await text('#priceVal'),'$12.00m')
  await click('#map button:last-of-type')
  assert.equal(await text('#synergyDelayVal'),'60 mo')
  assert.equal(await text('#priceVal'),'$0.00m')
  await click('#reset')
  await js("document.querySelector('.below').scrollIntoView()")
  await snapshot('map-mobile')
  await size(1440,900)
  await js("document.querySelector('.below').scrollIntoView()")
  await snapshot('map-desktop')
  await click('#restart')
  assert.equal(await js("document.querySelector('#results').hidden"),true)
  assert.equal(await js('Array.from(document.links).every(a=>a.hash?!!document.getElementById(a.hash.slice(1)):a.protocol==="https:")'),true)
  assert.equal(await js('Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)'),true)
  assert.equal((await fetch(url+'?price=bad')).status,404)
  const errors=events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Network.loadingFailed'||
    (e.method==='Log.entryAdded'&&e.params.entry.level==='error')||
    (e.method==='Runtime.consoleAPICalled'&&e.params.type==='error')||
    (e.method==='Network.responseReceived'&&e.params.response.status>=400))
  assert.deepEqual(errors,[])
  const urls=[...new Set(events.filter(e=>e.method==='Network.requestWillBeSent').map(e=>e.params.request.url))]
  assert.ok(urls.every(u=>u.startsWith(url)),JSON.stringify(urls))
  console.log('Requests restricted to',urls.map(u=>u.slice(url.length)||'index').join(', '))
  console.log('Passed votes, presets, 11 sliders and pins, keyboard, map, reset, thresholds, table, layouts, links and console.')
} finally {await c.close();server.close()}
