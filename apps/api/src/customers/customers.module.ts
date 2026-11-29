import { Module } from '@nestjs/common';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';
import { LinkRequestsController } from './link-requests.controller';

@Module({
  controllers: [CustomersController, LinkRequestsController],
  providers: [CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}
