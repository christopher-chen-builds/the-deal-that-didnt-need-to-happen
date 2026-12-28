import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' }

export async function listen() {
  const base = '/the-deal-that-didnt-need-to-happen/'
  const server = createServer(async (request, response) => {
    if (request.url === '/') return response.writeHead(302, { location: base }).end()
    const file = request.url === base ? 'index.html' : request.url.slice(base.length)
    if (request.url.startsWith(base) && /^[a-z]+\.(html|js|css|svg)$/.test(file)) {
      try {
        const body = await readFile('dist/' + file)
        return response.writeHead(200, {
          'Content-Type': types[file.split('.')[1]] + '; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store'
        }).end(body)
      } catch { /* Missing files get the same response as unknown routes. */ }
    }
    response.writeHead(404).end()
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { server, url: 'http://127.0.0.1:' + server.address().port + base }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log((await listen()).url)
