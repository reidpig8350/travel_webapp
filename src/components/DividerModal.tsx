'use client';

import React, { useState, useEffect } from 'react';
import { X, Check, Trash2, Loader2, Minus, LayoutGrid, AlertCircle } from 'lucide-react';
import { DividerStyle } from '@/types';

interface DividerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: { title: string; subtitle?: string; style: DividerStyle }) => Promise<void>;
  initialData?: {
    id?: string;
    title: string;
    subtitle?: string;
    style?: DividerStyle;
  } | null;
  onDelete?: () => Promise<void>;
}

export default function DividerModal({
  isOpen,
  onClose,
  onSave,
  initialData,
  onDelete,
}: DividerModalProps) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [style, setStyle] = useState<DividerStyle>('line-tag');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      if (initialData) {
        setTitle(initialData.title || '');
        setSubtitle(initialData.subtitle || '');
        setStyle(initialData.style || 'line-tag');
      } else {
        setTitle('');
        setSubtitle('');
        setStyle('line-tag');
      }
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      await onSave({
        title: title.trim(),
        subtitle: subtitle.trim(),
        style,
      });
      onClose();
    } catch (err: any) {
      console.error('儲存分隔線失敗:', err);
      setErrorMessage(err?.message || '儲存失敗，請重試');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    if (!window.confirm('確定要刪除此分隔段落嗎？此操作無法復原。')) return;

    setErrorMessage(null);
    setIsDeleting(true);
    try {
      await onDelete();
      onClose();
    } catch (err: any) {
      console.error('刪除分隔線失敗:', err);
      setErrorMessage(err?.message || '刪除失敗，請重試');
    } finally {
      setIsDeleting(false);
    }
  };

  const isEditing = Boolean(initialData?.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden animate-in zoom-in-95 duration-200">
        {/* 頂部標題列 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700">
              <Minus className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {isEditing ? '編輯分隔段落' : '新增分隔段落'}
              </h3>
              <p className="text-xs text-slate-500">
                設定行程視覺分隔線與段落標題
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 表單內容 */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-800 text-xs flex items-center justify-between gap-2.5 animate-in fade-in">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-medium leading-relaxed">{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-rose-400 hover:text-rose-700 p-0.5 cursor-pointer"
                aria-label="關閉錯誤提示"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 段落名稱 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              段落名稱
            </label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="例如：Day 1 · 漫步巴黎、下午時光（留空為純線條）"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all placeholder:text-slate-400 text-slate-800"
              autoFocus
            />
          </div>

          {/* 副標題 / 備註（選填） */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              副標題 / 日期（選填）
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={e => setSubtitle(e.target.value)}
              placeholder="例如：2026-06-01 · 抵達與辦理入住"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all placeholder:text-slate-400 text-slate-800"
            />
          </div>

          {/* 樣式選擇（純淨幾何線條與文字預覽，無任何 Emoji） */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">
              呈現樣式
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {/* 樣式 1: 帶線標籤 */}
              <button
                type="button"
                onClick={() => setStyle('line-tag')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  style === 'line-tag'
                    ? 'border-sky-500 bg-sky-50/50 ring-2 ring-sky-200 text-sky-900'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="font-bold text-xs mb-2">帶線標籤</div>
                <div className="w-full flex items-center gap-1 py-1">
                  <div className="h-px bg-slate-300 flex-1" />
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-semibold shadow-2xs">
                    標題
                  </span>
                  <div className="h-px bg-slate-300 flex-1" />
                </div>
              </button>

              {/* 樣式 2: 醒目橫條 */}
              <button
                type="button"
                onClick={() => setStyle('banner')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  style === 'banner'
                    ? 'border-sky-500 bg-sky-50/50 ring-2 ring-sky-200 text-sky-900'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="font-bold text-xs mb-2">醒目橫條</div>
                <div className="w-full px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 text-center">
                  段落標題
                </div>
              </button>

              {/* 樣式 3: 純細線 */}
              <button
                type="button"
                onClick={() => setStyle('simple-line')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  style === 'simple-line'
                    ? 'border-sky-500 bg-sky-50/50 ring-2 ring-sky-200 text-sky-900'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="font-bold text-xs mb-2">純細線</div>
                <div className="w-full py-2 flex items-center">
                  <div className="h-px bg-slate-300 w-full" />
                </div>
              </button>
            </div>
          </div>

          {/* 預覽效果 */}
          <div className="pt-2">
            <span className="block text-[11px] font-bold text-slate-400 mb-1.5">
              即時預覽
            </span>
            <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center min-h-[56px]">
              {style === 'line-tag' && (
                <div className="w-full flex items-center gap-2">
                  <div className="flex-1 h-px bg-slate-200" />
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-slate-200 shadow-2xs">
                    <span className="text-xs font-bold text-slate-800">
                      {title.trim() || '未命名段落'}
                    </span>
                    {subtitle.trim() && (
                      <span className="text-[11px] text-slate-600 font-medium border-l border-slate-200 pl-1.5">
                        {subtitle.trim()}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>
              )}

              {style === 'banner' && (
                <div className="w-full px-4 py-2 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      {title.trim() || '未命名段落'}
                    </span>
                    {subtitle.trim() && (
                      <span className="text-[11px] text-slate-600 font-medium">
                        · {subtitle.trim()}
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                </div>
              )}

              {style === 'simple-line' && (
                <div className="w-full flex items-center gap-2">
                  <div className="flex-1 h-px bg-slate-300" />
                  {title.trim() && (
                    <span className="text-[11px] text-slate-600 font-medium px-1">
                      {title.trim()}
                    </span>
                  )}
                  <div className="flex-1 h-px bg-slate-300" />
                </div>
              )}
            </div>
          </div>

          {/* 底部按鈕列 */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-2">
            <div>
              {isEditing && onDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isDeleting || isSubmitting}
                  className="px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>刪除</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting || isDeleting}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-bold transition-colors cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isDeleting}
                className="px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold transition-colors shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                )}
                <span>{isEditing ? '儲存變更' : '新增分隔段落'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
