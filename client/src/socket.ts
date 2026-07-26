import { io, type Socket } from 'socket.io-client';
import type { ServerToClientEvents, ClientToServerEvents } from '@/events';

// Connects to the same origin — Vite proxies /socket.io to the backend
const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io();

export default socket;
