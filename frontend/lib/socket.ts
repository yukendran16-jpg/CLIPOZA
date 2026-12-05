import { io, Socket } from "socket.io-client";

const SOCKET_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/api\/?$/, "");

let activeSocket: Socket | null = null;
let activeToken: string | null = null;

export function getSocket(token: string): Socket {
  if (activeSocket && activeToken === token) {
    return activeSocket;
  }

  if (activeSocket) {
    activeSocket.disconnect();
    activeSocket = null;
  }

  activeToken = token;
  activeSocket = io(SOCKET_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  return activeSocket;
}

export function disconnectSocket(): void {
  if (activeSocket) {
    activeSocket.disconnect();
    activeSocket = null;
  }
  activeToken = null;
}

