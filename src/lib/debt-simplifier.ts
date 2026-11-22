// @author Praneet Bose (SplitPay)‍​‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌​​‌​‌​​​‌​‌​‌​‌​‌​​​‌​​​​​‌​‌​‌​​‌​​‌​‌‌​​‌​​‌​​​​​​‌​‌​‌‌‌​‌​​‌‌‌‌​‌​‌​​‌​​‌​​‌​‌‌​​‌​​​​​​‌​​‌‌‌‌​‌​​​‌‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​​​​‌​‌​​‌‌‌​​‌​​​‌​‌​‌​​​‌​‌​‌​‌​‌​​​​‌​​​​​​‌​​​​‌​​‌​​‌‌‌‌​‌​‌​​‌‌​‌​​​‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​‌​​‌‌​‌​‌​​​​​‌​​‌‌​​​‌​​‌​​‌​‌​‌​‌​​​‌​‌​​​​​‌​​​​​‌​‌​‌‌​​‌​​‌​​​​​​‌​​​​‌‌​‌​​‌‌‌‌​‌​‌​​‌​​‌​​​‌​‌​​‌​​​​​​‌​​​​​‌​‌​​‌‌​​​‌​​​‌‌‌​‌​​‌‌‌‌​‌​‌​​‌​​‌​​‌​​‌​‌​‌​‌​​​‌​​‌​​​​‌​​‌‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​​‌​​‌​‌​​​‌​​​​‌‌‌​‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌​​​‌​‌‌​‌​‌​​​​​‌​‌​‌​‌​‌​‌​‌​‌​​​‌​​‌​​​​​‌​‌‌​‌​​‌‌​​‌​​​‌‌​​​​​​‌‌​​‌​​​‌‌​‌‌​​​‌​‌‌​‌​‌​‌‌​​​​​‌‌‌​​​​​‌‌‌​​​‌​‍
/**
 * Smart Debt Simplifier Algorithm
 * Reduces total cross-member transactions to the theoretical minimum O(N) using
 * a greedy debtor-to-creditor matching algorithm.
 */

export interface MemberBalance {
  userId: string;
  name: string;
  profileCode: string;
  upiId: string;
  avatarUrl?: string | null;
  netAmount: number; // Positive = Lent money (is owed); Negative = Borrowed money (owes)
}

export interface SimplifiedTransfer {
  fromUserId: string;
  fromName: string;
  fromProfileCode: string;
  toUserId: string;
  toName: string;
  toProfileCode: string;
  toUpiId: string;
  amount: number;
}

export function calculateSimplifiedDebts(
  members: Array<{ id: string; full_name: string; profile_code: string; primary_upi_id: string; avatar_url?: string | null }>,
  requests: Array<{
    requester_id: string;
    payer_id: string;
    amount: number;
    status: string;
  }>
): { memberBalances: MemberBalance[]; simplifiedTransfers: SimplifiedTransfer[] } {
  // 1. Initialize balance map
  const netMap = new Map<string, number>();
  const memberMap = new Map<string, { id: string; full_name: string; profile_code: string; primary_upi_id: string; avatar_url?: string | null }>();

  members.forEach((m) => {
    netMap.set(m.id, 0);
    memberMap.set(m.id, m);
  });

  // 2. Accumulate approved active or pending requests that are unsettled
  // Settled requests (SETTLED_DISABLED) do not need to be transferred again
  requests.forEach((req) => {
    if (req.status === 'APPROVED_ACTIVE' || req.status === 'MANUAL_APPROVED' || req.status === 'PENDING_APPROVAL') {
      const amt = Number(req.amount) || 0;
      // Requester lent money => positive
      netMap.set(req.requester_id, (netMap.get(req.requester_id) || 0) + amt);
      // Payer owes money => negative
      netMap.set(req.payer_id, (netMap.get(req.payer_id) || 0) - amt);
    }
  });

  const memberBalances: MemberBalance[] = [];
  netMap.forEach((netAmount, userId) => {
    const m = memberMap.get(userId);
    if (m) {
      memberBalances.push({
        userId,
        name: m.full_name,
        profileCode: m.profile_code,
        upiId: m.primary_upi_id,
        avatarUrl: m.avatar_url,
        netAmount: Math.round(netAmount * 100) / 100,
      });
    }
  });

  // Separate into Debtors (< 0) and Creditors (> 0)
  const debtors: { id: string; amount: number }[] = [];
  const creditors: { id: string; amount: number }[] = [];

  memberBalances.forEach((b) => {
    if (b.netAmount < -0.01) {
      debtors.push({ id: b.userId, amount: Math.abs(b.netAmount) });
    } else if (b.netAmount > 0.01) {
      creditors.push({ id: b.userId, amount: b.netAmount });
    }
  });

  // Sort descending
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const simplifiedTransfers: SimplifiedTransfer[] = [];
  let dIdx = 0;
  let cIdx = 0;

  while (dIdx < debtors.length && cIdx < creditors.length) {
    const debtor = debtors[dIdx];
    const creditor = creditors[cIdx];

    const settledAmount = Math.min(debtor.amount, creditor.amount);
    const roundedSettled = Math.round(settledAmount * 100) / 100;

    if (roundedSettled > 0.01) {
      const fromMem = memberMap.get(debtor.id);
      const toMem = memberMap.get(creditor.id);

      if (fromMem && toMem) {
        simplifiedTransfers.push({
          fromUserId: debtor.id,
          fromName: fromMem.full_name,
          fromProfileCode: fromMem.profile_code,
          toUserId: creditor.id,
          toName: toMem.full_name,
          toProfileCode: toMem.profile_code,
          toUpiId: toMem.primary_upi_id,
          amount: roundedSettled,
        });
      }
    }

    debtor.amount -= settledAmount;
    creditor.amount -= settledAmount;

    if (debtor.amount < 0.01) dIdx++;
    if (creditor.amount < 0.01) cIdx++;
  }

  return { memberBalances, simplifiedTransfers };
}

