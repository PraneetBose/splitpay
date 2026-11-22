'use client';
// @author Praneet Bose (SplitPay)‍​‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌​​‌​‌​​​‌​‌​‌​‌​‌​​​‌​​​​​‌​‌​‌​​‌​​‌​‌‌​​‌​​‌​​​​​​‌​‌​‌‌‌​‌​​‌‌‌‌​‌​‌​​‌​​‌​​‌​‌‌​​‌​​​​​​‌​​‌‌‌‌​‌​​​‌‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​​​​‌​‌​​‌‌‌​​‌​​​‌​‌​‌​​​‌​‌​‌​‌​‌​​​​‌​​​​​​‌​​​​‌​​‌​​‌‌‌‌​‌​‌​​‌‌​‌​​​‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​‌​​‌‌​‌​‌​​​​​‌​​‌‌​​​‌​​‌​​‌​‌​‌​‌​​​‌​‌​​​​​‌​​​​​‌​‌​‌‌​​‌​​‌​​​​​​‌​​​​‌​​‌​​‌​​‌​‌​​‌‌​​​‌​​‌‌​​​​‌​​​​​​‌​‌​​‌‌​‌​​​​‌‌​‌​​​​​‌​‌​​‌‌‌​​‌​​‌‌‌​​‌​​​‌​‌​‌​‌​​‌​​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​​‌​​‌​‌​​​‌​​​​‌‌‌​‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌​​​‌​‌‌​‌​‌​​​​​‌​‌​‌​‌​‌​‌​‌​‌​​​‌​​‌​​​​​‌​‌‌​‌​​‌‌​​‌​​​‌‌​​​​​​‌‌​​‌​​​‌‌​‌‌​​​‌​‌‌​‌​‌​‌‌​​​​​‌‌‌​​​​​‌‌‌​​​‌​‍

import React, { useState } from 'react';
import { Profile } from '@/types/database';
import { useTheme } from '@/context/ThemeContext';
import { X, Camera, Sparkles, Check, Users, Receipt, Plus, Trash2, ArrowRight, Edit3 } from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';
import { createMoneyRequestMutation, sendChannelMessageMutation } from '@/lib/api-sync';

interface BillItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  assignedUserIds: string[];
}

interface BillScannerModalProps {
  subChannelId: string;
  members: Profile[];
  currentUserId: string;
  isOpen: boolean;
  onClose: () => void;
  onRequestsCreated: () => void;
}

