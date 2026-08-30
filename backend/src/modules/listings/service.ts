import { ListingsRepository } from './repository';
import { CreateListingDto, SearchListingsDto } from './schema';

export class ListingsService {
  private repository = new ListingsRepository();

  async createListing(ownerId: string, data: CreateListingDto) {
    return this.repository.createListing(ownerId, data);
  }

  async searchListings(query: SearchListingsDto) {
    return this.repository.searchListings(query);
  }

  async checkInGeofence(listingId: string, lat: number, lng: number) {
    const listing = await this.repository.getListingById(listingId);
    if (!listing) {
      throw { status: 404, message: 'Listing not found' };
    }
    const isInside = await this.repository.checkInGeofence(listingId, lat, lng);
    return { listingId, isInside };
  }

  async getListingById(id: string) {
    const listing = await this.repository.getListingById(id);
    if (!listing) {
      throw { status: 404, message: 'Listing not found' };
    }
    return listing;
  }
}
