import { z } from 'zod';

export const CreateReviewSchema = z.object({
  body: z.object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().optional(),
  }),
});

export const GetReviewsSchema = z.object({
  query: z.object({
    limit: z.string().transform(Number).optional().default(20),
    offset: z.string().transform(Number).optional().default(0),
  }),
});

export type CreateReviewDto = z.infer<typeof CreateReviewSchema>['body'];
