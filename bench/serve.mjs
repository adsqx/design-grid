import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { bundle, compare } from './bundle.mjs';

export async function serve(port = 0) {
  const script = await bundle({ globalName: 'current' });
  const previous = compare ? await bundle({ before: true, globalName: 'previous' }) : '';
  const html = await readFile(new URL('index.html', import.meta.url), 'utf8');
  const app = await readFile(new URL('page.js', import.meta.url), 'utf8');
  const server = createServer((request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    } else if (request.url === '/app.js') {
      response.writeHead(200, { 'Content-Type': 'text/javascript' });
      response.write(previous);
      response.write(script);
      response.end('\n' + app);
    } else response.writeHead(404).end();
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  return { server, url: 'http://127.0.0.1:' + server.address().port };
}

if (import.meta.main) {
  const { url } = await serve(Number(process.env.PORT ?? 4173));
  console.log('Design Grid  ' + url + '  (Ctrl+C to stop)');
}
