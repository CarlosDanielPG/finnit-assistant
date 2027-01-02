import {
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { CategoryKind } from '@finnit/database';

const ICON_KEY = /^[a-z][a-z0-9_]{0,31}$/;

export enum CatalogMove {
  up = 'up',
  down = 'down',
}
registerEnumType(CatalogMove, {
  name: 'CatalogMove',
  description: 'One place before or after among its siblings',
});

@ObjectType({
  description: 'A category of the global catalog, as the admin panel edits it',
})
export class CatalogCategory {
  @Field(() => ID)
  id: string;

  @Field()
  nameEs: string;

  @Field()
  nameEn: string;

  @Field(() => String, { nullable: true })
  parentId: string | null;

  @Field(() => CategoryKind)
  kind: CategoryKind;

  @Field(() => String, { nullable: true })
  icon: string | null;

  @Field(() => Boolean, {
    description: 'No longer offered; what already uses it keeps it',
  })
  retired: boolean;

  @Field(() => Boolean, {
    description:
      'The app files things under it (or under one of its subcategories): it cannot be retired',
  })
  required: boolean;

  @Field(() => Int, { description: "Every user's movements with it" })
  transactionCount: number;
}

@InputType()
export class CreateCatalogCategoryInput {
  @Field()
  @IsString()
  @MaxLength(60)
  nameEs: string;

  @Field()
  @IsString()
  @MaxLength(60)
  nameEn: string;

  @Field(() => String, {
    nullable: true,
    description: 'The main category it goes under; null: a main category',
  })
  @IsOptional()
  @IsString()
  parentId?: string | null;

  @Field(() => CategoryKind, {
    nullable: true,
    description:
      "Main categories only (a subcategory takes its parent's); defaults to expense. It doesn't change later",
  })
  @IsOptional()
  @IsEnum(CategoryKind)
  kind?: CategoryKind;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @Matches(ICON_KEY)
  icon?: string | null;
}

@InputType()
export class UpdateCatalogCategoryInput {
  @Field()
  @IsString()
  @MaxLength(60)
  nameEs: string;

  @Field()
  @IsString()
  @MaxLength(60)
  nameEn: string;

  @Field(() => String, {
    nullable: true,
    description:
      'The main category it goes under, of the same kind; null: a main category',
  })
  @IsOptional()
  @IsString()
  parentId?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @Matches(ICON_KEY)
  icon?: string | null;
}
