import { z } from 'zod';

export const GetNotificationsSchema = z.object({
  query: z.object({
    isRead: z.enum(['true', 'false']).optional(),
    limit: z.string().transform(Number).optional().default(20),
    offset: z.string().transform(Number).optional().default(0),
  }),
});

export const ReadNotificationSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});

export type GetNotificationsDto = z.infer<typeof GetNotificationsSchema>['query'];
