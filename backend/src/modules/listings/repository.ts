import { prisma } from '../../lib/db';
import { CreateListingDto, SearchListingsDto } from './schema';
import { Prisma } from '@prisma/client';

export class ListingsRepository {
  async createListing(ownerId: string, data: CreateListingDto) {
    try {
      const listing = await prisma.listing.create({
        data: {
          ownerId,
          title: data.title,
          description: data.description,
          category: data.category,
          pricePerDay: data.pricePerDay,
          depositAmount: data.depositAmount,
          thumbnailUrl: data.images?.[0] || null,
          status: 'PUBLISHED',
        },
      });

      const lat = parseFloat((data.location?.lat || 30.901) as any);
      const lng = parseFloat((data.location?.lng || 75.857) as any);
      
      let geofenceQuery;

      if (data.geofence.type === 'circle') {
        const radius = parseFloat(data.geofence.radiusMeters as any);
        geofenceQuery = Prisma.sql`ST_Buffer(ST_SetSRID(ST_MakePoint(${lng}::float, ${lat}::float), 4326)::geography, ${radius}::float)::geometry`;
      } else {
        const firstPt = data.geofence.points[0];
        if (!firstPt) throw new Error('Geofence points cannot be empty');
        const points = [...data.geofence.points, firstPt];
        const wkt = `POLYGON((${points.map(p => `${parseFloat(p?.lng as any)} ${parseFloat(p?.lat as any)}`).join(', ')}))`;
        geofenceQuery = Prisma.sql`ST_GeomFromText(${wkt}, 4326)`;
      }

      const locationGeom = Prisma.sql`ST_GeomFromText(${`POINT(${lng} ${lat})`}, 4326)`;

      await prisma.$executeRaw`
        UPDATE "Listing"
        SET 
          location = ${locationGeom},
          geofence = ${geofenceQuery}
        WHERE id = ${listing.id};
      `;

      return listing;
    } catch (dbError: any) {
      console.error('DETAILED_DB_CREATE_LISTING_ERROR:', JSON.stringify(dbError, Object.getOwnPropertyNames(dbError), 2));
      throw dbError;
    }
  }

  async searchListings(query: SearchListingsDto) {
    const { q, lat, lng, radiusKm, category, startDate, endDate, minPrice, maxPrice, sortBy, limit, offset } = query;
    const radiusMeters = radiusKm * 1000;

    // We use parameterized queries exclusively. 
    // We cast to ::geography for ST_DWithin and ST_Distance to calculate distance accurately in meters
    // instead of planar degrees which is inaccurate over large distances.
    
    // We build the WHERE clause dynamically but safely using Prisma.sql and Prisma.empty
    const textQueryFilter = q ? Prisma.sql`AND (l.title ILIKE ${'%' + q + '%'} OR l.description ILIKE ${'%' + q + '%'})` : Prisma.empty;
    const categoryFilter = category ? Prisma.sql`AND l.category = ${category}::"ListingCategory"` : Prisma.empty;
    const minPriceFilter = minPrice ? Prisma.sql`AND l."pricePerDay" >= ${minPrice}` : Prisma.empty;
    const maxPriceFilter = maxPrice ? Prisma.sql`AND l."pricePerDay" <= ${maxPrice}` : Prisma.empty;

    let orderByClause = Prisma.sql`ORDER BY "distanceKm" ASC`;
    if (sortBy === 'price_asc') orderByClause = Prisma.sql`ORDER BY l."pricePerDay" ASC`;
    if (sortBy === 'price_desc') orderByClause = Prisma.sql`ORDER BY l."pricePerDay" DESC`;

    // Handle Availability Filter via LEFT JOIN
    // If startDate/endDate is provided, we exclude listings that have overlapping bookings.
    let availabilityFilter = Prisma.empty;
    if (startDate && endDate) {
      availabilityFilter = Prisma.sql`
        AND NOT EXISTS (
          SELECT 1 FROM "Booking" b
          WHERE b."listingId" = l.id
            AND b.status IN ('PENDING_PAYMENT', 'PAID', 'ACTIVE')
            AND b."startDate" <= ${new Date(endDate)}
            AND b."endDate" >= ${new Date(startDate)}
        )
      `;
    }

    const results = await prisma.$queryRaw`
      SELECT 
        l.id, l.title, l.description, l.category, l."pricePerDay", l."depositAmount", l.status, l."thumbnailUrl",
        ST_X(l.location::geometry) as lng, 
        ST_Y(l.location::geometry) as lat,
        (ST_Distance(l.location::geography, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography) / 1000.0) AS "distanceKm"
      FROM "Listing" l
      WHERE l.status = 'PUBLISHED'
        AND ST_DWithin(l.location::geography, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography, ${radiusMeters})
        ${textQueryFilter}
        ${categoryFilter}
        ${minPriceFilter}
        ${maxPriceFilter}
        ${availabilityFilter}
      ${orderByClause}
      LIMIT ${limit}
      OFFSET ${offset};
    `;

    return results;
  }

  async checkInGeofence(listingId: string, lat: number, lng: number): Promise<boolean> {
    const result: any[] = await prisma.$queryRaw`
      SELECT ST_Contains(
        geofence, 
        ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)
      ) as "isInside"
      FROM "Listing"
      WHERE id = ${listingId};
    `;
    
    if (!result || result.length === 0) return false;
    return Boolean(result[0].isInside);
  }

  async getListingById(id: string) {
    return prisma.listing.findUnique({
      where: { id },
      include: { owner: { select: { id: true, name: true, ratingAvg: true } } }
    });
  }
}
