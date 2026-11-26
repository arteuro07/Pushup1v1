export interface Env { ASSETS: Fetcher; GAME_HUB: DurableObjectNamespace<GameHub> }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/ws/')) {
      const id = env.GAME_HUB.idFromName('global-matchmaking');
      return env.GAME_HUB.get(id).fetch(request);
    }
    if (url.pathname === '/api/health') return Response.json({ ok: true, service: 'pushup-web-v2' });
    return env.ASSETS.fetch(request);
  },
};

export class GameHub implements DurableObject {
  private state: DurableObjectState;
  private waiting: WebSocket[] = [];
  private names = new Map<WebSocket, string>();
  private rooms = new Map<string, WebSocket[]>();

  constructor(state: DurableObjectState) { this.state = state; }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/ws/matchmaking' || request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket endpoint', { status: 426 });
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    this.state.acceptWebSocket(server);
    this.names.set(server, 'Joueur');
    this.waiting.push(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void {
    try {
      const data = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message));
      if (data.type === 'join') {
        const safeName = typeof data.name === 'string' ? data.name.slice(0, 24) : 'Joueur';
        this.names.set(socket, safeName);
        const otherIndex = this.waiting.findIndex(ws => ws !== socket && ws.readyState === WebSocket.OPEN);
        if (otherIndex >= 0) {
          const other = this.waiting.splice(otherIndex, 1)[0];
          const roomId = crypto.randomUUID();
          this.rooms.set(roomId, [other, socket]);
          other.send(JSON.stringify({ type: 'matched', roomId, opponentName: safeName, opponentType: 'human' }));
          socket.send(JSON.stringify({ type: 'matched', roomId, opponentName: this.names.get(other) || 'Joueur', opponentType: 'human' }));
        } else if (!this.waiting.includes(socket)) this.waiting.push(socket);
      } else if (data.type === 'score') {
        for (const [roomId, players] of this.rooms) if (players.includes(socket)) {
          const reps = Math.max(0, Math.min(500, Math.floor(Number(data.reps) || 0)));
          for (const peer of players) if (peer !== socket && peer.readyState === WebSocket.OPEN) peer.send(JSON.stringify({ type: 'score', reps, roomId }));
        }
      }
    } catch { socket.send(JSON.stringify({ type: 'error', message: 'Message invalide' })); }
  }

  webSocketClose(socket: WebSocket): void { this.waiting = this.waiting.filter(ws => ws !== socket); this.names.delete(socket); for (const [id, players] of this.rooms) if (players.includes(socket)) { for (const peer of players) if (peer !== socket && peer.readyState === WebSocket.OPEN) peer.send(JSON.stringify({ type: 'opponent_left' })); this.rooms.delete(id); } }
  webSocketError(socket: WebSocket): void { this.webSocketClose(socket); }
}
