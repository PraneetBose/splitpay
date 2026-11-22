import React, { Suspense } from 'react';
import SubChannelLedgerPage from './ChannelClient';
import { createAdminClient } from '@/lib/supabase/admin';

export async function generateStaticParams() {
  try {
    const supabase = createAdminClient();
    const { data: channels } = await supabase.from('sub_channels').select('id');
    if (channels && channels.length > 0) {
      return channels.map((c: any) => ({ id: c.id }));
    }
  } catch {}
  return [{ id: '1b1a32e6-83f4-47aa-8577-9584af8464fc' }];
}

export default function ChannelPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex flex-col items-center justify-center text-muted text-xs space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-accent border-t-transparent animate-spin" />
          <span>Opening Ledger...</span>
        </div>
      }
    >
      <SubChannelLedgerPage />
    </Suspense>
  );
}
