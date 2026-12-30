import assert from 'node:assert/strict'

// Use native keys from the initial ballot. No scripted focus, clicks or value assignments.
export async function phoneKeyboard(c, url) {
  const {send, js, paint} = c
  const codes = {Tab:9, Enter:13, Home:36, PageDown:34, ArrowRight:39, ArrowLeft:37, ArrowDown:40}
  async function key(name, count=1, shift=false) {
    const data = {key:name, code:name, windowsVirtualKeyCode:codes[name], modifiers:shift?8:0}
    if (name==='Enter') data.text='\r'
    for (let i=0;i<count;i++) {
      await send('Input.dispatchKeyEvent',{...data,type:'keyDown'})
      await send('Input.dispatchKeyEvent',{...data,type:'keyUp'})
    }
    await paint()
  }
  const active = () => js('document.activeElement.id')
  async function tabTo(id,reverse=false) {
    for(let n=0;n<28;n++) {
      if (await active()===id) return
      await key('Tab',1,reverse)
    }
    assert.fail('Could not tab to '+id)
  }
  async function check(result,ceiling) {
    const state = await js(`(()=>{
      const el=id=>document.getElementById(id)
      const sticky=el('live').getBoundingClientRect()
      const visible=e=>{
        const r=e.getBoundingClientRect()
        return r.width>0 && r.left>=0 && r.right<=innerWidth && r.top>=sticky.bottom-1 && r.bottom<=innerHeight+1
      }
      return {
        result:el('result').textContent, ceiling:el('ceiling').textContent,
        readable:sticky.height>0 ? el('live').innerText===el('result').textContent+' · Break-even '+el('ceiling').textContent
          : visible(el('ceiling')) && visible(el('result')),
        focused:visible(document.activeElement) && document.activeElement.matches(':focus-visible'),
        fits:document.documentElement.scrollWidth<=innerWidth && [...el('plot').querySelectorAll('text')].every(t=>{
          const r=t.getBoundingClientRect()
          return r.left>=0 && r.right<=innerWidth
        })
      }
    })()`)
    assert.deepEqual(state,{result,ceiling,readable:true,focused:true,fits:true})
    console.log('Keyboard:',result,'· break-even',ceiling)
  }
  for (const [width,height] of [[320,568],[390,844]]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true})
    await c.open(url)
    console.log('Phone keyboard',width,height)
    await key('Tab',3)
    assert.ok(await js("document.activeElement.matches('#votes .Partner')"))
    await key('Enter')
    assert.equal(await active(),'result')
    await key('Tab')
    assert.equal(await active(),'pricePin','First Tab should reach the first visible control')
    await key('Tab')
    assert.equal(await active(),'price')
    await key('PageDown')
    await key('ArrowLeft',4)
    await check('Buy leads by $0.02m','$6.02m')
    await key('ArrowRight')
    await check('Partner leads by $0.03m','$6.02m')
    await key('Tab')
    assert.equal(await active(),'reset')
    if (width===390) {
      // The same reset control stays focused as it moves above and below price.
      await c.size(1024,768)
      assert.equal(await active(),'reset')
      await key('Tab',2)
      assert.equal(await active(),'pricePin')
      await key('Tab',2,true)
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true})
      await paint()
      assert.equal(await active(),'reset')
    }
    await key('Tab',1,true)
    assert.equal(await active(),'price')
    await key('Home')
    await tabTo('share')
    await key('Home')
    await key('ArrowRight',3)
    await tabTo('more')
    await key('Enter')
    await tabTo('demand')
    await key('Home')
    await key('ArrowRight',7)
    await check('Walk away leads by $390','−$0.30m')
    assert.equal(await js("document.querySelector('#money tr:nth-child(2) td:nth-child(5)').innerText"),'−0.00039')
    await tabTo('integration',true)
    await key('Home')
    await tabTo('demand')
    await key('Home')
    await check('Buy & Walk away tie at $0.00m','$0.00m')
    // From the zero tie, a $0.10m integration bill and a 25% rate turn
    // the free acquisition into a loss at just 1% of forecast demand.
    await tabTo('rate',true)
    await key('ArrowRight',13)
    await tabTo('integration',true)
    await key('ArrowRight',2)
    await tabTo('demand')
    await key('ArrowRight')
    await check('Walk away leads by $177','−$177')
    assert.match(await js("document.querySelector('#plot svg').getAttribute('aria-label')"),/Buy ends at −\$177/)
  }

  // Enter the map by Tab and verify that only activation changes assumptions.
  const values = () => js("['priceVal','synergyDelayVal'].map(id=>document.getElementById(id).textContent)")
  async function checkCell(index, expected) {
    const cell = await js(`(()=>{
      const buttons=[...document.querySelectorAll('#map button')]
      const focused=document.activeElement
      const rect=focused.getBoundingClientRect()
      return [buttons.indexOf(focused),buttons.filter(b=>b.tabIndex===0).length,
        focused.tabIndex,focused.matches(':focus-visible'),rect.width>0 && rect.height>0]
    })()`)
    assert.deepEqual(cell,[index,1,0,true,true])
    assert.deepEqual(await values(),expected)
  }
  for (const [width,height] of [[390,844],[1440,900]]) {
    const mobile=width===390
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:mobile?2:1,mobile})
    await c.open(url)
    await key('Tab',3)
    await key('Enter')
    await tabTo('more')
    await key('Tab')
    const original=['$8.00m','4 mo']
    await checkCell(0,original)
    await key('ArrowRight',8)
    await checkCell(8,original)
    await key('ArrowRight')
    await checkCell(8,original)
    await key('Enter')
    const right=['$12.00m','60 mo']
    assert.deepEqual(await values(),right)
    await tabTo('more')
    await key('Tab')
    await checkCell(8,right)
    await key('ArrowDown')
    await checkCell(17,right)
    await key('ArrowLeft',8)
    await checkCell(9,right)
    await key('ArrowLeft')
    await checkCell(9,right)
    await key('Enter')
    assert.deepEqual(await values(),['$10.00m','0 mo'])
    console.log('Map edges',width,height,'passed. Arrows kept inputs intact. Enter applied $12m / 60mo and $10m / 0mo.')
  }
}
