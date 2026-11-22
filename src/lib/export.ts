import { MoneyRequest } from '@/types/database';

export function exportSubChannelCsv(channelName: string, requests: MoneyRequest[]): void {
  const headers = [
    'Request ID',
    'Date Created',
    'Category',
    'Note',
    'Creditor (Taker)',
    'Creditor UPI',
    'Debtor (Borrower)',
    'Debtor UPI',
    'Amount (INR)',
    'Status',
    'UTR Reference',
    'Settled At',
  ];

  const rows = requests.map((req) => [
    `"${req.id}"`,
    `"${new Date(req.created_at).toLocaleDateString()}"`,
    `"${req.category}"`,
    `"${(req.note || '').replace(/"/g, '""')}"`,
    `"${req.requester?.full_name || 'N/A'}"`,
    `"${req.requester?.primary_upi_id || 'N/A'}"`,
    `"${req.payer?.full_name || 'N/A'}"`,
    `"${req.payer?.primary_upi_id || 'N/A'}"`,
    req.amount,
    `"${req.status}"`,
    `"${req.utr_number || 'N/A'}"`,
    `"${req.settled_at ? new Date(req.settled_at).toLocaleString() : 'Pending'}"`,
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.setAttribute('href', url);
  link.setAttribute('download', `SplitPay_${channelName.replace(/\s+/g, '_')}_Statement.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function triggerPrintStatement(): void {
  window.print();
}

