import { useTranslations } from 'use-intl';
import { Wallet } from 'lucide-react-native';

import type { CardPaymentView } from '@finnit/core/accounts/card-pay';

import { AccountStat } from './account-stat';

/** "Por pagar": how much the card's payment is and by when, first in Resumen. */
export function CardPaymentStat({ payment }: { payment: CardPaymentView }) {
  const t = useTranslations('accounts.payment');
  return (
    <AccountStat
      icon={Wallet}
      label={t('title')}
      value={payment.amount}
      tone={payment.state === 'overdue' ? 'expense' : 'default'}
      hint={[payment.when, payment.minimum].filter(Boolean).join('\n')}
    />
  );
}
