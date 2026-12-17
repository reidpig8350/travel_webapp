'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Save,
  MapPin,
  Search,
  Calendar,
  Clock,
  Tag,
  FileText,
  Trash2,
  Loader2,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { ItineraryItem } from '@/types';
import { useToast } from '@/context/ToastContext';

interface EditItineraryModalProps {
  spot: ItineraryItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: ItineraryItem, diff?: Partial<ItineraryItem>) => Promise<void>;
  onDelete?: (spot: ItineraryItem) => Promise<void>;
}

export default function EditItineraryModal({
  spot,
  isOpen,
  onClose,
  onSave,
  onDelete,
}: EditItineraryModalProps) {
  const [formData, setFormData] = useState<ItineraryItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSearchingCoord, setIsSearchingCoord] = useState(false);
  const [isParsingUrl, setIsParsingUrl] = useState(false);
  const [urlStatus, setUrlStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    if (spot) {
      setFormData({ ...spot });
      setUrlStatus(null);
      setErrorMessage(null);
    }
  }, [spot, isOpen]);

  if (!isOpen || !formData) return null;

  const handleChange = (field: keyof ItineraryItem, value: any) => {
    setFormData(prev => (prev ? { ...prev, [field]: value } : null));
  };

  const parseAndApplyUrl = async (text: string) => {
    setIsParsingUrl(true);
    setUrlStatus(null);
    try {
      const res = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.lat !== undefined && data.lng !== undefined) {
        setFormData(prev =>
          prev
            ? {
                ...prev,
                lat: data.lat,
                lng: data.lng,
                spot_name: data.spotName || prev.spot_name,
                country: data.country || prev.country,
                city: data.city || prev.city,
              }
            : null
        );
        setUrlStatus({
          type: 'success',
          message: `✨ 已由 Google Maps 解析：${data.spotName || '景點'} (${data.lat.toFixed(4)}, ${data.lng.toFixed(4)})`,
        });
      } else {
        setUrlStatus({
          type: 'error',
          message: data.error || '無法從此連結解析出座標',
        });
      }
    } catch {
      setUrlStatus({
        type: 'error',
        message: '解析連結時發生錯誤',
      });
    } finally {
      setIsParsingUrl(false);
    }
  };

  const handleSearchCoordinates = async () => {
    if (!formData.spot_name) return;
    setIsSearchingCoord(true);
    try {
      const query = formData.city ? `${formData.city} ${formData.spot_name}` : formData.spot_name;
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.lat && data.lng) {
          setFormData(prev =>
            prev
              ? {
                  ...prev,
                  lat: data.lat,
                  lng: data.lng,
                  country: data.country || prev.country,
                  city: data.city || prev.city,
                }
              : null
          );
          toast.success(`已自動定位經緯度：${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}`);
        } else {
          toast.warning('未能找到該景點精確座標，可手動輸入');
        }
      }
    } catch {
      toast.error('查詢座標失敗，請檢查網路連線');
    } finally {
      setIsSearchingCoord(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData || !spot) return;
    setErrorMessage(null);
    setIsSaving(true);
    try {
      // 計算差分欄位，只送出真正被編輯的資料以避免多人並發覆蓋
      const diff: Partial<ItineraryItem> = {};
      (Object.keys(formData) as Array<keyof ItineraryItem>).forEach(key => {
        if (formData[key] !== spot[key]) {
          diff[key] = formData[key] as any;
        }
      });

      await onSave(formData, diff);
      onClose();
    } catch (err: any) {
      setErrorMessage(`儲存失敗: ${err.message || '請稍後重試'}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs cursor-pointer"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="relative w-full max-w-lg bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col font-sans cursor-default"
      >
        {/* 頂部標題 */}
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200">
          <div className="flex items-center gap-2">
            <span className="text-xl">✏️</span>
            <div>
              <h3 className="font-bold text-slate-800 text-base">編輯行程詳細資訊</h3>
              <p className="text-xs text-slate-500">可直接貼上 Google Maps 分享連結自動更新座標</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 表單內容 */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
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

          {/* 景點名稱與門票狀態 (2:1 寬度比) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                景點 / 活動名稱 *
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={formData.spot_name}
                  onChange={e => {
                    const val = e.target.value;
                    handleChange('spot_name', val);
                    if (
                      /(?:goo\.gl\/maps|maps\.app\.goo\.gl|google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(
                        val
                      )
                    ) {
                      parseAndApplyUrl(val);
                    }
                  }}
                  onPaste={e => {
                    const pasted = e.clipboardData.getData('text');
                    if (
                      /(?:goo\.gl\/maps|maps\.app\.goo\.gl|google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(
                        pasted
                      )
                    ) {
                      e.preventDefault();
                      parseAndApplyUrl(pasted);
                    }
                  }}
                  className="w-full px-3 py-2 pr-9 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 font-medium"
                  placeholder="例：米拉貝爾宮花園，或貼上 Google Maps 連結"
                />
                {isParsingUrl && (
                  <div className="absolute right-3 top-2.5">
                    <Loader2 className="w-4 h-4 animate-spin text-sky-500" />
                  </div>
                )}
              </div>
              {urlStatus && (
                <p
                  className={`text-[11px] font-medium flex items-center gap-1 mt-1 ${
                    urlStatus.type === 'success' ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {urlStatus.type === 'success' && <Sparkles className="w-3 h-3 shrink-0" />}
                  {urlStatus.message}
                </p>
              )}
            </div>
            <div className="sm:col-span-1">
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-gray-400" /> 門票狀態
              </label>
              <select
                value={formData.ticket_status}
                onChange={e => handleChange('ticket_status', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
              >
                <option value="免門票">免門票</option>
                <option value="已購票">已購票</option>
                <option value="需預約">需預約</option>
                <option value="現場購票">現場購票</option>
              </select>
            </div>
          </div>

          {/* 日期與時間 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-sky-500" /> 日期 (YYYY-MM-DD)
              </label>
              <input
                type="date"
                value={formData.date}
                onChange={e => handleChange('date', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-sky-500" /> 時間 (HH:mm)
              </label>
              <input
                type="time"
                value={formData.time}
                onChange={e => handleChange('time', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {/* 經度與緯度 (可一鍵自動查詢，並整合已探索勾選) */}
          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-sky-500" /> 地圖經緯度座標
              </label>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-700 select-none hover:text-sky-600 transition-colors">
                  <input
                    type="checkbox"
                    checked={!!formData.completed}
                    onChange={e => handleChange('completed', e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                  />
                  <span>已探索</span>
                </label>
                <button
                  type="button"
                  onClick={handleSearchCoordinates}
                  disabled={isSearchingCoord}
                  className="text-[11px] px-2.5 py-1 bg-white hover:bg-sky-50 rounded-lg text-sky-700 border border-sky-200 font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
                >
                  <Search className="w-3 h-3" />
                  {isSearchingCoord ? '查詢中...' : '依景點自動定位'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="any"
                value={formData.lat}
                onChange={e => handleChange('lat', parseFloat(e.target.value) || 0)}
                placeholder="緯度 (lat)"
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
              />
              <input
                type="number"
                step="any"
                value={formData.lng}
                onChange={e => handleChange('lng', parseFloat(e.target.value) || 0)}
                placeholder="經度 (lng)"
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
              />
            </div>
          </div>

          {/* 詳細備註 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-gray-400" /> 詳細備註、預約號、提醒事項
            </label>
            <textarea
              rows={3}
              value={formData.notes}
              onChange={e => handleChange('notes', e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              placeholder="例：預約編號 #FR-1234，需提早 15 分鐘在北門集合..."
            />
          </div>

          {/* 送出、取消與刪除按鈕 */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <div>
              {onDelete && (
                <button
                  type="button"
                  disabled={isDeleting || isSaving}
                  onClick={async () => {
                    if (window.confirm(`確定要刪除「${formData.spot_name}」嗎？此操作無法復原。`)) {
                      setErrorMessage(null);
                      setIsDeleting(true);
                      try {
                        await onDelete(formData);
                        onClose();
                      } catch (err: any) {
                        setErrorMessage(`刪除失敗: ${err.message || '請稍後重試'}`);
                      } finally {
                        setIsDeleting(false);
                      }
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white border border-rose-300 text-rose-600 hover:bg-rose-50 hover:border-rose-400 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors shadow-2xs"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{isDeleting ? '刪除中...' : '刪除'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 active:scale-95 text-white text-sm font-bold shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {isSaving ? '儲存中...' : '儲存變更'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
