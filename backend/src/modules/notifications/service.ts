import { NotificationsRepository } from './repository';
import { getIO } from '../../lib/socket';
import nodemailer from 'nodemailer';

export class NotificationsService {
  private repository = new NotificationsRepository();

  /**
   * Shared internal function used by other modules to create and emit a notification.
   */
  async createNotification(params: { userId: string; type: string; payload: any }) {
    const { userId, type, payload } = params;
    
    // 1. Persist to DB
    const notification = await this.repository.createNotification(userId, type, payload);

    // 2. Emit via Socket.io to the user's personal room
    try {
      const io = getIO();
      io.to(`user:${userId}`).emit('notification:new', notification);
    } catch (error) {
      console.warn('Socket.io not initialized or error emitting notification:', error);
    }

    return notification;
  }

  async getUserNotifications(userId: string, isRead?: boolean, limit = 20, offset = 0) {
    return this.repository.getUserNotifications(userId, isRead, limit, offset);
  }

  async markAsRead(id: string, userId: string) {
    await this.repository.markAsRead(id, userId);
    return { success: true };
  }

  async markAllAsRead(userId: string) {
    await this.repository.markAllAsRead(userId);
    return { success: true };
  }

  /**
   * Send a real email if ENABLE_EMAIL is true.
   */
  async sendEmail(to: string, subject: string, html: string) {
    if (process.env.ENABLE_EMAIL !== 'true') {
      console.log(`[Email Stub] To: ${to} | Subject: ${subject}`);
      return;
    }

    try {
      // Using a test Ethereal account or Gmail SMTP if configured
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.ethereal.email',
        port: Number(process.env.SMTP_PORT) || 587,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      await transporter.sendMail({
        from: '"UrbanPulse" <no-reply@urbanpulse.com>',
        to,
        subject,
        html,
      });
      console.log(`Email sent successfully to ${to}`);
    } catch (error) {
      console.error('Failed to send email:', error);
    }
  }
}

// Export a singleton instance for shared usage across modules
export const notificationService = new NotificationsService();
