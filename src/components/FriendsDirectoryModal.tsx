'use client';

import React, { useState, useEffect } from 'react';
import { Profile } from '@/types/database';
import { useTheme } from '@/context/ThemeContext';
import { syncUserFriends, addMemberByCodeMutation, syncUserGroups } from '@/lib/api-sync';
import {
  X,
  Users,
  Copy,
  Check,
  Search,
  ExternalLink,
  Plus,
  ShieldCheck,
  UserPlus,
  Sparkles,
} from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';

interface FriendsDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
}

export function FriendsDirectoryModal({
  isOpen,
  onClose,
  currentUserId,
}: FriendsDirectoryModalProps) {
  const { triggerHaptic } = useTheme();

  const [friends, setFriends] = useState<(Profile & { sharedGroups?: string[] })[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add friend modal state
  const [addOpen, setAddOpen] = useState(false);
  const [targetCode, setTargetCode] = useState('');
  const [targetGroupId, setTargetGroupId] = useState('');
  const [userGroups, setUserGroups] = useState<{ id: string; name: string }[]>([]);
  const [addStatus, setAddStatus] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  useEffect(() => {
    if (!isOpen || !currentUserId) return;
    setIsLoading(true);

    syncUserFriends(currentUserId).then((data) => {
      setFriends(data);
      setIsLoading(false);
    });

    syncUserGroups(currentUserId).then((grps) => {
      setUserGroups(grps.map((g) => ({ id: g.id, name: g.name })));
      if (grps.length > 0) {
        setTargetGroupId(grps[0].id);
      }
    });
  }, [isOpen, currentUserId]);

  if (!isOpen) return null;

  const handleCopy = (text: string, id: string) => {
    triggerHaptic(ImpactStyle.Light);
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleAddFriendToGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetCode.trim() || !targetGroupId) return;
    triggerHaptic(ImpactStyle.Medium);
    setIsAdding(true);
    setAddStatus(null);

    try {
      const res = await addMemberByCodeMutation(targetGroupId, targetCode.trim(), currentUserId);
      if (res.success) {
        setAddStatus(res.message || 'Friend added successfully!');
        triggerHaptic(ImpactStyle.Heavy);
        setTimeout(() => {
          setAddOpen(false);
          setTargetCode('');
          setAddStatus(null);
          // Refresh friends list
          syncUserFriends(currentUserId).then(setFriends);
        }, 1200);
      } else {
        setAddStatus(`Error: ${res.error}`);
        triggerHaptic(ImpactStyle.Heavy);
      }
    } catch (err: any) {
      setAddStatus(err.message || 'Failed to add friend');
    } finally {
      setIsAdding(false);
    }
  };

  const filteredFriends = friends.filter((f) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      f.full_name?.toLowerCase().includes(q) ||
      f.profile_code?.toLowerCase().includes(q) ||
      f.primary_upi_id?.toLowerCase().includes(q) ||
      f.email?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-surface border border-border shadow-2xl p-5 sm:p-6 transition-all flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-accent/15 text-accent flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-foreground">Friends & UPI Directory</h2>
              <p className="text-xs text-muted font-medium">All contacts from your groups with Profile Codes & UPI IDs</p>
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

        {/* Search Bar & Add Button */}
        <div className="py-3.5 flex items-center gap-2 shrink-0">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, code, or UPI ID..."
              className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-surface-subtle border border-border text-sm text-foreground focus:outline-none focus:border-accent font-medium placeholder:text-muted"
            />
          </div>
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              setAddOpen(true);
            }}
            className="px-3 py-2.5 rounded-2xl bg-accent text-white text-xs font-bold shadow hover:opacity-95 flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Friend</span>
          </button>
        </div>

        {/* Add Friend Modal Sheet */}
        {addOpen && (
          <form
            onSubmit={handleAddFriendToGroup}
            className="mb-4 p-4 rounded-2xl bg-surface-elevated border border-accent/30 space-y-3 animate-fade-in"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-accent uppercase tracking-wider">
                Add Friend by Profile Code / Email
              </span>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">
                Friend&apos;s Profile Code, Gmail, or Username:
              </label>
              <input
                type="text"
                value={targetCode}
                onChange={(e) => setTargetCode(e.target.value)}
                placeholder="e.g. PRN-0D3A or user@gmail.com"
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-border text-sm font-mono text-foreground focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">
                Select Group to Add into:
              </label>
              <select
                value={targetGroupId}
                onChange={(e) => setTargetGroupId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-border text-sm text-foreground focus:outline-none focus:border-accent"
              >
                {userGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            {addStatus && (
              <p
                className={`text-xs font-medium ${
                  addStatus.startsWith('Error') ? 'text-danger' : 'text-emerald-500'
                }`}
              >
                {addStatus}
              </p>
            )}

            <button
              type="submit"
              disabled={isAdding}
              className="w-full py-2.5 rounded-xl bg-accent text-white text-xs font-bold shadow hover:opacity-95 disabled:opacity-50"
            >
              {isAdding ? 'Adding Friend...' : 'Confirm & Add to Group'}
            </button>
          </form>
        )}

        {/* Friends Cards Scroll Area */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {isLoading ? (
            <div className="py-12 text-center text-muted text-sm font-medium">
              Loading your group friends...
            </div>
          ) : filteredFriends.length === 0 ? (
            <div className="py-12 text-center text-muted space-y-2">
              <Users className="w-10 h-10 mx-auto text-muted opacity-50" />
              <p className="text-sm font-bold text-foreground">No friends found</p>
              <p className="text-xs text-muted max-w-xs mx-auto">
                {searchQuery
                  ? 'No friend matches that search.'
                  : 'Add friends to your groups using their Profile Code or Gmail, and they will appear in this directory!'}
              </p>
            </div>
          ) : (
            filteredFriends.map((friend) => (
              <div
                key={friend.id}
                className="p-4 rounded-2xl bg-surface-subtle border border-border hover:border-accent/30 transition-all flex flex-col gap-2.5 shadow-sm"
              >
                {/* Top Row: Avatar & Name */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-accent/20 to-purple-500/20 text-accent font-black text-base flex items-center justify-center border border-border">
                      {friend.full_name?.charAt(0).toUpperCase() || 'F'}
                    </div>
                    <div>
                      <h3 className="font-extrabold text-foreground text-sm sm:text-base">
                        {friend.full_name}
                      </h3>
                      {friend.email && (
                        <p className="text-xs text-muted truncate max-w-[200px]">{friend.email}</p>
                      )}
                    </div>
                  </div>

                  {/* Shared Groups Pills */}
                  {friend.sharedGroups && friend.sharedGroups.length > 0 && (
                    <div className="flex flex-wrap gap-1 justify-end max-w-[120px]">
                      {friend.sharedGroups.slice(0, 2).map((grpName, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-accent/10 text-accent font-semibold truncate"
                        >
                          {grpName}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Details Pills: Profile Code & UPI ID */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-border/50">
                  {/* Profile Code Pill */}
                  <div className="flex items-center justify-between p-2 rounded-xl bg-surface border border-border text-xs">
                    <div className="truncate mr-1">
                      <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">
                        Profile Code
                      </span>
                      <span className="font-mono font-bold text-foreground text-xs sm:text-sm">
                        {friend.profile_code || 'Not set'}
                      </span>
                    </div>
                    {friend.profile_code && (
                      <button
                        onClick={() => handleCopy(friend.profile_code, `code_${friend.id}`)}
                        title="Copy Profile Code"
                        className="p-1.5 rounded-lg hover:bg-surface-subtle text-muted hover:text-foreground active:scale-90 transition-transform"
                      >
                        {copiedId === `code_${friend.id}` ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>

                  {/* Primary UPI ID Pill */}
                  <div className="flex items-center justify-between p-2 rounded-xl bg-surface border border-border text-xs">
                    <div className="truncate mr-1">
                      <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">
                        UPI ID
                      </span>
                      <span className="font-mono font-bold text-foreground text-xs sm:text-sm truncate block">
                        {friend.primary_upi_id || 'Not linked'}
                      </span>
                    </div>
                    {friend.primary_upi_id && (
                      <button
                        onClick={() => handleCopy(friend.primary_upi_id, `upi_${friend.id}`)}
                        title="Copy UPI ID"
                        className="p-1.5 rounded-lg hover:bg-surface-subtle text-muted hover:text-foreground active:scale-90 transition-transform"
                      >
                        {copiedId === `upi_${friend.id}` ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

