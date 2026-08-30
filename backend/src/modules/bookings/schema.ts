import { z } from 'zod';
import { BookingStatus } from '@prisma/client';

export const CreateBookingSchema = z.object({
  body: z.object({
    listingId: z.string().uuid(),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
  }).refine(data => new Date(data.startDate) < new Date(data.endDate), {
    message: "startDate must be strictly before endDate",
    path: ["endDate"],
  }),
});

export const UpdateBookingStatusSchema = z.object({
  body: z.object({
    status: z.nativeEnum(BookingStatus),
    meta: z.record(z.string(), z.any()).optional(),
  }),
});

export type CreateBookingDto = z.infer<typeof CreateBookingSchema>['body'];
export type UpdateBookingStatusDto = z.infer<typeof UpdateBookingStatusSchema>['body'];
