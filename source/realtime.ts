export type RealtimeEvent = { event: string; payload: Record<string, unknown>; topic: string };
export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export class RealtimeRoom {
  private socket: WebSocket | null = null;
  private heartbeat: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private ref = 0;
  private joinRef = '';
  private stopped = false;
  private state: ConnectionState = 'connecting';

  constructor(
    private readonly supabaseUrl: string,
    private readonly publishableKey: string,
    private readonly topic: string,
    private readonly onEvent: (event: RealtimeEvent) => void,
    private readonly onState: (state: ConnectionState) => void,
  ) {
    this.connect();
  }

  private setState(state: ConnectionState): void {
    if (this.state === state) return;
    this.state = state;
    this.onState(state);
  }

  private nextRef(): string { this.ref += 1; return String(this.ref); }

  private connect(): void {
    if (this.stopped) return;
    this.setState(this.reconnectAttempt === 0 ? 'connecting' : 'reconnecting');
    const base = new URL(this.supabaseUrl);
    const wsBase = base.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsBase}//${base.host}/realtime/v1/websocket?apikey=${encodeURIComponent(this.publishableKey)}&vsn=2.0.0`;
    const socket = new WebSocket(wsUrl);
    this.socket = socket;

    socket.addEventListener('open', () => {
      if (this.stopped || socket !== this.socket) return;
      this.joinRef = this.nextRef();
      socket.send(JSON.stringify([
        this.joinRef,
        this.nextRef(),
        `realtime:mesa:${this.topic}`,
        'phx_join',
        {
          config: {
            broadcast: { ack: false, self: false },
            presence: { enabled: false, key: '' },
            postgres_changes: [],
            private: false,
          },
        },
      ]));
      this.heartbeat = window.setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify([null, this.nextRef(), 'phoenix', 'heartbeat', {}]));
        }
      }, 25000);
    });

    socket.addEventListener('message', (message) => {
      let packet: unknown;
      try { packet = JSON.parse(String(message.data)); } catch { return; }
      if (!Array.isArray(packet) || packet.length < 5) return;
      const eventName = String(packet[3] ?? '');
      const payload = packet[4] as Record<string, unknown> | null;
      if (eventName === 'phx_reply' && packet[0] === this.joinRef && payload?.status === 'ok') {
        this.reconnectAttempt = 0;
        this.setState('connected');
        return;
      }
      if (eventName === 'phx_reply' && packet[0] === this.joinRef && payload?.status === 'error') {
        this.setState('reconnecting');
        socket.close(4000, 'join rejected');
        return;
      }
      if (eventName === 'broadcast' && payload && typeof payload.event === 'string') {
        this.onEvent({ event: payload.event, payload: (payload.payload as Record<string, unknown>) ?? {}, topic: this.topic });
      }
      if (eventName === 'system' && payload?.status === 'error') {
        this.setState('reconnecting');
        socket.close(4001, 'realtime error');
      }
    });

    socket.addEventListener('close', () => {
      if (this.heartbeat !== null) window.clearInterval(this.heartbeat);
      this.heartbeat = null;
      if (this.stopped || socket !== this.socket) return;
      this.setState('disconnected');
      this.scheduleReconnect();
    });
    socket.addEventListener('error', () => {
      if (socket.readyState === WebSocket.OPEN) socket.close();
    });
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer !== null) return;
    this.reconnectAttempt += 1;
    const delay = Math.min(15000, 700 * (2 ** Math.min(this.reconnectAttempt, 5))) + Math.round(Math.random() * 250);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  send(event: string, payload: Record<string, unknown>): boolean {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN || this.state !== 'connected') return false;
    socket.send(JSON.stringify([
      this.joinRef,
      this.nextRef(),
      `realtime:mesa:${this.topic}`,
      'broadcast',
      { type: 'broadcast', event, payload },
    ]));
    return true;
  }

  close(): void {
    this.stopped = true;
    if (this.heartbeat !== null) window.clearInterval(this.heartbeat);
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.heartbeat = null;
    this.reconnectTimer = null;
    this.socket?.close(1000, 'closed');
    this.socket = null;
    this.setState('disconnected');
  }
}
