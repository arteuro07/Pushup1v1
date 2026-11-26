export interface Env { ASSETS: Fetcher; GAME_HUB: DurableObjectNamespace<GameHub> }

type Attachment = { name: string; roomId?: string; waiting: boolean };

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
  constructor(state: DurableObjectState) { this.state = state; }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/ws/matchmaking' || request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket endpoint', { status: 426 });
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ name: 'Joueur', waiting: false } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void {
    try {
      const data = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message));
      const attachment = (socket.deserializeAttachment() || { name: 'Joueur', waiting: false }) as Attachment;
      const peers = this.state.getWebSockets();
      if (data.type === 'join') {
        attachment.name = typeof data.name === 'string' ? data.name.slice(0, 24) : 'Joueur';
        const other = peers.find(peer => {
          if (peer === socket || peer.readyState !== WebSocket.OPEN) return false;
          const info = peer.deserializeAttachment() as Attachment | null;
          return Boolean(info?.waiting && !info.roomId);
        });
        if (other) {
          const otherInfo = other.deserializeAttachment() as Attachment;
          const roomId = crypto.randomUUID();
          attachment.waiting = false; attachment.roomId = roomId;
          otherInfo.waiting = false; otherInfo.roomId = roomId;
          socket.serializeAttachment(attachment); other.serializeAttachment(otherInfo);
          other.send(JSON.stringify({ type: 'matched', roomId, opponentName: attachment.name, opponentType: 'human' }));
          socket.send(JSON.stringify({ type: 'matched', roomId, opponentName: otherInfo.name, opponentType: 'human' }));
        } else {
          attachment.waiting = true;
          socket.serializeAttachment(attachment);
          socket.send(JSON.stringify({ type: 'searching' }));
        }
      } else if (data.type === 'score') {
        const roomId = attachment.roomId;
        if (!roomId) return;
        const reps = Math.max(0, Math.min(500, Math.floor(Number(data.reps) || 0)));
        for (const peer of peers) {
          if (peer !== socket && peer.readyState === WebSocket.OPEN) {
            const info = peer.deserializeAttachment() as Attachment | null;
            if (info?.roomId === roomId) peer.send(JSON.stringify({ type: 'score', reps }));
          }
        }
      }
    } catch { socket.send(JSON.stringify({ type: 'error', message: 'Message invalide' })); }
  }

  webSocketClose(socket: WebSocket): void {
    const attachment = socket.deserializeAttachment() as Attachment | null;
    if (!attachment?.roomId) return;
    for (const peer of this.state.getWebSockets()) {
      const info = peer.deserializeAttachment() as Attachment | null;
      if (info?.roomId === attachment.roomId && peer.readyState === WebSocket.OPEN) {
        peer.send(JSON.stringify({ type: 'opponent_left' }));
        peer.serializeAttachment({ ...info, roomId: undefined, waiting: false });
      }
    }
  }
  webSocketError(socket: WebSocket): void { this.webSocketClose(socket); }
}
