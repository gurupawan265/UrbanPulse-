import Razorpay from 'razorpay';
import dotenv from 'dotenv';

dotenv.config();

// Ensure Razorpay keys are available in environment variables
export const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || 'dummy_key_id',
  key_secret: process.env.RAZORPAY_KEY_SECRET || 'dummy_key_secret',
});
