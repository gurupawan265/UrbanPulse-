import { prisma } from '../../lib/db';

export class ChatRepository {
  async saveMessage(senderId: string, bookingId: string, content: string) {
    return prisma.message.create({
      data: {
        senderId,
        bookingId,
        content,
      },
      include: {
        sender: {
          select: { id: true, name: true }
        }
      }
    });
  }

  async getMessages(bookingId: string, limit: number, offset: number) {
    return prisma.message.findMany({
      where: { bookingId },
      orderBy: { createdAt: 'asc' },
      take: limit,
      skip: offset,
      include: {
        sender: {
          select: { id: true, name: true }
        }
      }
    });
  }

  async getConversations(userId: string) {
    // Find all bookings where the user is either the renter or the listing owner
    // and that have at least one message
    const bookings = await prisma.booking.findMany({
      where: {
        OR: [
          { renterId: userId },
          { listing: { ownerId: userId } },
        ],
        messages: {
          some: {},
        },
      },
      include: {
        renter: {
          select: { id: true, name: true }
        },
        listing: {
          select: {
            id: true,
            title: true,
            thumbnailUrl: true,
            owner: {
              select: { id: true, name: true }
            }
          }
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            sender: {
              select: { id: true, name: true }
            }
          }
        }
      }
    });

    const conversations = await Promise.all(
      bookings.map(async (booking) => {
        const isRenter = booking.renterId === userId;
        const participant = isRenter ? booking.listing.owner : booking.renter;
        const lastMessage = booking.messages[0] || null;

        const unreadCount = await prisma.message.count({
          where: {
            bookingId: booking.id,
            senderId: { not: userId },
            readAt: null,
          }
        });

        return {
          bookingId: booking.id,
          participant,
          listing: {
            id: booking.listing.id,
            title: booking.listing.title,
            thumbnailUrl: booking.listing.thumbnailUrl,
          },
          lastMessage,
          unreadCount,
        };
      })
    );

    // Sort by last message date descending
    conversations.sort((a, b) => {
      const timeA = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
      const timeB = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
      return timeB - timeA;
    });

    return conversations;
  }

  async markMessagesAsRead(bookingId: string, userId: string) {
    return prisma.message.updateMany({
      where: {
        bookingId,
        senderId: { not: userId },
        readAt: null,
      },
      data: {
        readAt: new Date(),
      }
    });
  }
}
