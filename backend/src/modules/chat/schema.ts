import { z } from 'zod';

export const GetMessagesSchema = z.object({
  params: z.object({
    bookingId: z.string().uuid(),
  }),
  query: z.object({
    limit: z.string().transform(Number).optional().default(50),
    offset: z.string().transform(Number).optional().default(0),
  }),
});

export type GetMessagesDto = z.infer<typeof GetMessagesSchema>;
