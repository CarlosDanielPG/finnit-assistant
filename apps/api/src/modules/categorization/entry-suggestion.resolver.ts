import { Args, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { TransactionType } from '@finnit/database';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../common/types/models/user.model';
import {
  EntryFieldsSuggestion,
  SuggestEntryFieldsInput,
} from './dto/entry-suggestion.dto';
import { EntrySuggestionService } from './entry-suggestion.service';

@Resolver()
@UseGuards(JwtAuthGuard)
export class EntrySuggestionResolver {
  constructor(private readonly entries: EntrySuggestionService) {}

  @Query(() => EntryFieldsSuggestion, {
    description:
      "What the new expense/income form fills in from a typed name: the category (merchant rules, automatic names, the merchant's past movements; the AI with useAi when none), the account used most with that merchant in the last 180 days, and the pending scheduled payment it looks like (expenses). Nothing is saved",
  })
  async suggestEntryFields(
    @CurrentUser() user: User,
    @Args('input') input: SuggestEntryFieldsInput,
  ): Promise<EntryFieldsSuggestion> {
    return this.entries.suggest(user.id, input);
  }

  @Query(() => [String], {
    description:
      "The names the user gave to their expenses or income of the last year (typed by hand, or an automatic or own name on a bank's movement), most used first, for the new-entry form to offer while typing. Private movements are left out",
  })
  async entryNames(
    @CurrentUser() user: User,
    @Args('type', { type: () => TransactionType }) type: TransactionType,
  ): Promise<string[]> {
    return this.entries.names(user.id, type);
  }
}
