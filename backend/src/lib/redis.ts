import Redis from 'ioredis';

// Ensure REDIS_URL is provided in environment variables (Upstash)
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

export const redis = process.env.NODE_ENV === 'test' 
  ? new (require('ioredis-mock'))() 
  : new Redis(redisUrl);

redis.on('error', (err: Error) => {
  console.error('Redis connection error:', err);
});
