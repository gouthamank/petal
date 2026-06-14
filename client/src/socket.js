import { io } from 'socket.io-client';

// Connects to the same origin — Vite proxies /socket.io to the backend
const socket = io();

export default socket;
