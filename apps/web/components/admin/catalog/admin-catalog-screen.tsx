'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';

import { Button } from '@finnit/ui/components/ui/button';
import { Switch } from '@finnit/ui/components/ui/switch';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@finnit/ui/components/ui/tabs';
import { toast } from '@finnit/ui/components/ui/toaster';
import { BodyMd } from '@finnit/ui/components/ui/typography';

import {
  ConfirmDialog,
  type ConfirmRequest,
} from '@/components/admin/confirm-dialog';
import {
  CATEGORY_KINDS,
  type CategoryKind,
} from '@finnit/core/categories/types';
import {
  MOVE_CATALOG_CATEGORY_MUTATION,
  RESTORE_CATALOG_CATEGORY_MUTATION,
  RETIRE_CATALOG_CATEGORY_MUTATION,
  catalogTree,
  movementsRetiredWith,
  type CatalogCategory,
  type CatalogForm,
  type CatalogResult,
  type CatalogRow,
} from '@/lib/admin/catalog';
import { adminErrorMessage } from '@/lib/admin/errors';
import { gql } from '@/lib/graphql/client';
import { useLocalizer } from '@/lib/i18n/client';
import { CatalogCategoryDialog } from './catalog-category-dialog';
import { CatalogGroupCard } from './catalog-group-card';
import type { CatalogAction } from './catalog-row';

type Editing = {
  category: CatalogCategory | null;
  defaults?: Partial<CatalogForm>;
} | null;

/**
 * Configuración global → Categorías: the catalog every user shares. Admins
 * add, rename, reorder and retire; nothing is deleted, since everyone's
 * movements point at these categories.
 */
export function AdminCatalogScreen({
  initial,
}: {
  initial: CatalogCategory[];
}) {
  const t = useTranslations('admin.catalog');
  const tabs = useTranslations('categories.tabs');
  const { t: translate, locale } = useLocalizer();
  const [catalog, setCatalog] = React.useState(initial);
  const [tab, setTab] = React.useState<CategoryKind>('expense');
  const [showRetired, setShowRetired] = React.useState(false);
  const [editing, setEditing] = React.useState<Editing>(null);
  const [confirm, setConfirm] = React.useState<ConfirmRequest | null>(null);
  const [saving, setSaving] = React.useState(false);
  const retiredSwitchId = React.useId();

  async function change(
    mutation: string,
    variables: Record<string, unknown>,
    done?: 'retired' | 'restored',
  ) {
    setSaving(true);
    try {
      const result = await gql<CatalogResult>(mutation, variables);
      setCatalog(result.catalog);
      if (done) toast.success(t(`toasts.${done}`));
    } catch (error) {
      toast.error(t('toasts.failed'), {
        description: adminErrorMessage(error, translate),
      });
    } finally {
      setSaving(false);
    }
  }

  function askRetire(row: CatalogRow) {
    const count = movementsRetiredWith(catalog, row.id);
    const withChildren = catalog.some(
      (c) => c.parentId === row.id && !c.retired,
    );
    setConfirm({
      title: t('retireDialog.title', { name: row.name }),
      description: t(
        withChildren ? 'retireDialog.withChildren' : 'retireDialog.description',
        { count },
      ),
      confirmLabel: t('actions.retire'),
      destructive: true,
      onConfirm: () =>
        void change(
          RETIRE_CATALOG_CATEGORY_MUTATION,
          { id: row.id },
          'retired',
        ),
    });
  }

  function act(row: CatalogRow, action: CatalogAction) {
    if (action === 'edit') setEditing({ category: row });
    else if (action === 'retire') askRetire(row);
    else if (action === 'restore')
      void change(
        RESTORE_CATALOG_CATEGORY_MUTATION,
        { id: row.id },
        'restored',
      );
    else
      void change(MOVE_CATALOG_CATEGORY_MUTATION, {
        id: row.id,
        direction: action,
      });
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <BodyMd className="text-on-surface-variant">{t('description')}</BodyMd>
      <Tabs value={tab} onValueChange={(v) => setTab(v as CategoryKind)}>
        <div className="flex flex-wrap items-center gap-3">
          <TabsList>
            {CATEGORY_KINDS.map((kind) => (
              <TabsTrigger key={kind} value={kind}>
                {tabs(kind)}
              </TabsTrigger>
            ))}
          </TabsList>
          <label
            htmlFor={retiredSwitchId}
            className="flex items-center gap-2 text-sm text-on-surface-variant"
          >
            <Switch
              id={retiredSwitchId}
              checked={showRetired}
              onCheckedChange={setShowRetired}
            />
            {t('showRetired')}
          </label>
          <Button
            size="sm"
            className="ml-auto"
            onClick={() =>
              setEditing({ category: null, defaults: { kind: tab } })
            }
          >
            <Plus aria-hidden /> {t('create')}
          </Button>
        </div>
        {CATEGORY_KINDS.map((kind) => {
          const groups = catalogTree(catalog, kind, locale, showRetired);
          return (
            <TabsContent key={kind} value={kind} className="mt-4">
              {groups.length === 0 ? (
                <BodyMd className="rounded-card bg-track p-6 text-center text-on-surface-variant">
                  {t('empty')}
                </BodyMd>
              ) : (
                <ul className="flex flex-col gap-3">
                  {groups.map((group) => (
                    <CatalogGroupCard
                      key={group.id}
                      group={group}
                      disabled={saving}
                      onAction={act}
                      onAddSubcategory={() =>
                        setEditing({
                          category: null,
                          defaults: { kind, parentId: group.id },
                        })
                      }
                    />
                  ))}
                </ul>
              )}
            </TabsContent>
          );
        })}
      </Tabs>

      {editing ? (
        <CatalogCategoryDialog
          category={editing.category}
          defaults={editing.defaults}
          catalog={catalog}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            toast.success(
              t(editing.category ? 'toasts.saved' : 'toasts.created'),
            );
            setCatalog(next);
            setEditing(null);
          }}
        />
      ) : null}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
