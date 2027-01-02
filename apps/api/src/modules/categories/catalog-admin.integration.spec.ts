// The admin catalog against a real PostgreSQL (a throwaway database with
// `prisma migrate deploy`). Skipped unless LOANS_TEST_DATABASE_URL is set:
//   LOANS_TEST_DATABASE_URL=postgresql://…/finnit_test pnpm jest catalog-admin.integration
import { randomUUID } from 'node:crypto';
import { mockDeep } from 'jest-mock-extended';
import { PrismaService } from '../../services/prisma.service';
import { syncCategoryCatalog } from '../auth/default-categories';
import type { TranslationService } from '../translation/translation.service';
import { CatalogAdminService } from './catalog-admin.service';
import { CategoriesService } from './categories.service';
import { CatalogMove, type CatalogCategory } from './dto/catalog-category.dto';

const DATABASE_URL = process.env.LOANS_TEST_DATABASE_URL;
const withDatabase = DATABASE_URL ? describe : describe.skip;

withDatabase('CatalogAdminService (PostgreSQL)', () => {
  let prisma: PrismaService;
  let catalog: CatalogAdminService;
  let categories: CategoriesService;
  let userId: string;
  const before = process.env.DATABASE_URL;

  const named = (list: CatalogCategory[], name: string) =>
    list.find((c) => c.nameEs === name)!;

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    prisma = new PrismaService();
    await prisma.$connect();
    catalog = new CatalogAdminService(prisma);
    categories = new CategoriesService(prisma, mockDeep<TranslationService>());
  });

  beforeEach(async () => {
    // The catalog as the code has it, for every test.
    await prisma.category.deleteMany({
      where: { userId: null, key: null, isDefault: true },
    });
    await prisma.category.updateMany({
      where: { userId: null },
      data: { retiredAt: null, catalogEditedAt: null },
    });
    await syncCategoryCatalog(prisma);
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@test.local`,
        name: 'Test',
        passwordHash: 'x',
      },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await prisma?.category.deleteMany({
      where: { userId: null, key: null, isDefault: true },
    });
    await prisma?.category.updateMany({
      where: { userId: null },
      data: { retiredAt: null, catalogEditedAt: null },
    });
    if (prisma) await syncCategoryCatalog(prisma);
    await prisma?.$disconnect();
    process.env.DATABASE_URL = before;
  });

  it('keeps an edit when the API starts again', async () => {
    const pets = named(await catalog.list(), 'Supermercado');
    await catalog.update(pets.id, {
      nameEs: 'Despensa',
      nameEn: 'Pantry',
      icon: 'food',
    });
    await syncCategoryCatalog(prisma);
    const after = (await catalog.list()).find((c) => c.id === pets.id)!;
    expect(after).toMatchObject({
      nameEs: 'Despensa',
      nameEn: 'Pantry',
      icon: 'food',
      parentId: pets.parentId,
    });
  });

  it('creates a category every user sees at once', async () => {
    const food = named(await catalog.list(), 'Comida y restaurantes');
    const list = await catalog.create({
      nameEs: 'Mezcalería',
      nameEn: 'Mezcal Bar',
      parentId: food.id,
    });
    const created = named(list, 'Mezcalería');
    expect(created).toMatchObject({
      parentId: food.id,
      kind: 'expense',
      retired: false,
      required: false,
    });
    const offered = await categories.findAll(userId);
    expect(offered.find((c) => c.id === created.id)).toMatchObject({
      isDefault: true,
      translations: { es: 'Mezcalería', en: 'Mezcal Bar' },
    });
    await expect(
      catalog.create({ nameEs: 'mezcalería', nameEn: 'Other bar' }),
    ).rejects.toThrow('already exists');
  });

  it('retires with its subcategories: not offered, still there, and back', async () => {
    const food = named(await catalog.list(), 'Comida y restaurantes');
    const retired = await catalog.retire(food.id);
    const family = retired.filter(
      (c) => c.id === food.id || c.parentId === food.id,
    );
    expect(family.length).toBeGreaterThan(1);
    expect(family.every((c) => c.retired)).toBe(true);

    await syncCategoryCatalog(prisma);
    const offered = await categories.findAll(userId);
    expect(offered.some((c) => family.some((f) => f.id === c.id))).toBe(false);
    const all = await categories.findAll(userId, { includeHidden: true });
    expect(all.find((c) => c.id === food.id)).toMatchObject({
      retired: true,
      hidden: true,
    });
    // What already uses it can still open it.
    await expect(categories.findById(food.id, userId)).resolves.toMatchObject({
      id: food.id,
    });

    // Restoring one subcategory brings its main category back, not the rest.
    const child = family.find((c) => c.parentId === food.id)!;
    const back = await catalog.restore(child.id);
    expect(
      back
        .filter((c) => family.some((f) => f.id === c.id) && !c.retired)
        .map((c) => c.id)
        .sort(),
    ).toEqual([food.id, child.id].sort());
  });

  it('refuses to retire what the app needs, and its main category', async () => {
    const list = await catalog.list();
    for (const name of ['Sin categoría', 'Intereses', 'Préstamos y deudas']) {
      const row = named(list, name);
      expect(row.required).toBe(true);
      await expect(catalog.retire(row.id)).rejects.toThrow('needs this');
    }
  });

  it('swaps places with the next one offered, and keeps them', async () => {
    const food = named(await catalog.list(), 'Comida y restaurantes');
    const order = (list: CatalogCategory[]) =>
      list.filter((c) => c.parentId === food.id).map((c) => c.id);
    const [first, second, third, ...rest] = order(await catalog.list());
    await catalog.retire(second);
    await catalog.move(first, CatalogMove.down);
    await syncCategoryCatalog(prisma);
    expect(order(await catalog.list())).toEqual([
      second,
      third,
      first,
      ...rest,
    ]);
    // Already at the end: nothing happens.
    const last = order(await catalog.list()).at(-1)!;
    await catalog.move(last, CatalogMove.down);
    expect(order(await catalog.list()).at(-1)).toBe(last);
  });

  it('keeps two levels, also over the subcategories users added', async () => {
    const list = await catalog.create({ nameEs: 'Mascotitas', nameEn: 'Petz' });
    const root = named(list, 'Mascotitas');
    const food = named(list, 'Comida y restaurantes');
    const input = { nameEs: 'Mascotitas', nameEn: 'Petz' };
    const own = await prisma.category.create({
      data: { userId, name: 'Vet', parentId: root.id },
    });
    await expect(
      catalog.update(root.id, { ...input, parentId: food.id }),
    ).rejects.toThrow('with subcategories');
    await prisma.category.delete({ where: { id: own.id } });
    await expect(
      catalog.update(root.id, {
        ...input,
        parentId: named(list, 'Ingresos').id,
      }),
    ).rejects.toThrow('same kind');
    const moved = await catalog.update(root.id, {
      ...input,
      parentId: food.id,
    });
    expect(named(moved, 'Mascotitas').parentId).toBe(food.id);
  });

  it("never touches a user's own category", async () => {
    const own = await prisma.category.create({
      data: { userId, name: 'Mine' },
    });
    await expect(catalog.retire(own.id)).rejects.toThrow('not found');
    await expect(
      prisma.category.update({
        where: { id: own.id },
        data: { retiredAt: new Date() },
      }),
    ).rejects.toThrow();
  });
});
