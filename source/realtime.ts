export type RealtimeEvent = {
  event: string;
  payload: Record<string, unknown>;
  topic: string;
};

export type ConnectionState = "connecting" | "connected" | "reconnecting" | "disconnected";

type PhoenixMessage = {
  topic?: string;
  event?: string;
  payload?: Record<string, unknown>;
  ref?: string | null;
  join_ref?: string | null;
};

/** Phoenix V1 object protocol for Supabase Realtime Broadcast. */
export class RealtimeRoom {
  private socket: WebSocket | null = null;
  private heartbeatTimer: number | null = null;
  private heartbeatTimeout: number | null = null;
  private joinTimeout: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private ref = 0;
  private joinRef = "";
  private pendingJoinRef = "";
  private pendingHeartbeatRef = "";
  private joined = false;
  private stopped = false;
  private state: ConnectionState = "connecting";
  private lastServerMessageAt = Date.now();
  private readonly channelTopic: string;

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState !== "visible" || this.stopped) return;
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN || Date.now() - this.lastServerMessageAt > 45000) {
      this.socket?.close(4002, "stale connection");
      if (!this.socket || this.socket.readyState === WebSocket.CLOSED) this.scheduleReconnect();
    }
  };

  constructor(
    private readonly supabaseUrl: string,
    private readonly publishableKey: string,
    private readonly topic: string,
    private readonly onEvent: (event: RealtimeEvent) => void,
    private readonly onState: (state: ConnectionState) => void,
  ) {
    this.channelTopic = "realtime:mesa:" + topic;
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    this.connect();
  }

  private setState(state: ConnectionState): void {
    if (this.state === state) return;
    this.state = state;
    this.onState(state);
  }

  private nextRef(): string {
    this.ref += 1;
    return String(this.ref);
  }

  private clearSocketTimers(): void {
    if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);
    if (this.heartbeatTimeout !== null) window.clearTimeout(this.heartbeatTimeout);
    if (this.joinTimeout !== null) window.clearTimeout(this.joinTimeout);
    this.heartbeatTimer = null;
    this.heartbeatTimeout = null;
    this.joinTimeout = null;
    this.pendingHeartbeatRef = "";
    this.pendingJoinRef = "";
  }

  private sendFrame(
    socket: WebSocket,
    topic: string,
    event: string,
    payload: Record<string, unknown>,
    joinRef: string | null,
    refValue?: string,
  ): string {
    const ref = refValue ?? this.nextRef();
    socket.send(JSON.stringify({ topic, event, payload, ref, join_ref: joinRef }));
    return ref;
  }

  private connect(): void {
    if (this.stopped) return;
    this.setState(this.reconnectAttempt === 0 ? "connecting" : "reconnecting");

    let base: URL;
    try {
      base = new URL(this.supabaseUrl);
    } catch {
      this.setState("disconnected");
      this.scheduleReconnect();
      return;
    }

    const protocol = base.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = protocol + "//" + base.host + "/realtime/v1/websocket?apikey="
      + encodeURIComponent(this.publishableKey) + "&vsn=1.0.0";
    const socket = new WebSocket(wsUrl);
    this.socket = socket;
    this.joined = false;
    this.lastServerMessageAt = Date.now();

    socket.addEventListener("open", () => {
      if (this.stopped || socket !== this.socket) return;
      this.joinRef = this.nextRef();
      this.pendingJoinRef = this.sendFrame(socket, this.channelTopic, "phx_join", {
        config: {
          broadcast: { ack: false, self: false },
          presence: { enabled: false, key: "" },
          postgres_changes: [],
          private: false,
        },
      }, this.joinRef, this.joinRef);

      this.joinTimeout = window.setTimeout(() => {
        if (socket === this.socket && !this.joined) socket.close(4003, "join timeout");
      }, 10000);
      this.heartbeatTimer = window.setInterval(() => this.sendHeartbeat(socket), 20000);
    });

    socket.addEventListener("message", (message) => {
      if (this.stopped || socket !== this.socket || typeof message.data !== "string") return;
      let packet: PhoenixMessage;
      try {
        const parsed: unknown = JSON.parse(message.data);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
        packet = parsed as PhoenixMessage;
      } catch {
        return;
      }

      this.lastServerMessageAt = Date.now();
      const payload = packet.payload ?? {};

      if (packet.event === "phx_reply" && packet.ref === this.pendingJoinRef) {
        if (this.joinTimeout !== null) window.clearTimeout(this.joinTimeout);
        this.joinTimeout = null;
        this.pendingJoinRef = "";
        if (payload.status === "ok") {
          this.joined = true;
          this.reconnectAttempt = 0;
          this.setState("connected");
        } else {
          this.joined = false;
          socket.close(4004, "channel join rejected");
        }
        return;
      }

      if (packet.event === "phx_reply" && packet.ref === this.pendingHeartbeatRef) {
        this.pendingHeartbeatRef = "";
        if (this.heartbeatTimeout !== null) window.clearTimeout(this.heartbeatTimeout);
        this.heartbeatTimeout = null;
        if (payload.status !== "ok") socket.close(4005, "heartbeat rejected");
        return;
      }

      if (packet.event === "phx_error" || packet.event === "phx_close") {
        this.joined = false;
        socket.close(4006, "realtime channel closed");
        return;
      }

      if (packet.event === "broadcast" && typeof payload.event === "string") {
        // Drag previews are intentionally local-only. Ignore stale clients still
        // publishing them so a remote pointer can never tug a token mid-drag.
        if (payload.event === "token.preview" || payload.event === "token.preview.end") return;
        this.onEvent({
          event: payload.event,
          payload: payload.payload && typeof payload.payload === "object"
            ? payload.payload as Record<string, unknown>
            : {},
          topic: this.topic,
        });
      }
    });

    socket.addEventListener("close", () => {
      if (socket !== this.socket) return;
      this.clearSocketTimers();
      this.joined = false;
      if (this.stopped) return;
      this.setState("disconnected");
      this.scheduleReconnect();
    });

    socket.addEventListener("error", () => {
      if (socket === this.socket && socket.readyState !== WebSocket.CLOSED) socket.close();
    });
  }

  private sendHeartbeat(socket: WebSocket): void {
    if (this.stopped || socket !== this.socket || socket.readyState !== WebSocket.OPEN || !this.joined) return;
    if (this.pendingHeartbeatRef) {
      socket.close(4007, "heartbeat timeout");
      return;
    }
    this.pendingHeartbeatRef = this.sendFrame(socket, "phoenix", "heartbeat", {}, null);
    const expectedRef = this.pendingHeartbeatRef;
    this.heartbeatTimeout = window.setTimeout(() => {
      if (this.pendingHeartbeatRef === expectedRef) socket.close(4007, "heartbeat timeout");
    }, 10000);
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer !== null) return;
    this.reconnectAttempt += 1;
    const exponent = Math.min(this.reconnectAttempt - 1, 5);
    const delay = Math.min(12000, 500 * (2 ** exponent)) + Math.round(Math.random() * 300);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  send(event: string, payload: Record<string, unknown>): boolean {
    // Do not put pointer movement on the network. Only committed map changes
    // are shared; this also keeps the channel quiet while someone is dragging.
    if (event === "token.preview" || event === "token.preview.end") return true;
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN || !this.joined || this.state !== "connected") return false;
    try {
      this.sendFrame(socket, this.channelTopic, "broadcast", { type: "broadcast", event, payload }, this.joinRef);
      return true;
    } catch {
      socket.close(4008, "broadcast send failed");
      return false;
    }
  }

  close(): void {
    this.stopped = true;
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.clearSocketTimers();
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.socket?.close(1000, "closed");
    this.socket = null;
    this.joined = false;
    this.setState("disconnected");
  }
}
