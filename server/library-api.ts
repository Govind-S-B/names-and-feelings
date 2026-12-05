import type { IncomingMessage, ServerResponse } from 'node:http';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { LibraryStore, LOCAL_USER } from './library-store';

const MAX_BODY = 16 * 1024 * 1024;
async function body(request: IncomingMessage) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') throw new Error('Use application/json.');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('Request is too large.');
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function libraryHandler(store: LibraryStore) {
  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const path = request.url?.split('?')[0] ?? '';
    if (!path.startsWith('/api/')) return next();
    const send = (status: number, data: unknown) => {
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(data));
    };
    // No remote access to an unauthenticated local user's data, even if Vite is accidentally exposed.
    const host = request.headers.host ?? '';
    const localPeer = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress ?? '');
    if (!localPeer || !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host) ||
        (request.headers.origin && request.headers.origin !== `http://${host}` && request.headers.origin !== `https://${host}`) ||
        request.headers['sec-fetch-site'] === 'cross-site') return send(403, { error: 'Use the local app to access profiles.' });
    try {
      if (path === '/api/profiles' && request.method === 'GET') return send(200, { user: LOCAL_USER, profiles: store.profiles() });
      if (path === '/api/profiles' && request.method === 'POST') return send(201, store.createProfile((await body(request))?.name));
      const profile = path.match(/^\/api\/profiles\/([^/]+)$/);
      if (profile && request.method === 'DELETE') {
        store.deleteProfile(decodeURIComponent(profile[1]));
        return send(200, { deleted: true });
      }
      const match = path.match(/^\/api\/profiles\/([^/]+)\/(cards|import-saved)$/);
      if (match) {
        const id = decodeURIComponent(match[1]);
        if (match[2] === 'cards' && request.method === 'GET') return send(200, store.cards(id));
        if (match[2] === 'cards' && request.method === 'PATCH') return send(200, store.update(id, await body(request)));
        if (match[2] === 'import-saved' && request.method === 'POST') return send(200, store.importSaved(id, (await body(request))?.cards));
      }
      send(404, { error: 'Not found.' });
    } catch (error) {
      // Validation errors are safe to show; internal SQLite details are not.
      const message = (error as Error).message;
      const validation = /^(Use |Profile not found|Request is too large)/.test(message) || error instanceof SyntaxError;
      if (!validation) console.error('Profile storage failed:', error);
      send(message === 'Profile not found.' ? 404 : validation ? 400 : 500,
        { error: validation ? (error instanceof SyntaxError ? 'Invalid JSON.' : message) : 'Profile storage failed. Try again.' });
    }
  };
}
export function libraryPlugin(): Plugin {
  let projectRoot = '';
  const attach = (server: { middlewares: { use: (handler: ReturnType<typeof libraryHandler>) => void }; httpServer: { once: (event: string, callback: () => void) => unknown } | null }) => {
    const path = process.env.BNE_DB_PATH ?? resolve(projectRoot, '..', '.local', 'profiles.sqlite');
    mkdirSync(dirname(path), { recursive: true });
    const store = new LibraryStore(path);
    server.middlewares.use(libraryHandler(store));
    server.httpServer?.once('close', () => store.close());
  };
  return { name: 'local-profile-library', configResolved(config) { projectRoot = config.root; },
    configureServer(server) { attach(server); }, configurePreviewServer(server) { attach(server); } };
}
