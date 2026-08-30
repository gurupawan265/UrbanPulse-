import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthRepository } from './repository';
import { RegisterDto, LoginDto } from './schema';

export class AuthService {
  private repository = new AuthRepository();
  private jwtSecret = process.env.JWT_SECRET || 'supersecretkey';

  async register(data: RegisterDto) {
    // Check if user exists
    const existingUser = await this.repository.findUserByEmail(data.email);
    if (existingUser) {
      throw { status: 400, message: 'User already exists' };
    }

    // Hash password before storing for security
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(data.password, salt);

    const user = await this.repository.createUser({ ...data, passwordHash });

    const token = jwt.sign({ userId: user.id }, this.jwtSecret, { expiresIn: '7d' });

    return {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      token,
    };
  }

  async login(data: LoginDto) {
    const user = await this.repository.findUserByEmail(data.email);
    if (!user) {
      throw { status: 401, message: 'Invalid credentials' };
    }

    // Protect against timing attacks by using bcrypt.compare
    const isMatch = await bcrypt.compare(data.password, user.passwordHash);
    if (!isMatch) {
      throw { status: 401, message: 'Invalid credentials' };
    }

    const token = jwt.sign({ userId: user.id }, this.jwtSecret, { expiresIn: '7d' });

    return {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      token,
    };
  }
}
