'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown, Plus } from 'lucide-react';

import { Button } from '@finnit/ui/components/ui/button';
import { cn } from '@finnit/ui/lib/utils';

import type { CatalogGroup, CatalogRow } from '@/lib/admin/catalog';
import {
  CatalogRowActions,
  CatalogRowLabel,
  type CatalogAction,
} from './catalog-row';

/** A main catalog category that opens to show its subcategories. */
export function CatalogGroupCard({
  group,
  disabled,
  onAction,
  onAddSubcategory,
}: {
  group: CatalogGroup;
  disabled: boolean;
  onAction: (row: CatalogRow, action: CatalogAction) => void;
  onAddSubcategory: () => void;
}) {
  const t = useTranslations('categories');
  const [open, setOpen] = React.useState(false);
  const panelId = `catalog-${group.id}`;
  return (
    <li className="rounded-card border border-glass-border bg-surface/70 shadow-elevation">
      <div className="flex items-center gap-2 py-2 pr-2 pl-3">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-xl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <CatalogRowLabel row={group} main />
          <span className="hidden text-xs text-on-surface-variant sm:inline">
            {t('subcategories', { count: group.children.length })}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              'size-4 shrink-0 text-on-surface-variant transition-transform',
              open && 'rotate-180',
            )}
          />
        </button>
        <CatalogRowActions
          row={group}
          disabled={disabled}
          onAction={(action) => onAction(group, action)}
        />
      </div>
      {open ? (
        <div
          id={panelId}
          className="flex flex-col gap-1 border-t border-outline/60 py-2 pr-2 pl-3"
        >
          {group.children.map((child) => (
            <div key={child.id} className="flex items-center gap-2 py-1 pl-6">
              <CatalogRowLabel row={child} main={false} />
              <CatalogRowActions
                row={child}
                disabled={disabled}
                onAction={(action) => onAction(child, action)}
              />
            </div>
          ))}
          {group.retired ? null : (
            <Button
              variant="ghost"
              size="sm"
              className="mt-1 self-start"
              onClick={onAddSubcategory}
            >
              <Plus aria-hidden />
              {t('addSubcategory', { name: group.name })}
            </Button>
          )}
        </div>
      ) : null}
    </li>
  );
}
