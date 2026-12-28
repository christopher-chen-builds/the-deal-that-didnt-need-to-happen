// Small DevTools Protocol harness. Run a disposable, loopback-only Chrome profile.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

export async function browser() {
  const profile = await mkdtemp(join(tmpdir(),'deal-test-'))
  const binary = process.env.CHROME || (process.platform==='darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome')
  const chrome = spawn(binary, ['--headless=new','--hide-scrollbars','--no-first-run','--no-default-browser-check',
    '--disable-background-networking','--disable-sync','--disable-extensions','--disable-component-update',
    '--disable-default-apps','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
    {stdio:['ignore','ignore','pipe']})
  let log = ''
  chrome.stderr.on('data', b=>{log+=b})
  chrome.on('error', e=>{log+=String(e)})
  async function close() {
    if(chrome.pid && chrome.exitCode===null && !chrome.signalCode) {
      const done=once(chrome,'exit')
      chrome.kill()
      await done
    }
    await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:100})
  }
  try {
    for(let i=0; i<150 && !log.includes('DevTools listening'); i++) await delay(100)
    const port = log.match(/ws:\/\/127\.0\.0\.1:(\d+)/)?.[1]
    if(!port) throw Error('Chrome did not start. Check CHROME and the browser installation.')
    const pages = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
    const socket = new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl)
    await once(socket,'open')
    const pending = new Map(), events=[]
    let id=0
    socket.onmessage=({data})=>{
      const msg=JSON.parse(data)
      if(msg.id) {
        const {resolve,reject}=pending.get(msg.id)
        if(msg.error) reject(Error(msg.error.message))
        else resolve(msg.result)
        pending.delete(msg.id)
      } else events.push(msg)
    }
    function send(method,params={}) {
      return new Promise((resolve,reject)=>{
        socket.send(JSON.stringify({id:++id,method,params}))
        pending.set(id,{resolve,reject})
      })
    }
    for (const domain of ['Runtime','Page','Network','Log']) await send(domain+'.enable')
    async function js(expression) {
      const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description||'Page error')
      return r.result.value
    }
    const paint=()=>js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
    async function size(width,height,scale=1) {
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:scale,mobile:false})
      await paint()
    }
    async function open(url) {
      const before=events.length
      await send('Page.navigate',{url})
      for(let i=0;i<100 && !events.slice(before).some(e=>e.method==='Page.loadEventFired');i++) await delay(30)
      await paint()
    }
    async function shot(path) {
      await paint()
      const {data}=await send('Page.captureScreenshot',{format:'png'})
      const {writeFile}=await import('node:fs/promises')
      await writeFile(path, Buffer.from(data,'base64'))
    }
    return {send,js,paint,events,open,size,shot,close:async()=>{socket.close();await close()}}
  } catch (e) {await close(); throw e}
}
