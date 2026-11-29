import { Global, Module } from '@nestjs/common';
import { EmailsController } from './emails.controller';
import { MailService } from './mail.service';

@Global()
@Module({
  controllers: [EmailsController],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
