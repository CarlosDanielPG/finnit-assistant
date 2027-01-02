'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@finnit/ui/components/ui/button';
import { Combobox } from '@finnit/ui/components/ui/combobox';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@finnit/ui/components/ui/dialog';
import { Input } from '@finnit/ui/components/ui/input';
import { useDialogExit } from '@finnit/ui/lib/use-dialog-exit';

import { CategoryIconPicker } from '@/components/categories/category-icon-picker';
import { SelectField } from '@/components/recurring/select-field';
import { shownCategoryIcon } from '@finnit/core/categories/form';
import {
  CATEGORY_KINDS,
  CATEGORY_NAME_MAX,
} from '@finnit/core/categories/types';
import {
  CREATE_CATALOG_CATEGORY_MUTATION,
  UPDATE_CATALOG_CATEGORY_MUTATION,
  catalogInput,
  catalogNameError,
  catalogParents,
  initialCatalogForm,
  type CatalogCategory,
  type CatalogForm,
  type CatalogResult,
} from '@/lib/admin/catalog';
import { adminErrorMessage } from '@/lib/admin/errors';
import { gql } from '@/lib/graphql/client';
import { useLocalizer } from '@/lib/i18n/client';

/** Create or edit a category every user sees. Mounted while open. */
export function CatalogCategoryDialog({
  category,
  defaults,
  catalog,
  onClose,
  onSaved,
}: {
  /** Null to create one. */
  category: CatalogCategory | null;
  defaults?: Partial<CatalogForm>;
  catalog: ReadonlyArray<CatalogCategory>;
  onClose: () => void;
  onSaved: (catalog: CatalogCategory[]) => void;
}) {
  const exit = useDialogExit();
  const { t, locale } = useLocalizer();
  const tc = useTranslations('admin.catalog.form');
  const tf = useTranslations('categories.form');
  const [form, setForm] = React.useState(() =>
    initialCatalogForm(category, defaults),
  );
  const [checked, setChecked] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const parent = catalog.find((c) => c.id === form.parentId);
  const hasChildren = catalog.some((c) => c.parentId === category?.id);
  const parents = catalogParents(catalog, form.kind, category?.id).map((c) => ({
    value: c.id,
    label: locale === 'en' ? c.nameEn : c.nameEs,
  }));

  const update = (patch: Partial<CatalogForm>) =>
    setForm((current) => ({ ...current, ...patch }));

  const nameError = (name: string) => {
    const error = checked ? catalogNameError(name) : null;
    return error
      ? tf(`errors.${error}`, { max: CATEGORY_NAME_MAX })
      : undefined;
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setChecked(true);
    if (catalogNameError(form.nameEs) || catalogNameError(form.nameEn)) return;
    setSaving(true);
    setSubmitError(null);
    try {
      const input = catalogInput(form, !category);
      const { catalog: next } = category
        ? await gql<CatalogResult>(UPDATE_CATALOG_CATEGORY_MUTATION, {
            id: category.id,
            input,
          })
        : await gql<CatalogResult>(CREATE_CATALOG_CATEGORY_MUTATION, { input });
      exit.after(onSaved)(next);
    } catch (error) {
      setSubmitError(adminErrorMessage(error, t));
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={exit.open}
      onOpenChange={(open) => !open && !saving && exit.close(onClose)}
    >
      <DialogContent
        onExitComplete={exit.onExitComplete}
        closeLabel={t('common.close')}
        className="sm:max-w-lg"
      >
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>
              {category ? tc('editTitle') : tc('createTitle')}
            </DialogTitle>
            <DialogDescription>{tc('description')}</DialogDescription>
          </DialogHeader>

          <DialogBody>
            <Input
              label={tc('nameEs')}
              value={form.nameEs}
              maxLength={CATEGORY_NAME_MAX}
              autoComplete="off"
              autoFocus
              onChange={(e) => update({ nameEs: e.target.value })}
              error={nameError(form.nameEs)}
            />
            <Input
              label={tc('nameEn')}
              value={form.nameEn}
              maxLength={CATEGORY_NAME_MAX}
              autoComplete="off"
              onChange={(e) => update({ nameEn: e.target.value })}
              error={nameError(form.nameEn)}
            />

            {form.parentId ? null : (
              <div className="flex flex-col gap-1">
                <SelectField
                  label={tf('kind')}
                  value={form.kind}
                  options={CATEGORY_KINDS.map((value) => ({
                    value,
                    label: tf(`kinds.${value}`),
                  }))}
                  onChange={(kind) => update({ kind })}
                  disabled={Boolean(category)}
                />
                <p className="px-1 text-xs text-on-surface-variant">
                  {tc('kindFixed')}
                </p>
              </div>
            )}

            {hasChildren ? null : (
              <Combobox
                label={tf('parent')}
                options={parents}
                value={form.parentId || undefined}
                onChange={(value) => update({ parentId: value ?? '' })}
                placeholder={tf('noParent')}
                searchPlaceholder={tf('searchParent')}
                emptyText={tf('noParents')}
                clearable
              />
            )}

            <CategoryIconPicker
              value={form.icon}
              autoIcon={shownCategoryIcon('', form.nameEs, parent?.icon)}
              onChange={(icon) => update({ icon })}
            />

            {submitError ? (
              <p role="alert" className="text-sm text-expense">
                {submitError}
              </p>
            ) : null}
          </DialogBody>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={saving}>
                {t('common.cancel')}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={saving}>
              {saving ? tf('saving') : tf('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
