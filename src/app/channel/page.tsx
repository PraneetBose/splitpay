import React, { Suspense } from 'react';
import SubChannelLedgerPage from './[id]/ChannelClient';

export default function ChannelQueryPage() {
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

