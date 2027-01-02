import { UseGuards } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AdminGuard } from '../../common/guards/admin.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CatalogAdminService } from './catalog-admin.service';
import {
  CatalogCategory,
  CatalogMove,
  CreateCatalogCategoryInput,
  UpdateCatalogCategoryInput,
} from './dto/catalog-category.dto';

/**
 * The global category catalog, for the admin panel. Every change answers
 * the whole catalog: one can move or retire other rows too.
 */
@Resolver(() => CatalogCategory)
@UseGuards(JwtAuthGuard, AdminGuard)
export class CatalogAdminResolver {
  constructor(private readonly catalog: CatalogAdminService) {}

  @Query(() => [CatalogCategory], {
    description: 'Admin only. The global catalog in order, retired ones too',
  })
  catalogCategories(): Promise<CatalogCategory[]> {
    return this.catalog.list();
  }

  @Mutation(() => [CatalogCategory], { description: 'Admin only' })
  createCatalogCategory(
    @Args('input') input: CreateCatalogCategoryInput,
  ): Promise<CatalogCategory[]> {
    return this.catalog.create(input);
  }

  @Mutation(() => [CatalogCategory], { description: 'Admin only' })
  updateCatalogCategory(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateCatalogCategoryInput,
  ): Promise<CatalogCategory[]> {
    return this.catalog.update(id, input);
  }

  @Mutation(() => [CatalogCategory], {
    description: 'Admin only. Swaps it with the sibling before or after',
  })
  moveCatalogCategory(
    @Args('id', { type: () => ID }) id: string,
    @Args('direction', { type: () => CatalogMove }) direction: CatalogMove,
  ): Promise<CatalogCategory[]> {
    return this.catalog.move(id, direction);
  }

  @Mutation(() => [CatalogCategory], {
    description:
      'Admin only. Stops offering it (and its subcategories) to everyone; what already uses it keeps it',
  })
  retireCatalogCategory(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<CatalogCategory[]> {
    return this.catalog.retire(id);
  }

  @Mutation(() => [CatalogCategory], {
    description:
      'Admin only. Offers it again, with its subcategories and its main category',
  })
  restoreCatalogCategory(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<CatalogCategory[]> {
    return this.catalog.restore(id);
  }
}
