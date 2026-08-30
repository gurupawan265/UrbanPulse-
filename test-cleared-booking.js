const API = 'http://localhost:3005';

const RENTER = { email: 'neha.renter@example.com', password: 'password123' };
const LISTING_ID = 'f100155c-69a6-4d8a-9763-b259493eacd2';

async function login(email, password) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  return data.token;
}

async function testBooking() {
  const token = await login(RENTER.email, RENTER.password);
  
  const res = await fetch(`${API}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({
      listingId: LISTING_ID,
      startDate: '2026-08-14T00:00:00.000Z',
      endDate: '2026-08-15T00:00:00.000Z',
    }),
  });
  
  console.log('Status:', res.status);
  const data = await res.json();
  console.log('Response:', data);
}

testBooking();
