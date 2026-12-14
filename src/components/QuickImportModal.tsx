'use client';

import React, { useState } from 'react';
import {
  X,
  ClipboardPaste,
  Link2,
  FileUp,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Loader2,
  MapPin,
} from 'lucide-react';
import { ColumnMapping } from '@/lib/importers/types';

interface QuickImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTrip: string;
  currentTripId: string | null;
  onImportSuccess: () => Promise<void>;
}

export default function QuickImportModal({
  isOpen,
  onClose,
  currentTrip,
  currentTripId,
  onImportSuccess,
}: QuickImportModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [tab, setTab] = useState<'clipboard' | 'sheet' | 'file'>('clipboard');
  const [clipboardText, setClipboardText] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // 步驟二解析結果
  const [headers, setHeaders] = useState<string[]>([]);
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [allRows, setAllRows] = useState<string[][]>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [autoGeocode, setAutoGeocode] = useState(true);

  if (!isOpen) return null;

  const handleReset = () => {
    setStep(1);
    setClipboardText('');
    setSheetUrl('');
    setErrorMessage('');
    setSuccessMessage('');
    setHeaders([]);
    setPreviewRows([]);
    setAllRows([]);
    setTotalRows(0);
    setMapping({});
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  // 第一步：分析資料
  const handleInspect = async () => {
    setErrorMessage('');
    setIsAnalyzing(true);
    try {
      const payload =
        tab === 'sheet'
          ? { type: 'public_sheet', url: sheetUrl }
          : { type: 'tsv', text: clipboardText };

      const res = await fetch('/api/import/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '解析失敗');

      setHeaders(data.headers);
      setPreviewRows(data.previewRows);
      setAllRows(data.rows || []);
      setTotalRows(data.totalRows);
      setMapping(data.suggestedMapping || {});

      setStep(2);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '解析發生錯誤');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // 第二步：送出匯入
  const handleExecuteImport = async () => {
    if (!currentTripId) {
      setErrorMessage('無效的旅行 ID，請先建立或選取旅行');
      return;
    }

    setErrorMessage('');
    setIsImporting(true);
    try {
      const res = await fetch('/api/import/tabular', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tripId: currentTripId,
          rows: allRows,
          mapping,
          autoGeocode,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '匯入失敗');

      setSuccessMessage(`🎉 成功匯入 ${data.importedCount} 筆行程至「${currentTrip}」！`);
      await onImportSuccess();

      setTimeout(() => {
        handleClose();
      }, 1500);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '匯入發生錯誤');
    } finally {
      setIsImporting(false);
    }
  };

  const updateMappingField = (field: keyof ColumnMapping, colIdxStr: string) => {
    const colIdx = colIdxStr === '' ? undefined : parseInt(colIdxStr, 10);
    setMapping(prev => ({
      ...prev,
      [field]: colIdx,
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-slate-50/50">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl">⚡️</span>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">匯入行程</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-xs font-semibold truncate max-w-[180px]">
                {currentTrip}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              直接貼上 Excel 複製內容或公開 Google Sheet 網址，免去授權快速匯入
            </p>
          </div>
          <button
            onClick={handleClose}
            aria-label="關閉"
            className="p-1.5 rounded-full hover:bg-slate-200/70 text-slate-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body 內容區 */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200/70 text-rose-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/70 text-emerald-800 text-xs flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="font-semibold">{successMessage}</div>
            </div>
          )}

          {step === 1 ? (
            /* STEP 1: 選擇來源並輸入 */
            <div className="space-y-4">
              {/* 分頁 Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100/80 rounded-2xl text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setTab('clipboard')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl transition-all ${
                    tab === 'clipboard'
                      ? 'bg-white text-slate-900 font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ClipboardPaste className="w-4 h-4 text-sky-600" />
                  <span>貼上欄位 (TSV)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('sheet')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl transition-all ${
                    tab === 'sheet'
                      ? 'bg-white text-slate-900 font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Link2 className="w-4 h-4 text-emerald-600" />
                  <span>公開 Sheet 網址</span>
                </button>
                <button
                  type="button"
                  disabled
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-slate-400 cursor-not-allowed opacity-60"
                  title="保留擴充介面，即將推出"
                >
                  <FileUp className="w-4 h-4" />
                  <span>上傳檔案 (即將推出)</span>
                </button>
              </div>

              {/* Tab 1: 剪貼簿貼上 */}
              {tab === 'clipboard' && (
                <div className="space-y-3">
                  <textarea
                    rows={10}
                    value={clipboardText}
                    onChange={e => setClipboardText(e.target.value)}
                    placeholder="在此直接貼上 Excel 或 Google Sheet 複製的行程欄位（包含表頭）..."
                    className="w-full rounded-2xl border border-slate-200 p-3.5 text-xs font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400 transition-all resize-y"
                  />
                </div>
              )}

              {/* Tab 2: 公開 Google Sheet 網址 */}
              {tab === 'sheet' && (
                <div className="space-y-3">
                  <div className="text-xs text-slate-600 leading-relaxed bg-emerald-50/60 p-3 rounded-2xl border border-emerald-100 space-y-1">
                    <p className="font-semibold text-emerald-900">免登入與授權快速抓取：</p>
                    <p>
                      請先在 Google Sheet 右上角點選<strong>「共用」</strong>，將存取權設為
                      <strong>「知道連結的任何人均可檢視」</strong>，然後貼上該試算表網址。
                    </p>
                  </div>
                  <input
                    type="url"
                    value={sheetUrl}
                    onChange={e => setSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/.../edit#gid=0"
                    className="w-full rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400 transition-all"
                  />
                </div>
              )}
            </div>
          ) : (
            /* STEP 2: 欄位智慧對齊與預覽 */
            <div className="space-y-4">
              {/* 偵測到的欄位回饋卡片 */}
              {(() => {
                const detectedFields: { label: string; header: string }[] = [];
                if (mapping.spotNameCol !== undefined && headers[mapping.spotNameCol]) {
                  detectedFields.push({ label: '景點名稱', header: headers[mapping.spotNameCol] });
                }
                if (mapping.mapUrlCol !== undefined && headers[mapping.mapUrlCol]) {
                  detectedFields.push({ label: 'Google Maps 連結', header: headers[mapping.mapUrlCol] });
                }
                if (mapping.dateCol !== undefined && headers[mapping.dateCol]) {
                  detectedFields.push({ label: '日期', header: headers[mapping.dateCol] });
                }
                if (mapping.timeCol !== undefined && headers[mapping.timeCol]) {
                  detectedFields.push({ label: '時間', header: headers[mapping.timeCol] });
                }
                if (mapping.notesCol !== undefined && headers[mapping.notesCol]) {
                  detectedFields.push({ label: '備註', header: headers[mapping.notesCol] });
                }
                if (mapping.categoryCol !== undefined && headers[mapping.categoryCol]) {
                  detectedFields.push({ label: '分類', header: headers[mapping.categoryCol] });
                }
                if (mapping.costEstimateCol !== undefined && headers[mapping.costEstimateCol]) {
                  detectedFields.push({ label: '預估費用', header: headers[mapping.costEstimateCol] });
                }
                if (mapping.ticketStatusCol !== undefined && headers[mapping.ticketStatusCol]) {
                  detectedFields.push({ label: '門票狀態', header: headers[mapping.ticketStatusCol] });
                }

                return (
                  <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs text-sky-900 font-bold">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        成功讀取 {totalRows} 筆行程（共 {headers.length} 個欄位）
                      </span>
                      <span className="text-[11px] text-sky-700 font-normal">已自動對齊欄位</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs pt-0.5">
                      <span className="text-[11px] text-slate-500 font-medium">已偵測到：</span>
                      {detectedFields.length > 0 ? (
                        detectedFields.map((f, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-sky-200 text-sky-800 text-[11px] font-medium shadow-2xs"
                          >
                            <span className="font-semibold">{f.label}</span>
                            <span className="text-sky-500 text-[10px]">「{f.header}」</span>
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
                          尚未自動識別出標準欄位，請在下方手動選擇對應欄位
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* 欄位配對表單 */}
              <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3 bg-slate-50/50">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>欄位對齊設定（可依需求微調）</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  {/* 景點名稱 (必填) */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      景點 / 地點名稱 <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={mapping.spotNameCol ?? ''}
                      onChange={e => updateMappingField('spotNameCol', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-sky-400"
                    >
                      <option value="">-- 未選擇 --</option>
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          第 {i + 1} 欄：{h}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 📍 Google Maps 連結 */}
                  <div>
                    <label className="block text-[11px] font-bold text-sky-800 mb-1 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-sky-600" />
                      <span>Google Maps 連結</span>
                    </label>
                    <select
                      value={mapping.mapUrlCol ?? ''}
                      onChange={e => updateMappingField('mapUrlCol', e.target.value)}
                      className="w-full rounded-xl border border-sky-200 bg-sky-50/40 px-2 py-1.5 text-xs focus:ring-2 focus:ring-sky-400"
                    >
                      <option value="">-- 未選擇 --</option>
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          第 {i + 1} 欄：{h}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 日期 */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">日期欄位</label>
                    <select
                      value={mapping.dateCol ?? ''}
                      onChange={e => updateMappingField('dateCol', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-sky-400"
                    >
                      <option value="">-- 未選擇 --</option>
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          第 {i + 1} 欄：{h}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 時間 */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">時間欄位</label>
                    <select
                      value={mapping.timeCol ?? ''}
                      onChange={e => updateMappingField('timeCol', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-sky-400"
                    >
                      <option value="">-- 未選擇 (預設全天) --</option>
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          第 {i + 1} 欄：{h}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 備註說明 */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">備註說明</label>
                    <select
                      value={mapping.notesCol ?? ''}
                      onChange={e => updateMappingField('notesCol', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-sky-400"
                    >
                      <option value="">-- 未選擇 --</option>
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          第 {i + 1} 欄：{h}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 類別 */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">分類類別</label>
                    <select
                      value={mapping.categoryCol ?? ''}
                      onChange={e => updateMappingField('categoryCol', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-sky-400"
                    >
                      <option value="">-- 預設 (景點) --</option>
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          第 {i + 1} 欄：{h}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 預估費用 */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">預估費用</label>
                    <select
                      value={mapping.costEstimateCol ?? ''}
                      onChange={e => updateMappingField('costEstimateCol', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-sky-400"
                    >
                      <option value="">-- 未選擇 --</option>
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          第 {i + 1} 欄：{h}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 門票狀態 */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">門票狀態</label>
                    <select
                      value={mapping.ticketStatusCol ?? ''}
                      onChange={e => updateMappingField('ticketStatusCol', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-sky-400"
                    >
                      <option value="">-- 預設 (免門票) --</option>
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          第 {i + 1} 欄：{h}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* 即時預覽表格 (前 3 筆) */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  資料對齊預覽 (前 3 筆)
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/80 text-slate-700 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">日期</th>
                        <th className="py-2 px-3">時間</th>
                        <th className="py-2 px-3">景點名稱</th>
                        <th className="py-2 px-3">Google Maps 連結</th>
                        <th className="py-2 px-3">備註</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewRows.slice(0, 3).map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-slate-800 whitespace-nowrap">
                            {mapping.dateCol !== undefined ? row[mapping.dateCol] || '-' : '-'}
                          </td>
                          <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                            {mapping.timeCol !== undefined ? row[mapping.timeCol] || '-' : '-'}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {mapping.spotNameCol !== undefined ? row[mapping.spotNameCol] || '-' : '-'}
                          </td>
                          <td className="py-2 px-3 text-sky-600 max-w-[170px] truncate font-mono text-[11px]">
                            {mapping.mapUrlCol !== undefined && row[mapping.mapUrlCol] ? (
                              <span className="inline-flex items-center gap-1 bg-sky-50 text-sky-700 px-1.5 py-0.5 rounded border border-sky-200">
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span className="truncate">{row[mapping.mapUrlCol]}</span>
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="py-2 px-3 text-slate-500 max-w-[160px] truncate">
                            {mapping.notesCol !== undefined ? row[mapping.notesCol] || '-' : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 自動補齊座標開關 */}
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
                <input
                  type="checkbox"
                  checked={autoGeocode}
                  onChange={e => setAutoGeocode(e.target.checked)}
                  className="rounded text-sky-600 focus:ring-sky-400"
                />
                <MapPin className="w-4 h-4 text-sky-600" />
                <span>自動從 Google Maps 網址精確萃取經緯度座標，或依景點名自動反查地圖定位 (強烈推薦)</span>
              </label>
            </div>
          )}
        </div>

        {/* Footer 操作列 */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between shrink-0">
          {step === 1 ? (
            <div className="flex items-center justify-end w-full gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-200/70 transition-colors"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isAnalyzing || (tab === 'clipboard' ? !clipboardText.trim() : !sheetUrl.trim())}
                onClick={handleInspect}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-all shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>正在讀取行程...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>匯入行程</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-200/70 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>上一步</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-200/70 transition-colors"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={isImporting || (mapping.spotNameCol === undefined && mapping.mapUrlCol === undefined)}
                  onClick={handleExecuteImport}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-all shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>正在匯入至 {currentTrip}...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>確認匯入至「{currentTrip}」</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
