import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import { prisma } from '../src/lib/db';
import { authRouter } from '../src/modules/auth/router';
import { bookingsRouter } from '../src/modules/bookings/router';

describe('Auth Test', () => {
  const email = `testuser_static_${Date.now()}@example.com`;
  const password = `password123`;
  let server: any;
  let port: number;

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email } });

    const app = express();
    app.use(express.json());
    app.use('/auth', authRouter);
    app.use('/bookings', bookingsRouter);
    
    server = app.listen(0);
    port = (server.address() as any).port;
  });

  afterAll(async () => {
    server.close();
    await prisma.$disconnect();
  });

  it('should register a new user, login, and access a protected route', async () => {
    // 1. Testing Signup
    let res = await fetch(`http://localhost:${port}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test User', email, password, role: 'RENTER' })
    });
    
    expect(res.status).toBe(201);
    let data = await res.json();
    const token = data.token;
    expect(token).toBeDefined();

    // 2. Testing Login
    res = await fetch(`http://localhost:${port}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    
    expect(res.status).toBe(200);
    data = await res.json();
    const loginToken = data.token;
    expect(loginToken).toBeDefined();

    // 3. Testing Protected Route
    res = await fetch(`http://localhost:${port}/bookings`, {
      method: 'GET',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${loginToken}` 
      }
    });
    
    expect(res.status).toBe(200);
    data = await res.json();
    expect(Array.isArray(data)).toBe(true);
  });
});
