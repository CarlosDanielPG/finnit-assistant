import { Module } from '@nestjs/common';

import { NotificationsModule } from '../notifications/notifications.module';
import { CardPeriodDatesService } from './card-period-dates.service';
import { CreditCardRemindersService } from './credit-card-reminders.service';
import { CreditCardsResolver } from './credit-cards.resolver';
import { CreditCardsService } from './credit-cards.service';

/** Credit card billing cycles (periods, payments, interest) and reminders. */
@Module({
  imports: [NotificationsModule],
  providers: [
    CreditCardsResolver,
    CreditCardsService,
    CardPeriodDatesService,
    CreditCardRemindersService,
  ],
  exports: [CreditCardsService, CardPeriodDatesService],
})
export class CreditCardsModule {}
