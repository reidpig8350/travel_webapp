'use client';

import React, { useState, useEffect } from 'react';
import { X, Users, UserPlus, Trash2, Crown, ShieldCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { TripMember } from '@/lib/trips';

interface TripMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTrip: string;
  currentTripId: string | null;
  onMembersUpdated?: () => void;
}

export default function TripMembersModal({
  isOpen,
  onClose,
  currentTrip,
  currentTripId,
  onMembersUpdated,
}: TripMembersModalProps) {
  const [members, setMembers] = useState<TripMember[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchMembers = async () => {
    if (!currentTripId) return;
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/trips/${encodeURIComponent(currentTripId)}/members`);
      if (res.ok) {
        const data = await res.json();
        setMembers(data.members || []);
        setIsOwner(Boolean(data.isOwner));
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorMsg(err.error || '無法載入成員名單');
      }
    } catch {
      setErrorMsg('無法連接伺服器');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && currentTripId) {
      setInviteEmail('');
      setErrorMsg('');
      setSuccessMsg('');
      fetchMembers();
    }
  }, [isOpen, currentTripId]);

  if (!isOpen) return null;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTripId) return;
    const email = inviteEmail.trim().toLowerCase();
    if (!email) return;

    setIsInviting(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await fetch(`/api/trips/${encodeURIComponent(currentTripId)}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || '邀請失敗');
      } else {
        setSuccessMsg(`已成功邀請 ${email}！對方登入後即可協同編輯。`);
        setInviteEmail('');
        setMembers(data.members || []);
        onMembersUpdated?.();
      }
    } catch {
      setErrorMsg('送出邀請時發生錯誤');
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemove = async (email: string) => {
    if (!currentTripId) return;
    const isSelf = !isOwner;
    const confirmText = isSelf
      ? '確定要退出此旅程的共同編輯嗎？'
      : `確定要移除成員 ${email} 嗎？`;

    if (!window.confirm(confirmText)) return;

    setRemovingEmail(email);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await fetch(`/api/trips/${encodeURIComponent(currentTripId)}/members`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || '移除成員失敗');
      } else {
        setSuccessMsg(isSelf ? '已退出旅程' : `已移除成員 ${email}`);
        setMembers(data.members || []);
        onMembersUpdated?.();
        if (isSelf) {
          setTimeout(() => {
            onClose();
            window.location.reload();
          }, 1000);
        }
      }
    } catch {
      setErrorMsg('執行操作時發生錯誤');
    } finally {
      setRemovingEmail(null);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Modal 頂部 Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shadow-xs">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">旅伴共編管理</h2>
              <p className="text-xs text-slate-500 truncate max-w-[240px]">
                旅程：{currentTrip}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal 內容區 */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* 邀請表單 */}
          <form onSubmit={handleInvite} className="space-y-2">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-indigo-600" />
              <span>邀請新旅伴（Google Email）</span>
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={e => setInviteEmail(e.target.value)}
                placeholder="例如 companion@gmail.com"
                className="flex-1 px-3 py-2 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:bg-white transition-all text-slate-800 placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={isInviting || !inviteEmail.trim()}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white shadow-xs transition-all shrink-0 cursor-pointer"
              >
                {isInviting ? '邀請中...' : '邀請'}
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              對方使用該 Google 帳號登入後，即可在旅程清單中看到此行程並共同編輯。
            </p>
          </form>

          {/* 狀態訊息提示 */}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* 成員清單 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                目前成員 ({members.length})
              </span>
              <span className="text-[11px] text-slate-400">
                {isOwner ? '你是建立者 (擁有者)' : '你是共同編輯者'}
              </span>
            </div>

            {isLoading ? (
              <div className="py-8 text-center text-xs text-slate-400 animate-pulse">
                載入成員名單中...
              </div>
            ) : members.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                目前尚無其他成員
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto divide-y divide-slate-100">
                {members.map(member => {
                  const isMemberOwner = member.role === 'owner';
                  const isRemoving = removingEmail === member.email;

                  return (
                    <div
                      key={member.email}
                      className="pt-2 first:pt-0 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {member.picture ? (
                          <img
                            src={member.picture}
                            alt={member.name || member.email}
                            className="w-7 h-7 rounded-full border border-slate-200 object-cover shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center justify-center shrink-0">
                            {(member.name || member.email).charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 truncate flex items-center gap-1.5">
                            <span className="truncate">{member.name || member.email.split('@')[0]}</span>
                            {isMemberOwner ? (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <Crown className="w-2.5 h-2.5 text-amber-500" />
                                擁有者
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <ShieldCheck className="w-2.5 h-2.5 text-indigo-500" />
                                編輯者
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {member.email}
                          </div>
                        </div>
                      </div>

                      {/* 移除或退出按鈕 */}
                      {!isMemberOwner && (isOwner || !isOwner) && (
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() => handleRemove(member.email)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                          title={isOwner ? '移除此成員' : '退出旅程'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Modal 底部按鈕 */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
          >
            關閉
          </button>
        </div>
      </div>
    </div>
  );
}
