import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Server as HttpServer } from 'http';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('JWT_SECRET env var is required');

export interface ClientToServerEvents {
  get_presence: (data: { userIds: string[] }, callback?: (response: { presence: Record<string, boolean> }) => void) => void;
  join_booking: (data: { bookingId: string }, callback?: (response: { success?: boolean; error?: string }) => void) => void;
  send_message: (data: { bookingId: string; content: string }, callback?: (response: { success?: boolean; error?: string; message?: any }) => void) => void;
  mark_read: (data: { bookingId: string }, callback?: (response: { success?: boolean; error?: string }) => void) => void;
  typing: (data: { bookingId: string }) => void;
}

export interface ServerToClientEvents {
  'presence:update': (payload: { userId: string; isOnline: boolean }) => void;
  new_message: (payload: any) => void;
  conversation_updated: (payload: { bookingId: string; message: any }) => void;
  messages_read: (payload: { bookingId: string; readByUserId: string; readAt: string }) => void;
  unread_count_updated: (payload: { bookingId: string }) => void;
  typing: (payload: { userId: string; bookingId: string }) => void;
}

export type AuthenticatedSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, { userId: string }>;

let io: Server<ClientToServerEvents, ServerToClientEvents, {}, { userId: string }>;

export const initSocket = (httpServer: HttpServer) => {
  if (io) {
    console.warn('initSocket called multiple times, returning existing instance to prevent orphaning listeners.');
    return io;
  }

  io = new Server<ClientToServerEvents, ServerToClientEvents, {}, { userId: string }>(httpServer, {
    cors: {
      origin: '*', // TODO: Restrict to your known frontend origin(s) in production
      methods: ['GET', 'POST'],
    },
    // INTERVIEW TALKING POINT:
    // If we scale this application horizontally across multiple Node.js instances (e.g. Kubernetes),
    // we would need to install the `@socket.io/redis-adapter`. The Redis adapter uses Redis Pub/Sub 
    // to route messages between nodes, ensuring that a user connected to Instance A can receive 
    // a message emitted by a user connected to Instance B. 
  });

  // Socket.io Middleware for Authentication
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('Authentication error: No token provided'));
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (typeof decoded === 'string' || typeof decoded.userId !== 'string') {
        return next(new Error('Authentication error: Invalid token payload'));
      }
      socket.data.userId = decoded.userId;
      next();
    } catch (err) {
      return next(new Error('Authentication error: Invalid token'));
    }
  });

  return io;
};

export const getIO = () => {
  if (!io) {
    throw new Error('Socket.io not initialized!');
  }
  return io;
};
