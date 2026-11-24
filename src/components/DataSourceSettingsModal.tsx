'use client';

import { useEffect, useRef, useState } from 'react';
import { X, Database, FileSpreadsheet, ExternalLink } from 'lucide-react';

type TripEntry = { id: string; name: string; dataSourceType: 'app_db' | 'google_sheet'; spreadsheetUrl?: string | null };
type Props = {
  isOpen: boolean;
  onClose: () => void;
  needsOnboarding: boolean;
  currentTrip: string;
  currentTripId: string | null;
  trips: TripEntry[];
  onCreated: (trip: string) => Promise<void>;
};

export default function DataSourceSettingsModal({ isOpen, onClose, needsOnboarding, currentTrip, currentTripId, trips, onCreated }: Props) {
  const [name, setName] = useState('');
  const [source, setSource] = useState<'app_db' | 'google_sheet'>('app_db');
  const [sheetMode, setSheetMode] = useState<'create' | 'connect'>('create');
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [itineraryTab, setItineraryTab] = useState('');
  const [expensesTab, setExpensesTab] = useState('');
  const [grantId, setGrantId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [exportUrl, setExportUrl] = useState('');
  const [overwrite, setOverwrite] = useState(false);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!isOpen) { wasOpen.current = false; return; }
    if (wasOpen.current) return;
    wasOpen.current = true;
    const selected = trips.find(trip => trip.id === currentTripId);
    const returningFromOAuth = new URLSearchParams(window.location.search).get('sheets') === 'connected';
    queueMicrotask(() => setSource(returningFromOAuth ? 'google_sheet' : selected?.dataSourceType || 'app_db'));
    fetch('/api/data-sources').then(response => response.json()).then(data => setGrantId(data.grantId || null)).catch(() => {});
    if (new URLSearchParams(window.location.search).has('sheets')) {
      const result = new URLSearchParams(window.location.search).get('sheets');
      queueMicrotask(() => setMessage(result === 'connected' ? 'Google Sheets 授權完成，現在可以建立或匯入旅行。' : 'Google Sheets 授權失敗，請重試。'));
      window.history.replaceState({}, '', '/');
    }
  }, [isOpen, currentTripId, trips]);

  if (!isOpen) return null;

  async function request(url: string, body: object, created = false) {
    setBusy(true);
    setMessage('');
    setExportUrl('');
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '操作失敗');
      if (created) {
        await onCreated(data.name);
      } else if (data.spreadsheetUrl) {
        setExportUrl(data.spreadsheetUrl);
        setMessage(`已匯出 ${data.exported.itinerary} 筆行程、${data.exported.expenses} 筆記帳。`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '操作失敗');
    } finally {
      setBusy(false);
    }
  }

  async function switchSource() {
    if (!active) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/trips/${active.id}/data-source`, { method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataSourceType: source, sheetMode, ...sheetInput }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '切換失敗');
      await onCreated(active.name);
    } catch (error) { setMessage(error instanceof Error ? error.message : '切換失敗'); }
    finally { setBusy(false); }
  }

  const sheetInput = { grantId, spreadsheetId, itineraryTab, expensesTab };
  const inputClass = 'w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900';
  const active = trips.find(trip => trip.id === currentTripId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl p-5 space-y-5">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-lg font-bold text-slate-900">旅行與資料來源</h2>
            <p className="text-xs text-slate-500">每趟旅行可選 App 內建資料庫或自己的 Google Sheet</p>
          </div>
          {!needsOnboarding && <button onClick={onClose} aria-label="關閉" className="p-2"><X className="w-5 h-5" /></button>}
        </div>

        {needsOnboarding && <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">建立第一趟旅行，選擇資料存放位置後即可開始使用。</p>}
        {active && <p className="text-xs text-slate-600">目前旅行：{currentTrip} · {active.dataSourceType === 'app_db' ? 'App 內建資料庫' : '我的 Google Sheet'}</p>}
        {active?.spreadsheetUrl && <a href={active.spreadsheetUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-sky-700 underline">開啟目前旅行的試算表 <ExternalLink className="w-3.5 h-3.5" /></a>}

        <section className="space-y-3 border-t border-slate-100 pt-4">
          <h3 className="font-bold text-sm">建立旅行</h3>
          <input className={inputClass} placeholder="旅行名稱" value={name} onChange={event => setName(event.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setSource('app_db')} className={`rounded-xl border p-3 text-left text-sm ${source === 'app_db' ? 'border-sky-500 bg-sky-50' : 'border-slate-200'}`}><Database className="w-4 h-4 inline mr-1" />App 內建資料庫</button>
            <button type="button" onClick={() => setSource('google_sheet')} className={`rounded-xl border p-3 text-left text-sm ${source === 'google_sheet' ? 'border-sky-500 bg-sky-50' : 'border-slate-200'}`}><FileSpreadsheet className="w-4 h-4 inline mr-1" />我的 Google Sheet</button>
          </div>
          {(source === 'google_sheet' || (grantId && !needsOnboarding)) && (
            <div className="space-y-2 rounded-xl bg-slate-50 p-3">
              {!grantId ? <a href="/api/auth/google-sheets/start" className="block rounded-xl bg-sky-600 px-3 py-2 text-center text-sm font-semibold text-white">授權存取我的 Google Sheet</a> : <span className="text-xs text-green-700">已取得 Google Sheets 授權</span>}
              <div className="flex gap-2 text-xs"><label><input type="radio" checked={sheetMode === 'create'} onChange={() => setSheetMode('create')} /> 建立新試算表</label><label><input type="radio" checked={sheetMode === 'connect'} onChange={() => setSheetMode('connect')} /> 連接現有試算表</label></div>
              {(sheetMode === 'connect' || !needsOnboarding) && <input className={inputClass} placeholder="現有 Google Sheet 網址或 ID（匯入時必填）" value={spreadsheetId} onChange={event => setSpreadsheetId(event.target.value)} />}
              <input className={inputClass} placeholder="行程分頁名稱（預設為旅行名稱）" value={itineraryTab} onChange={event => setItineraryTab(event.target.value)} />
              <input className={inputClass} placeholder="記帳分頁名稱（預設為 行程名稱_Expenses）" value={expensesTab} onChange={event => setExpensesTab(event.target.value)} />
            </div>
          )}
          <button disabled={busy || !name.trim() || (source === 'google_sheet' && !grantId)} onClick={() => request('/api/trips', { name, dataSourceType: source, sheetMode, ...sheetInput }, true)} className="w-full rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">建立旅行</button>
          {active && active.dataSourceType !== source && <button disabled={busy || (source === 'google_sheet' && !grantId)} onClick={switchSource} className="w-full rounded-xl border border-slate-300 px-4 py-2 text-sm disabled:opacity-50">將目前空旅行改用此資料來源</button>}
        </section>

        {!grantId && !needsOnboarding && <a href="/api/auth/google-sheets/start" className="block rounded-xl border border-sky-200 px-3 py-2 text-center text-sm text-sky-700">授權 Google Sheets 以匯入或匯出</a>}
        {grantId && !needsOnboarding && <section className="space-y-3 border-t border-slate-100 pt-4">
          <h3 className="font-bold text-sm">匯入／匯出</h3>
          <p className="text-xs text-slate-500">匯入會建立一趟新的 App DB 旅行；匯出會複製目前的 App DB 旅行到試算表。</p>
          <button disabled={busy || !name.trim() || !spreadsheetId.trim()} onClick={() => request('/api/import/google-sheet', { name, ...sheetInput }, true)} className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm disabled:opacity-50">從現有 Sheet 匯入為「{name || '新旅行'}」</button>
          {active?.dataSourceType === 'app_db' && <>
            <button disabled={busy} onClick={() => request('/api/export/google-sheet', { tripId: currentTripId, grantId, sheetMode, spreadsheetId, itineraryTab, expensesTab, overwrite })} className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm disabled:opacity-50">將「{currentTrip}」匯出到 {sheetMode === 'create' ? '新試算表' : '現有試算表'}</button>
            {sheetMode === 'connect' && <label className="block text-xs text-amber-700"><input type="checkbox" checked={overwrite} onChange={event => setOverwrite(event.target.checked)} /> 覆蓋目標分頁的既有資料</label>}
          </>}
        </section>}
        {grantId && <a href="/api/auth/google-sheets/start" className="block text-xs text-sky-700 underline">重新授權 Google Sheets</a>}
        {message && <p role="status" className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">{message}</p>}
        {exportUrl && <a href={exportUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-sky-700 underline">開啟匯出的試算表 <ExternalLink className="w-4 h-4" /></a>}
      </div>
    </div>
  );
}
