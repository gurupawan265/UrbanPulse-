import { z } from 'zod';

export const LocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const CircleGeofenceSchema = z.object({
  type: z.literal('circle'),
  radiusMeters: z.number().positive(),
});

const PolygonGeofenceSchema = z.object({
  type: z.literal('polygon'),
  points: z.array(LocationSchema).min(3, 'Polygon must have at least 3 points'),
});

export const GeofenceSchema = z.discriminatedUnion('type', [
  CircleGeofenceSchema,
  PolygonGeofenceSchema,
]);

export const CreateListingSchema = z.object({
  body: z.preprocess((val: any) => {
    const data = { ...val };
    
    // Flexible Location Parsing
    if (!data.location) {
      if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        data.location = { lat: data.latitude, lng: data.longitude };
      }
    } else if (data.location && typeof data.location.latitude === 'number') {
      data.location = { lat: data.location.latitude, lng: data.location.longitude };
    }

    if (typeof data.geofenceRadius === 'number') {
      data.geofence = { type: 'circle', radiusMeters: data.geofenceRadius };
    }

    // Category Enum Mapping
    if (typeof data.category === 'string') {
      const cat = data.category.toLowerCase();
      if (cat.includes('equipment') || cat.includes('gear')) {
        data.category = 'EQUIPMENT';
      } else if (cat.includes('vehicle') || cat.includes('car')) {
        data.category = 'VEHICLE';
      }
    }

    return data;
  }, z.object({
    title: z.string().min(3),
    description: z.string().min(10),
    category: z.enum(['EQUIPMENT', 'VEHICLE']).default('EQUIPMENT'),
    pricePerDay: z.coerce.number().positive(),
    depositAmount: z.coerce.number().nonnegative(),
    location: LocationSchema.optional().default({ lat: 30.901, lng: 75.857 }),
    geofence: GeofenceSchema.optional().default({ type: 'circle', radiusMeters: 5000 }),
    images: z.array(z.string()).optional(),
  })),
});

export const SearchListingsSchema = z.object({
  query: z.object({
    q: z.string().optional(),
    lat: z.string().transform(Number).refine(n => !isNaN(n) && n >= -90 && n <= 90, 'Invalid latitude'),
    lng: z.string().transform(Number).refine(n => !isNaN(n) && n >= -180 && n <= 180, 'Invalid longitude'),
    radiusKm: z.string().transform(Number).optional().default(10),
    category: z.enum(['EQUIPMENT', 'VEHICLE']).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    minPrice: z.string().transform(Number).optional(),
    maxPrice: z.string().transform(Number).optional(),
    sortBy: z.enum(['distance', 'price_asc', 'price_desc']).optional().default('distance'),
    limit: z.string().transform(Number).optional().default(20),
    offset: z.string().transform(Number).optional().default(0),
  }).refine(data => {
    if (data.startDate && data.endDate) {
      return new Date(data.startDate) <= new Date(data.endDate);
    }
    return true;
  }, { message: "startDate must be before endDate", path: ["endDate"] }),
});

export const CheckGeofenceSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  query: z.object({
    lat: z.string().transform(Number).refine(n => !isNaN(n), 'Invalid lat'),
    lng: z.string().transform(Number).refine(n => !isNaN(n), 'Invalid lng'),
  }),
});

export type CreateListingDto = z.infer<typeof CreateListingSchema>['body'];
export type SearchListingsDto = z.infer<typeof SearchListingsSchema>['query'];
