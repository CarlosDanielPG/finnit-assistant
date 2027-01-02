import { UseGuards } from '@nestjs/common';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { User } from '../../common/types/models/user.model';
import { CardPeriodDatesService } from './card-period-dates.service';
import { CreditCardsService } from './credit-cards.service';
import {
  CreditCardPeriod,
  CreditCardPeriodArgs,
  CreditCardPeriodConnection,
  CreditCardPeriodsArgs,
  CreditUsage,
  CreditUsageArgs,
  ResetCardPeriodDatesInput,
  SetCardPeriodDatesInput,
} from './dto/credit-card.dto';

@Resolver()
@UseGuards(JwtAuthGuard)
export class CreditCardsResolver {
  constructor(
    private readonly cards: CreditCardsService,
    private readonly periodDates: CardPeriodDatesService,
  ) {}

  @Mutation(() => CreditCardPeriod, {
    description:
      "Changes a period's cut-off and payment date: only that one, or that one and the following (earlier ones keep theirs). The card's installments follow their cut-offs. Refused (`extensions.reason` `cardPeriodDates.…`) when periods would overlap or it would be due before its cut-off",
  })
  setCardPeriodDates(
    @CurrentUser() user: User,
    @Args('input') input: SetCardPeriodDatesInput,
  ): Promise<CreditCardPeriod> {
    return this.periodDates.set(user.id, input);
  }

  @Mutation(() => CreditCardPeriod, {
    description:
      "Takes a period's own dates away: it follows the card's days again",
  })
  resetCardPeriodDates(
    @CurrentUser() user: User,
    @Args('input') input: ResetCardPeriodDatesInput,
  ): Promise<CreditCardPeriod> {
    return this.periodDates.reset(user.id, input);
  }

  @Query(() => CreditCardPeriodConnection, {
    description:
      "A credit card's billing cycles, newest (the running one) first; empty for other accounts and cards without cut-off and payment days",
  })
  creditCardPeriods(
    @CurrentUser() user: User,
    @Args() args: CreditCardPeriodsArgs,
  ): Promise<CreditCardPeriodConnection> {
    return this.cards.periods(user.id, args.accountId, args.first, args.after);
  }

  @Query(() => CreditCardPeriod, {
    nullable: true,
    description:
      'One billing cycle (default: the last closed one, whose payment is due now); null for other accounts and cards without cut-off and payment days',
  })
  creditCardPeriod(
    @CurrentUser() user: User,
    @Args() args: CreditCardPeriodArgs,
  ): Promise<CreditCardPeriod | null> {
    return this.cards.period(user.id, args.accountId, args.statementDate);
  }

  @Query(() => CreditUsage, {
    nullable: true,
    description:
      'What a credit card owes, split into one-off spending and purchases in installments; null for other accounts',
  })
  creditUsage(
    @CurrentUser() user: User,
    @Args() args: CreditUsageArgs,
  ): Promise<CreditUsage | null> {
    return this.cards.creditUsage(user.id, args.accountId);
  }
}
