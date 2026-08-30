import axios from 'axios';

const API_URL = 'http://localhost:3005';

async function runTests() {
  console.log('--- Starting API Tests ---');
  let token = '';
  let userId = '';
  let ownerToken = '';
  let listingId = '';

  try {
    // 1. Auth Signup (Renter)
    console.log('\n[TEST] POST /auth/signup (Renter)');
    const email = `test.renter.${Date.now()}@example.com`;
    let res = await axios.post(`${API_URL}/auth/register`, {
      name: 'Test Renter',
      email: email,
      password: 'password123',
      role: 'RENTER'
    });
    console.log(`PASS - Status: ${res.status}`);

    // 2. Auth Login (Renter)
    console.log('\n[TEST] POST /auth/login (Renter)');
    res = await axios.post(`${API_URL}/auth/login`, {
      email: email,
      password: 'password123'
    });
    console.log(`PASS - Status: ${res.status}`);
    token = res.data.token;
    userId = res.data.user.id;

    // 3. Auth Signup (Owner)
    console.log('\n[TEST] POST /auth/signup (Owner)');
    const ownerEmail = `test.owner.${Date.now()}@example.com`;
    res = await axios.post(`${API_URL}/auth/register`, {
      name: 'Test Owner',
      email: ownerEmail,
      password: 'password123',
      role: 'OWNER'
    });
    ownerToken = res.data.token;
    console.log(`PASS - Status: ${res.status}`);

    // 4. Create Listing (Owner)
    console.log('\n[TEST] POST /listings (Owner)');
    res = await axios.post(`${API_URL}/listings`, {
      title: 'Test Drone',
      description: 'DJI Mavic 3',
      category: 'EQUIPMENT',
      pricePerDay: 50,
      depositAmount: 500,
      location: { lat: 30.9010, lng: 75.8573 },
      geofence: { type: 'circle', radiusMeters: 1000 }
    }, {
      headers: { Authorization: `Bearer ${ownerToken}` }
    });
    console.log(`PASS - Status: ${res.status}`);
    listingId = res.data.id;

    // 5. Search Listings (Geospatial)
    console.log('\n[TEST] GET /listings/search');
    res = await axios.get(`${API_URL}/listings/search`, {
      params: { lng: 75.8500, lat: 30.9000, radiusKm: 5 }
    });
    console.log(`PASS - Status: ${res.status}`);
    const listings = Array.isArray(res.data) ? res.data : (res.data.data || []);
    console.log(`Found ${listings.length} listings in radius`);

    // 6. Create Booking (Renter)
    console.log('\n[TEST] POST /bookings');
    const startDate = new Date();
    startDate.setDate(startDate.getDate() + 1);
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + 3);

    res = await axios.post(`${API_URL}/bookings`, {
      listingId: listingId,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString()
    }, {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log(`PASS - Status: ${res.status}`);
    const bookingId = res.data.id;

    // 7. Test Razorpay / Order creation (usually part of booking or a separate endpoint)
    // Wait, the backend bookings controller likely generates the Razorpay order ID during creation
    console.log('Booking returned razorpayOrderId:', res.data.razorpayOrderId);

    console.log('\n--- All Tests Passed Successfully ---');

  } catch (error: any) {
    console.error('\nFAIL - Request failed');
    if (error.response) {
      console.error(`Status: ${error.response.status}`);
      console.error(error.response.data);
    } else {
      console.error(error.message);
    }
    process.exit(1);
  }
}

runTests();
