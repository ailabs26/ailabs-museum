import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { ExhibitsModule } from '../exhibits/exhibits.module';
import { NewsletterController } from './controllers/newsletter.controller';
import { PublicNewsletterController } from './controllers/public-newsletter.controller';
import { NewsletterAnnouncedExhibit } from './entities/newsletter-announced-exhibit.entity';
import { NewsletterSubscriber } from './entities/newsletter-subscriber.entity';
import { NewsletterRepository } from './repositories/newsletter.repository';
import { MailService } from './services/mail.service';
import { NewsletterService } from './services/newsletter.service';

/** Bản tin email: khách đăng ký (double opt-in), nhận bản tin hiện vật mới, hủy một chạm. */
@Module({
  imports: [TypeOrmModule.forFeature([NewsletterSubscriber, NewsletterAnnouncedExhibit]), ExhibitsModule, AuditModule],
  controllers: [PublicNewsletterController, NewsletterController],
  providers: [NewsletterService, NewsletterRepository, MailService],
})
export class NewsletterModule {}
