import { AuthenticatedSocket, getIO } from '../../lib/socket';
import { ChatRepository } from './repository';
import { BookingsRepository } from '../bookings/repository';
import { notificationService } from '../notifications/service';

// In-memory presence tracking: map userId to Set of socket IDs
const onlineUserSockets = new Map<string, Set<string>>();
const disconnectTimers = new Map<string, NodeJS.Timeout>();

export class ChatService {
  private chatRepo = new ChatRepository();
  private bookingRepo = new BookingsRepository();

  /**
   * Returns whether a user is currently online.
   */
  isUserOnline(userId: string): boolean {
    const sockets = onlineUserSockets.get(userId);
    return Boolean(sockets && sockets.size > 0);
  }

  /**
   * Initializes event listeners for a newly connected, authenticated socket.
   */
  handleConnection(socket: AuthenticatedSocket) {
    const userId = socket.data.userId;

    // Cancel pending disconnect timer if user reconnected within grace period
    if (disconnectTimers.has(userId)) {
      clearTimeout(disconnectTimers.get(userId));
      disconnectTimers.delete(userId);
    }

    if (!onlineUserSockets.has(userId)) {
      onlineUserSockets.set(userId, new Set());
    }
    const userSockets = onlineUserSockets.get(userId)!;
    const wasOffline = userSockets.size === 0;
    userSockets.add(socket.id);

    console.log(`User ${userId} connected (socket ${socket.id}). Total sockets: ${userSockets.size}`);

    // Broadcast presence online if user was offline
    if (wasOffline) {
      getIO().emit('presence:update', { userId, isOnline: true });
    }

    // Join personal notification & update room
    socket.join(`user:${userId}`);

    socket.on('disconnect', () => {
      const sockets = onlineUserSockets.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        console.log(`User ${userId} disconnected socket ${socket.id}. Remaining: ${sockets.size}`);

        if (sockets.size === 0) {
          onlineUserSockets.delete(userId);

          // Grace period (3 seconds) to prevent flickering during quick page reloads / reconnects
          const timer = setTimeout(() => {
            if (!onlineUserSockets.has(userId) || onlineUserSockets.get(userId)!.size === 0) {
              getIO().emit('presence:update', { userId, isOnline: false });
            }
            disconnectTimers.delete(userId);
          }, 3000);

          disconnectTimers.set(userId, timer);
        }
      }
    });

    socket.on('get_presence', (data: { userIds: string[] }, callback) => {
      const presence: Record<string, boolean> = {};
      const requestedIds = data?.userIds || [];
      requestedIds.forEach((id: string) => {
        presence[id] = this.isUserOnline(id);
      });
      callback?.({ presence });
    });

    socket.on('join_booking', async (data: { bookingId: string }, callback) => {
      try {
        const { bookingId } = data;
        const booking = await this.bookingRepo.getBookingById(bookingId);

        if (!booking) {
          return callback?.({ error: 'Booking not found' });
        }

        // Verify membership (only renter or owner can join)
        if (booking.renterId !== userId && booking.listing.ownerId !== userId) {
          return callback?.({ error: 'Unauthorized to join this booking room' });
        }

        const roomName = `booking:${bookingId}`;
        socket.join(roomName);
        console.log(`User ${userId} joined room ${roomName}`);
        
        callback?.({ success: true });
      } catch (error) {
        console.error('Error joining booking room:', error);
        callback?.({ error: 'Internal server error' });
      }
    });

    socket.on('send_message', async (data: { bookingId: string; content: string }, callback) => {
      try {
        const { bookingId, content } = data;
        
        const roomName = `booking:${bookingId}`;
        if (!socket.rooms.has(roomName)) {
           return callback?.({ error: 'You must join the room first' });
        }

        const booking = await this.bookingRepo.getBookingById(bookingId);
        if (!booking) return callback?.({ error: 'Booking not found' });

        // Persist message
        const message = await this.chatRepo.saveMessage(userId, bookingId, content);

        // Broadcast to everyone else in the booking room
        socket.to(roomName).emit('new_message', message);

        // Notify user personal rooms so conversation lists refresh immediately
        const recipientId = booking.renterId === userId ? booking.listing.ownerId : booking.renterId;
        getIO().to(`user:${recipientId}`).emit('conversation_updated', { bookingId, message });
        getIO().to(`user:${userId}`).emit('conversation_updated', { bookingId, message });

        callback?.({ success: true, message });

        // Trigger Notification for the recipient if they are offline
        if (!this.isUserOnline(recipientId)) {
           await notificationService.createNotification({
             userId: recipientId,
             type: 'NEW_MESSAGE',
             payload: {
               bookingId,
               senderName: message.sender.name,
               contentPreview: content.substring(0, 50),
             }
           });
        }

      } catch (error) {
        console.error('Error sending message:', error);
        callback?.({ error: 'Internal server error' });
      }
    });

    socket.on('mark_read', async (data: { bookingId: string }, callback) => {
      try {
        const { bookingId } = data;
        await this.chatRepo.markMessagesAsRead(bookingId, userId);

        const roomName = `booking:${bookingId}`;
        const readAt = new Date().toISOString();

        // Broadcast messages_read to booking room so sender sees double checks
        getIO().to(roomName).emit('messages_read', {
          bookingId,
          readByUserId: userId,
          readAt,
        });

        // Notify user's other tabs that unread count updated
        getIO().to(`user:${userId}`).emit('unread_count_updated', { bookingId });

        callback?.({ success: true });
      } catch (error) {
        console.error('Error marking messages as read:', error);
        callback?.({ error: 'Internal server error' });
      }
    });

    socket.on('typing', (data: { bookingId: string }) => {
      const roomName = `booking:${data.bookingId}`;
      if (socket.rooms.has(roomName)) {
        socket.to(roomName).emit('typing', { userId, bookingId: data.bookingId });
      }
    });
  }

  async getConversations(userId: string) {
    const conversations = await this.chatRepo.getConversations(userId);
    return conversations.map(c => ({
      ...c,
      participant: {
        ...c.participant,
        isOnline: this.isUserOnline(c.participant.id),
      }
    }));
  }

  async markAsRead(userId: string, bookingId: string) {
    await this.chatRepo.markMessagesAsRead(bookingId, userId);
    return { success: true };
  }

  /**
   * REST Fallback for initial load
   */
  async getMessages(userId: string, bookingId: string, limit: number, offset: number) {
    const booking = await this.bookingRepo.getBookingById(bookingId);
    if (!booking) {
      throw { status: 404, message: 'Booking not found' };
    }
    if (booking.renterId !== userId && booking.listing.ownerId !== userId) {
      throw { status: 403, message: 'Forbidden' };
    }

    return this.chatRepo.getMessages(bookingId, limit, offset);
  }
}
