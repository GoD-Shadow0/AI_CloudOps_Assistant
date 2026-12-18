import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
  Request,
  ForbiddenException,
} from '@nestjs/common';

import type { Identity } from '../auth/identity';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // 🔐 Protected
  @UseGuards(JwtAuthGuard)
  @Get()
  async getAllUsers(@Request() req: Identity) {
    const user = await this.usersService.findOne(req.user.userId);
    return user ? [user] : [];
  }

  // 🔐 Protected
  @UseGuards(JwtAuthGuard)
  @Get(':id')
  getUser(@Param('id') id: string, @Request() req: Identity) {
    if (req.user.userId !== id)
      throw new ForbiddenException('You can only access your own profile');
    return this.usersService.findOne(id);
  }

  // 🌐 Public - registration
  @Post()
  createUser(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  // 🔐 Protected
  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  updateUser(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Request() req: Identity,
  ) {
    if (req.user.userId !== id) {
      throw new ForbiddenException('You can only update your own profile');
    }
    return this.usersService.update(id, updateUserDto);
  }

  // 🔐 Protected
  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  deleteUser(@Param('id') id: string, @Request() req: Identity) {
    if (req.user.userId !== id) {
      throw new ForbiddenException('You can only delete your own profile');
    }
    return this.usersService.remove(id);
  }
}
