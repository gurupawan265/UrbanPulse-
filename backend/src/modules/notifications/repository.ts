import { prisma } from '../../lib/db';

export class NotificationsRepository {
  async createNotification(userId: string, type: string, payload: any) {
    return prisma.notification.create({
      data: {
        userId,
        type,
        payload,
      }
    });
  }

  async getUserNotifications(userId: string, isRead?: boolean, limit = 20, offset = 0) {
    const filter = isRead !== undefined ? { readAt: isRead ? { not: null } : null } : {};

    return prisma.notification.findMany({
      where: {
        userId,
        ...filter,
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    });
  }

  async markAsRead(id: string, userId: string) {
    return prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() }
    });
  }

  async markAllAsRead(userId: string) {
    return prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() }
    });
  }
}
