import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AdminCatalogScreen } from '@/components/admin/catalog/admin-catalog-screen';
import {
  CATALOG_CATEGORIES_QUERY,
  type CatalogCategory,
} from '@/lib/admin/catalog';
import { serverGraphql } from '@/lib/api/server-graphql';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('pageTitles.adminCategories') };
}

/** /admin/settings/categories: the category catalog every user shares. */
export default async function AdminCatalogPage() {
  const data = await serverGraphql<{ catalogCategories: CatalogCategory[] }>(
    CATALOG_CATEGORIES_QUERY,
  );
  return <AdminCatalogScreen initial={data.catalogCategories} />;
}