export function BillScannerModal({
  subChannelId,
  members,
  currentUserId,
  isOpen,
  onClose,
  onRequestsCreated,
}: BillScannerModalProps) {
  const { triggerHaptic } = useTheme();

  const [step, setStep] = useState<'upload' | 'review' | 'submitting'>('upload');
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Extracted Bill State
  const [restaurantName, setRestaurantName] = useState('');
  const [items, setItems] = useState<BillItem[]>([]);
  const [taxesAndCharges, setTaxesAndCharges] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setFilePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const parseReceiptWithGemini = async (imageBase64: string, mimeType: string) => {
    // 1. Try Next.js API route first (for web environment)
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const response = await fetch('/api/scan-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_base64: imageBase64,
          mime_type: mimeType,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('application/json')) {
        const resData = await response.json();
        if (resData.success && resData.data) {
          return resData.data;
        }
      }
    } catch {
      // Direct client-side Gemini fallback for standalone mobile Capacitor app
    }

    // 2. Direct Gemini 3.5 Flash Lite REST API (Native Mobile APK support)
    const apiKey =
      process.env.NEXT_PUBLIC_GEMINI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      '';

    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');

    const prompt = `Analyze this receipt or bill image. Extract all itemized lines, prices, quantities, taxes (CGST, SGST, VAT), service charge, and total.
Return STRICT valid JSON format:
{
  "restaurant_name": string or null,
  "date": string or null,
  "items": [
    {
      "id": string (unique index "1", "2", ...),
      "name": string (dish or item name),
      "price": number (total price for this line item in INR),
      "quantity": number (default 1)
    }
  ],
  "subtotal": number,
  "taxes_and_charges": number,
  "total": number
}
Return pure JSON ONLY without markdown backticks.`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: cleanBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini Vision OCR service busy (${response.status}). Please enter items manually below.`);
    }

    const resJson = await response.json();
    const textPart = resJson?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!textPart) {
      throw new Error('Could not detect clear text in receipt. Please tap "Enter Items Manually" below.');
    }

    const jsonMatch = textPart.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Could not extract itemized table from receipt. Please tap "Enter Items Manually" below.');
    }

    try {
      return JSON.parse(jsonMatch[0]);
    } catch {
      throw new Error('Receipt formatting error. Please tap "Enter Items Manually" below.');
    }
  };

  const handleScanReceipt = async () => {
    if (!filePreview) return;
    triggerHaptic(ImpactStyle.Medium);
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const mime = selectedFile?.type || 'image/jpeg';
      const data = await parseReceiptWithGemini(filePreview, mime);

      setRestaurantName(data.restaurant_name || 'Restaurant Bill');
      setTaxesAndCharges(Number(data.taxes_and_charges) || 0);

      const mappedItems: BillItem[] = (data.items || []).map((it: any, idx: number) => ({
        id: it.id || String(idx + 1),
        name: it.name || `Item ${idx + 1}`,
        price: Number(it.price) || 0,
        quantity: Number(it.quantity) || 1,
        assignedUserIds: members.map((m) => m.id), // Default split equally
      }));

      if (mappedItems.length === 0) {
        throw new Error('No distinct items found in image. You can enter them manually.');
      }

      setItems(mappedItems);
      setStep('review');
      triggerHaptic(ImpactStyle.Heavy);
    } catch (err: any) {
      console.warn('OCR Error:', err);
      setErrorMsg(err.message || 'Error scanning receipt. You can manually enter items below.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleManualEntry = () => {
    triggerHaptic(ImpactStyle.Light);
    setRestaurantName('Food & Dining');
    setTaxesAndCharges(0);
    setItems([
      {
        id: '1',
        name: 'Dish / Item 1',
        price: 300,
        quantity: 1,
        assignedUserIds: members.map((m) => m.id),
      },
    ]);
    setErrorMsg(null);
    setStep('review');
  };

  const toggleMemberForItem = (itemId: string, memberId: string) => {
    triggerHaptic(ImpactStyle.Light);
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const exists = item.assignedUserIds.includes(memberId);
        const updated = exists
          ? item.assignedUserIds.filter((id) => id !== memberId)
          : [...item.assignedUserIds, memberId];
        return { ...item, assignedUserIds: updated };
      })
    );
  };

  const handleAddItem = () => {
    triggerHaptic(ImpactStyle.Light);
    const nextId = String(Date.now());
    setItems((prev) => [
      ...prev,
      {
        id: nextId,
        name: `Item ${prev.length + 1}`,
        price: 100,
        quantity: 1,
        assignedUserIds: members.map((m) => m.id),
      },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    triggerHaptic(ImpactStyle.Light);
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateItem = (id: string, updates: Partial<BillItem>) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item))
    );
  };

  // Calculate proportional per-person share including taxes
  const calculateMemberTotals = () => {
    const subtotal = items.reduce((acc, it) => acc + (Number(it.price) || 0), 0);
    const taxMultiplier = subtotal > 0 ? (subtotal + taxesAndCharges) / subtotal : 1;

    const totals: Record<string, number> = {};
    members.forEach((m) => (totals[m.id] = 0));

    items.forEach((item) => {
      const price = Number(item.price) || 0;
      if (item.assignedUserIds.length === 0 || price <= 0) return;
      const perPerson = (price / item.assignedUserIds.length) * taxMultiplier;
      item.assignedUserIds.forEach((uid) => {
        totals[uid] = (totals[uid] || 0) + perPerson;
      });
    });

    return totals;
  };

  const itemsSubtotal = items.reduce((acc, it) => acc + (Number(it.price) || 0), 0);
  const computedGrandTotal = itemsSubtotal + taxesAndCharges;

  const handleCreateBatchRequests = async () => {
    triggerHaptic(ImpactStyle.Medium);
    setStep('submitting');
    setIsLoading(true);

    try {
      const memberTotals = calculateMemberTotals();

      // Create a request for every other member whose total > 0.5 via direct Supabase mutation
      const promises = members
        .filter((m) => m.id !== currentUserId && (memberTotals[m.id] || 0) > 0.5)
        .map((borrower) => {
          const roundedAmount = Math.round((memberTotals[borrower.id] || 0) * 100) / 100;
          return createMoneyRequestMutation({
            sub_channel_id: subChannelId,
            requester_id: currentUserId,
            payer_id: borrower.id,
            amount: roundedAmount,
            category: 'Food & Dining',
            note: `${restaurantName ? `${restaurantName}: ` : ''}Itemized Bill Split`,
          });
        });

      await Promise.all(promises);

      // Automatically announce in group chat once everyone's cuts are decided and fixed
      try {
        const cutsBreakdown = members
          .map((m) => {
            const cut = memberTotals[m.id] || 0;
            return { name: m.full_name, amount: cut };
          })
          .filter((c) => c.amount > 0.01)
          .map((c) => `• ${c.name}: ₹${c.amount.toFixed(2)}`)
          .join('\n');

        const messageContent = `🧾 Itemized Bill Split: ${restaurantName || 'Scanned Receipt'}\n💰 Grand Total: ₹${computedGrandTotal.toFixed(2)}\n\n👥 Assigned Cuts:\n${cutsBreakdown}\n\n✨ Payment requests have been sent automatically!`;

        await sendChannelMessageMutation(subChannelId, currentUserId, messageContent);
      } catch (chatErr) {
        console.warn('Failed to post bill announcement to chat', chatErr);
      }

      triggerHaptic(ImpactStyle.Heavy);
      onRequestsCreated();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to dispatch batch payment requests');
      setStep('review');
    } finally {
      setIsLoading(false);
    }
  };

  const memberTotals = calculateMemberTotals();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-surface border border-border shadow-2xl p-5 sm:p-6 transition-all">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-accent/15 text-accent">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">AI Itemized Bill Splitter</h2>
              <p className="text-xs text-muted">Powered by Gemini 3.5 Flash Vision</p>
            </div>
          </div>
          <button
            onClick={() => {
              triggerHaptic();
              onClose();
            }}
            className="p-2 rounded-full hover:bg-surface-subtle text-muted hover:text-foreground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 my-3 rounded-xl bg-danger-muted text-danger border border-danger/30 text-xs flex flex-col gap-2">
            <span>{errorMsg}</span>
            {step === 'upload' && (
              <button
                onClick={handleManualEntry}
                className="self-start text-[11px] underline font-bold text-accent"
              >
                Or Enter Items Manually →
              </button>
            )}
          </div>
        )}

        {/* Step 1: Upload */}
        {step === 'upload' && (
          <div className="mt-4 space-y-4">
            <div className="border-2 border-dashed border-border rounded-2xl p-6 text-center hover:border-accent transition-colors bg-surface-subtle">
              <input
                type="file"
                id="bill-file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
              />
              <label htmlFor="bill-file" className="cursor-pointer block">
                {filePreview ? (
                  <div className="space-y-3">
                    <img
                      src={filePreview}
                      alt="Bill Preview"
                      className="max-h-48 mx-auto rounded-xl object-contain shadow-md"
                    />
                    <span className="text-xs text-accent font-semibold block">Change Selected Photo</span>
                  </div>
                ) : (
                  <div className="space-y-3 py-4">
                    <div className="w-12 h-12 rounded-full bg-accent/15 text-accent mx-auto flex items-center justify-center">
                      <Camera className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-sm font-semibold text-foreground block">
                        Snap or Upload Restaurant Receipt
                      </span>
                      <span className="text-xs text-muted">
                        Gemini auto-extracts item prices, quantities, and GST/VAT
                      </span>
                    </div>
                  </div>
                )}
              </label>
            </div>

            <div className="space-y-2">
              <button
                onClick={handleScanReceipt}
                disabled={!filePreview || isLoading}
                className="w-full py-3 rounded-xl bg-accent text-white text-xs font-semibold shadow disabled:opacity-50 hover:opacity-95 transition-all flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <Sparkles className="w-4 h-4 animate-spin" /> Analyzing Receipt with Gemini Vision...
                  </>
                ) : (
                  <>
                    <Receipt className="w-4 h-4" /> Scan & Auto-Extract Items
                  </>
                )}
              </button>

              <button
                onClick={handleManualEntry}
                type="button"
                className="w-full py-2.5 rounded-xl border border-border bg-surface-subtle text-foreground text-xs font-medium hover:border-accent transition-all flex items-center justify-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5 text-muted" /> Enter Items Manually Without Photo
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Review & Assign Members to Items */}
        {step === 'review' && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-surface-subtle border border-border">
              <div>
                <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">Restaurant / Note</span>
                <input
                  type="text"
                  value={restaurantName}
                  onChange={(e) => setRestaurantName(e.target.value)}
                  placeholder="Restaurant Name"
                  className="w-full font-bold text-foreground text-xs sm:text-sm bg-transparent border-0 focus:outline-none"
                />
              </div>
              <div className="text-right">
                <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">Grand Total</span>
                <span className="font-extrabold text-foreground text-sm sm:text-base">₹{computedGrandTotal.toFixed(2)}</span>
              </div>
            </div>

            {/* Itemized Lines */}
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase text-muted tracking-wider block">
                  Tap friends who shared each dish:
                </label>
                <button
                  onClick={handleAddItem}
                  className="text-[11px] font-bold text-accent flex items-center gap-1 hover:underline"
                >
                  <Plus className="w-3 h-3" /> Add Item
                </button>
              </div>

              {items.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl border border-border bg-surface-card space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => handleUpdateItem(item.id, { name: e.target.value })}
                      placeholder="Dish name"
                      className="font-semibold text-foreground bg-transparent border-b border-border/40 focus:border-accent outline-none text-xs flex-1"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-muted font-mono">₹</span>
                      <input
                        type="number"
                        value={item.price}
                        onChange={(e) => handleUpdateItem(item.id, { price: parseFloat(e.target.value) || 0 })}
                        className="w-16 font-mono font-bold text-foreground bg-transparent border-b border-border/40 focus:border-accent outline-none text-xs text-right"
                      />
                      <button
                        onClick={() => handleRemoveItem(item.id)}
                        className="p-1 text-muted hover:text-danger ml-1"
                        title="Delete Item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Member Selector Badges */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {members.map((member) => {
                      const isAssigned = item.assignedUserIds.includes(member.id);
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => toggleMemberForItem(item.id, member.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all ${isAssigned
                              ? 'border-accent bg-accent text-white shadow-sm'
                              : 'border-border bg-surface-subtle text-muted hover:text-foreground'
                            }`}
                        >
                          {member.full_name.split(' ')[0]}
                          {isAssigned && ' ✓'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Taxes & Charges */}
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-subtle border border-border text-xs">
              <span className="text-muted font-medium">Extra GST, Service Tax & Tips</span>
              <div className="flex items-center gap-1 font-mono">
                <span>₹</span>
                <input
                  type="number"
                  value={taxesAndCharges}
                  onChange={(e) => setTaxesAndCharges(parseFloat(e.target.value) || 0)}
                  className="w-16 bg-transparent border-b border-border/50 text-right font-bold text-foreground outline-none text-xs"
                />
              </div>
            </div>

            {/* Net Split Summary */}
            <div className="p-3.5 rounded-2xl bg-surface-subtle border border-border space-y-2">
              <span className="text-[11px] font-semibold text-muted uppercase tracking-wider block">
                Calculated Share (incl. GST & Tip):
              </span>
              <div className="grid grid-cols-2 gap-2">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between p-2 rounded-xl bg-surface border border-border text-xs"
                  >
                    <span className="text-muted truncate mr-1">
                      {m.full_name} {m.id === currentUserId ? '(You)' : ''}
                    </span>
                    <span className="font-mono font-bold text-foreground shrink-0">
                      ₹{(memberTotals[m.id] || 0).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Button */}
            <div className="flex gap-2">
              <button
                onClick={() => setStep('upload')}
                className="py-3 px-4 rounded-xl border border-border bg-surface-subtle text-foreground text-xs font-semibold hover:border-accent transition-all"
              >
                Back
              </button>
              <button
                onClick={handleCreateBatchRequests}
                disabled={isLoading || items.length === 0}
                className="flex-1 py-3 rounded-xl bg-accent text-white text-xs font-semibold shadow hover:opacity-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <ArrowRight className="w-4 h-4" />
                Batch Create UPI Requests in Sub-Channel
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Submitting */}
        {step === 'submitting' && (
          <div className="py-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-accent/15 text-accent mx-auto flex items-center justify-center animate-spin">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-foreground">Creating Targeted Payment Requests...</h3>
            <p className="text-xs text-muted">Broadcasting instant notifications to group members</p>
          </div>
        )}
      </div>
    </div>
  );
}
