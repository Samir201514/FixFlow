import { Controller, Get, Param, ParseIntPipe, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { NotificationQueryDto } from './dto/notification-query.dto.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  findMine(
    @CurrentUser() user: IAuthUser,
    @Query() query: NotificationQueryDto,
  ) {
    return this.notificationsService.findMine(user.userId, query);
  }

  @Patch('read-all')
  markAllRead(@CurrentUser() user: IAuthUser) {
    return this.notificationsService.markAllRead(user.userId);
  }

  @Patch(':id/read')
  markRead(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: IAuthUser,
  ) {
    return this.notificationsService.markRead(id, user.userId);
  }
}
