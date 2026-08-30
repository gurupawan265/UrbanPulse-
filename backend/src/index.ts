import express, { Express } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';

dotenv.config();

const app: Express = express();
const httpServer = createServer(app);



import { authRouter } from './modules/auth/router';
import { listingsRouter } from './modules/listings/router';
import { bookingsRouter } from './modules/bookings/router';
import { paymentsRouter, paymentsWebhookRouter } from './modules/payments/router';
import { chatRouter } from './modules/chat/router';
import { notificationsRouter } from './modules/notifications/router';
import { reviewsRouter } from './modules/reviews/router';
import { errorHandler } from './middleware/errorHandler';
import { globalLimiter } from './middleware/rateLimiter';
import helmet from 'helmet';
import { initSocket, AuthenticatedSocket } from './lib/socket';
import { ChatService } from './modules/chat/service';
import { BookingsRepository } from './modules/bookings/repository';

// Initialize Socket.io
const io = initSocket(httpServer);
const chatService = new ChatService();

io.on('connection', (socket) => {
  // We know it's an AuthenticatedSocket because of the middleware in lib/socket.ts
  chatService.handleConnection(socket as AuthenticatedSocket);
});

// Security headers
app.use(helmet());

// Apply global rate limiter
app.use(globalLimiter);

app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
}));

// MUST BE MOUNTED AHEAD OF express.json()
app.use('/payments', paymentsWebhookRouter);

app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/auth', authRouter);
app.use('/listings', listingsRouter);
app.use('/bookings', bookingsRouter);
app.use('/payments', paymentsRouter);
app.use('/chat', chatRouter);
app.use('/notifications', notificationsRouter);
app.use('/reviews', reviewsRouter);

app.use(errorHandler);

const PORT = process.env.PORT || 3000;

httpServer.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  
  // Start background job to clean up stale bookings
  const bookingsRepo = new BookingsRepository();
  setInterval(() => {
    bookingsRepo.cancelStaleBookings(15)
      .then(res => {
        if (res.count > 0) {
          console.log(`[Background Job] Cancelled ${res.count} stale PENDING_PAYMENT bookings.`);
        }
      })
      .catch(err => console.error('[Background Job] Error cancelling stale bookings:', err));
  }, 60 * 1000); // Check every minute
});
