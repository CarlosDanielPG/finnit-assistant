'use client';

import { useTranslations } from 'next-intl';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  EllipsisVertical,
  Pencil,
} from 'lucide-react';

import { Badge } from '@finnit/ui/components/ui/badge';
import { Button } from '@finnit/ui/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@finnit/ui/components/ui/dropdown-menu';
import { InfoHint } from '@finnit/ui/components/ui/info-hint';
import { cn } from '@finnit/ui/lib/utils';

import { ICON_COLORS } from '@finnit/core/finance/categories';
import type { CatalogRow } from '@/lib/admin/catalog';
import { CATEGORY_ICONS } from '@/lib/finance/category-icons';

export type CatalogAction = 'edit' | 'up' | 'down' | 'retire' | 'restore';

/** A catalog category's icon, its name in both languages and its use. */
export function CatalogRowLabel({
  row,
  main,
}: {
  row: CatalogRow;
  main: boolean;
}) {
  const t = useTranslations('admin.catalog');
  const Icon = CATEGORY_ICONS[row.iconKey];
  return (
    <span
      className={cn(
        'flex min-w-0 flex-1 items-center gap-3',
        row.retired && 'opacity-60',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'flex shrink-0 items-center justify-center rounded-full text-white',
          main ? 'size-10' : 'size-8',
        )}
        style={{ backgroundColor: ICON_COLORS[row.iconKey] }}
      >
        <Icon className={main ? 'size-5' : 'size-4'} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'truncate text-on-background',
              main ? 'font-semibold' : 'text-sm',
            )}
          >
            {row.name}
          </span>
          {row.retired ? <Badge variant="muted">{t('retired')}</Badge> : null}
        </span>
        <span className="truncate text-xs text-on-surface-variant">
          {row.otherName} · {t('movements', { count: row.transactionCount })}
        </span>
      </span>
    </span>
  );
}

/** What an admin can do with it; a required one says why it can't retire. */
export function CatalogRowActions({
  row,
  disabled,
  onAction,
}: {
  row: CatalogRow;
  disabled: boolean;
  onAction: (action: CatalogAction) => void;
}) {
  const t = useTranslations('admin.catalog');
  return (
    <div className="flex shrink-0 items-center gap-1">
      {row.required ? (
        <InfoHint label={t('required')}>{t('requiredHint')}</InfoHint>
      ) : null}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            disabled={disabled}
            aria-label={t('actions.menu', { name: row.name })}
          >
            <EllipsisVertical aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onAction('edit')}>
            <Pencil aria-hidden /> {t('actions.edit')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={row.isFirst}
            onSelect={() => onAction('up')}
          >
            <ArrowUp aria-hidden /> {t('actions.up')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={row.isLast}
            onSelect={() => onAction('down')}
          >
            <ArrowDown aria-hidden /> {t('actions.down')}
          </DropdownMenuItem>
          {row.retired ? (
            <DropdownMenuItem onSelect={() => onAction('restore')}>
              <ArchiveRestore aria-hidden /> {t('actions.restore')}
            </DropdownMenuItem>
          ) : row.required ? null : (
            <DropdownMenuItem
              onSelect={() => onAction('retire')}
              className="text-expense"
            >
              <Archive aria-hidden className="text-expense!" />{' '}
              {t('actions.retire')}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
