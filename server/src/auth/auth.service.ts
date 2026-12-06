import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto } from './login.dto';

const USER_SELECT = { id: true, username: true } as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    if (Buffer.byteLength(dto.password, 'utf8') > 72) {
      throw new BadRequestException(
        'Пароль слишком длинный для безопасного хеширования.',
      );
    }

    const username = dto.username.toLowerCase();
    const passwordHash = await hash(dto.password, 12);

    try {
      const user = await this.prisma.user.create({
        data: { username, passwordHash },
        select: USER_SELECT,
      });
      return this.createSession(user);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Пользователь с таким именем уже зарегистрирован.',
        );
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { username: dto.username.toLowerCase() },
    });
    if (!user || !(await compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Неверное имя пользователя или пароль.');
    }
    return this.createSession({ id: user.id, username: user.username });
  }

  async getCurrentUser(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_SELECT,
    });
    if (!user) throw new UnauthorizedException('Аккаунт не найден.');
    return user;
  }

  private async createSession(user: { id: number; username: string }) {
    const accessToken = await this.jwt.signAsync({ sub: user.id });
    return { accessToken, user };
  }
}
