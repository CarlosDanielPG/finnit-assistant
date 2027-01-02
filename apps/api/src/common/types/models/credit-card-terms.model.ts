import { ObjectType, Field, Int } from '@nestjs/graphql';

@ObjectType({ description: "A card's period whose dates the user changed" })
export class CardPeriodDates {
  @Field({
    description:
      "The period's place in the card's sequence (YYYY-MM): the month its cut-off normally falls in",
  })
  month: string;

  @Field({ description: 'Its cut-off (YYYY-MM-DD)' })
  statementDate: string;

  @Field({ description: 'Its last day to pay (YYYY-MM-DD)' })
  paymentDueDate: string;
}

@ObjectType({
  description: 'The days a card had for its periods before `untilMonth`',
})
export class CardPastTerms {
  @Field({ description: 'YYYY-MM, exclusive' })
  untilMonth: string;

  @Field(() => Int)
  statementDay: number;

  @Field(() => Int)
  paymentDueDay: number;
}

@ObjectType()
export class CreditCardTerms {
  @Field()
  accountId: string;

  @Field()
  statementDay: number;

  @Field()
  paymentDueDay: number;

  @Field({ nullable: true })
  interestRateAnnual?: number;

  @Field({ nullable: true })
  minPaymentRule?: string;

  @Field({ nullable: true })
  gracePeriodDays?: number;

  @Field(() => [CardPeriodDates], {
    description: 'Periods with dates of their own, oldest first',
  })
  periods: CardPeriodDates[];

  @Field(() => [CardPastTerms], {
    description: 'Its earlier days, oldest first; the current ones are above',
  })
  past: CardPastTerms[];

  @Field()
  updatedAt: Date;
}
