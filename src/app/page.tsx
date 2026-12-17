'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { Navigation, RefreshCw } from 'lucide-react';
import Header from '@/components/Header';
import ItinerarySection from '@/components/ItinerarySection';
import EditItineraryModal from '@/components/EditItineraryModal';
import AddItineraryModal from '@/components/AddItineraryModal';
import DividerModal from '@/components/DividerModal';
import ExpenseModal from '@/components/ExpenseModal';
import ExpensesListModal from '@/components/ExpensesListModal';
import DataSourceSettingsModal from '@/components/DataSourceSettingsModal';
import QuickImportModal from '@/components/QuickImportModal';
import FloatingActionButton from '@/components/FloatingActionButton';
import ShoppingModal from '@/components/ShoppingModal';
import TripMembersModal from '@/components/TripMembersModal';
import { useToast } from '@/context/ToastContext';
import {
  ItineraryItem,
  NewItineraryItem,
  ExpenseItem,
  WeatherInfo,
  ExchangeRates,
  isDividerItem,
  parseDividerNotes,
  formatDividerNotes,
  DividerStyle,
} from '@/types';

// 動態載入 Leaflet 地圖，防止 SSR Hydration 錯誤
const InteractiveMap = dynamic(() => import('@/components/InteractiveMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[400px] sm:h-[480px] rounded-3xl bg-slate-50 flex flex-col items-center justify-center text-slate-600 animate-pulse border border-slate-200">
      <Navigation className="w-8 h-8 animate-spin-slow mb-2 text-sky-500" />
      <span className="font-bold text-sm">正在載入阿爾卑斯浪漫地圖...</span>
    </div>
  ),
});

const ACTIVE_TRIP_STORAGE_KEY = 'euro_trip_active_tab';

export default function Home() {
  // 核心狀態
  const [itinerary, setItinerary] = useState<ItineraryItem[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [currentTrip, setCurrentTrip] = useState<string>('歐洲行_2026');
  const [availableTrips, setAvailableTrips] = useState<string[]>(['歐洲行_2026']);
  const [tripEntries, setTripEntries] = useState<{ id: string; name: string; dataSourceType: 'app_db' | 'google_sheet'; spreadsheetUrl?: string | null }[]>([]);
  const [currentTripId, setCurrentTripId] = useState<string | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [startupError, setStartupError] = useState('');
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [userCity, setUserCity] = useState<string>('定位中...');
  const [isLocating, setIsLocating] = useState<boolean>(true);
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [rates, setRates] = useState<ExchangeRates>({
    EUR: 35.2,
    CHF: 36.8,
    GBP: 41.5,
    TWD: 1,
    updatedAt: '',
  });
  const [isGoogleConnected, setIsGoogleConnected] = useState<boolean>(false);
  const [selectedSpot, setSelectedSpot] = useState<ItineraryItem | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const toast = useToast();

  // 彈跳視窗開關
  const [editingSpot, setEditingSpot] = useState<ItineraryItem | null>(null);
  const [isAddOpen, setIsAddOpen] = useState<boolean>(false);
  const [isAddDividerOpen, setIsAddDividerOpen] = useState<boolean>(false);
  const [editingDivider, setEditingDivider] = useState<ItineraryItem | null>(null);
  const [isExpenseOpen, setIsExpenseOpen] = useState<boolean>(false);
  const [isExpensesListOpen, setIsExpensesListOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [isMembersOpen, setIsMembersOpen] = useState<boolean>(false);
  const [isShoppingOpen, setIsShoppingOpen] = useState<boolean>(false);
  const [prefilledExpense, setPrefilledExpense] = useState<{ amount: string; currency: 'EUR' | 'CHF' }>({
    amount: '',
    currency: 'EUR',
  });

  // 行程篩選分頁狀態：'pending' (探索中) | 'completed' (已解鎖) | 'all' (全行程)
  const [activeTab, setActiveTab] = useState<'pending' | 'completed' | 'all'>('pending');

  // 1. 取得使用者即時 GPS 定位
  const updateLocationAndCity = useCallback((lat: number, lng: number) => {
    setUserLocation({ lat, lng });
    fetch(`/api/geocode?lat=${lat}&lng=${lng}`)
      .then(res => res.json())
      .then(data => {
        const rawCity = data.city || data.locationName;
        if (rawCity && rawCity !== '歐洲旅遊足跡點') {
          const cityDisplayName =
            rawCity === '臺北市' || rawCity === '臺北'
              ? '台北'
              : rawCity === '新北市'
              ? '新北'
              : rawCity;
          setUserCity(cityDisplayName);
        } else if (lat >= 24.95 && lat <= 25.25 && lng >= 121.4 && lng <= 121.7) {
          setUserCity('台北');
        } else {
          setUserCity(`GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`);
        }
      })
      .catch(() => {
        if (lat >= 24.95 && lat <= 25.25 && lng >= 121.4 && lng <= 121.7) {
          setUserCity('台北');
        } else {
          setUserCity(`GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`);
        }
      })
      .finally(() => {
        setIsLocating(false);
      });
  }, []);

  const requestUserLocation = useCallback(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setUserLocation({ lat: 47.8095, lng: 13.055 });
      setUserCity('薩爾斯堡 (Salzburg)');
      setIsLocating(false);
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        updateLocationAndCity(pos.coords.latitude, pos.coords.longitude);
      },
      err => {
        console.warn('Geolocation access denied or unavailable:', err.message);
        setUserLocation({ lat: 47.8095, lng: 13.055 });
        setUserCity('薩爾斯堡 (未開啟GPS定位)');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, [updateLocationAndCity]);

  useEffect(() => {
    requestUserLocation();

    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      const watchId = navigator.geolocation.watchPosition(
        pos => {
          updateLocationAndCity(pos.coords.latitude, pos.coords.longitude);
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 30000 }
      );
      return () => navigator.geolocation.clearWatch(watchId);
    }
  }, [requestUserLocation, updateLocationAndCity]);

  // 2. 載入行程資料（支援指定旅行分頁）
  const fetchItinerary = useCallback(async (tripParam?: string) => {
    try {
      const query = tripParam ? `?trip=${encodeURIComponent(tripParam)}` : '';
      const res = await fetch(`/api/itinerary${query}`);
      if (res.ok) {
        const data = await res.json();
        setItinerary(data.items || []);
        setIsGoogleConnected(data.source === 'google_sheets');
        if (data.currentTrip) {
          setCurrentTrip(data.currentTrip);
        }
        if (data.currentTripId) setCurrentTripId(data.currentTripId);
        if (Array.isArray(data.trips)) setTripEntries(data.trips);
        if (Array.isArray(data.availableTrips) && data.availableTrips.length > 0) {
          setAvailableTrips(data.availableTrips);
        }
      }
    } catch (err) {
      console.error('Failed to fetch itinerary:', err);
    }
  }, []);

  // 3. 載入記帳資料（支援指定旅行分頁）
  const fetchExpenses = useCallback(async (tripParam?: string) => {
    try {
      const query = tripParam ? `?trip=${encodeURIComponent(tripParam)}` : '';
      const res = await fetch(`/api/expenses${query}`);
      if (res.ok) {
        const data = await res.json();
        setExpenses(data.items || []);
      }
    } catch (err) {
      console.error('Failed to fetch expenses:', err);
    }
  }, []);

  // 4. 載入匯率
  const fetchRates = useCallback(async () => {
    try {
      const res = await fetch('/api/rates');
      if (res.ok) {
        const data = await res.json();
        setRates(data);
      }
    } catch (err) {
      console.error('Failed to fetch rates:', err);
    }
  }, []);

  // 5. 載入天氣
  const fetchWeather = useCallback(async (lat: number, lng: number) => {
    try {
      const res = await fetch(`/api/weather?lat=${lat}&lng=${lng}`);
      if (res.ok) {
        const data = await res.json();
        setWeather(data);
      }
    } catch (err) {
      console.error('Failed to fetch weather:', err);
    }
  }, []);

  // 初始化資料載入
  useEffect(() => {
    async function init() {
      setIsLoading(true);
      const savedTrip =
        typeof window !== 'undefined'
          ? window.localStorage.getItem(ACTIVE_TRIP_STORAGE_KEY) || undefined
          : undefined;
      const sources = await fetch('/api/data-sources');
      if (sources.ok) {
        const data = await sources.json();
        setTripEntries(data.trips || []);
        setAvailableTrips((data.trips || []).map((trip: { name: string }) => trip.name));
        if (!data.trips?.length) {
          setNeedsOnboarding(true);
          setIsSettingsOpen(true);
          await fetchRates();
          setIsLoading(false);
          return;
        }
        const selected = data.trips.find((trip: { name: string }) => trip.name === savedTrip) || data.trips[0];
        await Promise.all([fetchItinerary(selected.id), fetchExpenses(selected.id), fetchRates()]);
      } else {
        const data = await sources.json().catch(() => ({}));
        setStartupError(data.error || '無法讀取資料庫設定');
      }
      setIsLoading(false);
    }
    init();
  }, [fetchItinerary, fetchExpenses, fetchRates]);

  useEffect(() => {
    const open = new URLSearchParams(window.location.search).has('sheets');
    if (open) queueMicrotask(() => setIsSettingsOpen(true));
  }, []);

  // 視窗切換焦點時自動重新拉取行程（多使用者即時同伴同步）
  useEffect(() => {
    const handleFocus = () => {
      if (currentTripId) {
        fetchItinerary(currentTripId);
        fetchExpenses(currentTripId);
      }
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [currentTripId, fetchItinerary, fetchExpenses]);

  // 切換旅行分頁
  const handleSelectTrip = useCallback(
    async (nextTrip: string) => {
      if (!nextTrip) return;
      setCurrentTrip(nextTrip);
      setSelectedSpot(null);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(ACTIVE_TRIP_STORAGE_KEY, nextTrip);
      }
      setIsLoading(true);
      await Promise.all([fetchItinerary(nextTrip), fetchExpenses(nextTrip)]);
      setIsLoading(false);
    },
    [fetchItinerary, fetchExpenses]
  );

  // 當取得使用者位置或行程首站時，載入對應天氣
  useEffect(() => {
    if (userLocation) {
      fetchWeather(userLocation.lat, userLocation.lng);
    } else if (itinerary.length > 0 && itinerary[0].lat) {
      fetchWeather(itinerary[0].lat, itinerary[0].lng);
    }
  }, [userLocation, itinerary, fetchWeather]);

  // 拖拉排序（樂觀更新 + 後端同步）
  const handleReorder = async (sourceIndex: number, destinationIndex: number) => {
    const nextList = [...itinerary];
    const sourceId = itinerary[sourceIndex]?.id;
    const destinationId = itinerary[destinationIndex]?.id;
    if (!sourceId || !destinationId) return;
    const [moved] = nextList.splice(sourceIndex, 1);
    nextList.splice(destinationIndex, 0, moved);
    setItinerary(nextList);

    try {
      const res = await fetch('/api/itinerary/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId, destinationId, trip: currentTripId }),
      });
      if (!res.ok) throw new Error('Reorder failed');
    } catch (err) {
      console.error('Failed to sync reorder to server:', err);
      // 失敗時重新獲取保證一致
      fetchItinerary(currentTripId || undefined);
    }
  };

  // 編輯行程點儲存（支援差分更新）
  const handleSaveItinerary = async (updated: ItineraryItem, diff?: Partial<ItineraryItem>) => {
    const payload = diff && Object.keys(diff).length > 0
      ? { id: updated.id, trip: currentTripId, ...diff }
      : { ...updated, trip: currentTripId };

    const res = await fetch('/api/itinerary', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || '儲存失敗');
    }

    setItinerary(prev =>
      prev.map(item => (item.id === updated.id ? updated : item))
    );
  };

  // 切換行程完成/已解鎖狀態（樂觀更新 + 後端持久化）
  const handleToggleComplete = async (spot: ItineraryItem) => {
    const nextCompleted = !spot.completed;
    const updatedSpot = { ...spot, completed: nextCompleted };

    // 樂觀更新
    setItinerary(prev =>
      prev.map(item => (item.id === spot.id ? updatedSpot : item))
    );

    try {
      const res = await fetch('/api/itinerary', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...updatedSpot, trip: currentTripId }),
      });
      if (!res.ok) throw new Error('更新完成狀態失敗');
    } catch (err) {
      console.error('Failed to toggle completion status:', err);
      fetchItinerary(currentTripId || undefined);
    }
  };

  // 新增行程點
  const handleAddItinerary = async (newItem: NewItineraryItem) => {
    const res = await fetch('/api/itinerary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newItem, trip: currentTripId }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || '新增失敗');
    }
    const created = await res.json();
    setItinerary(prev => [...prev, created]);
  };

  // 新增分隔線段落
  const handleAddDivider = async ({
    title,
    subtitle,
    style,
  }: {
    title: string;
    subtitle?: string;
    style: DividerStyle;
  }) => {
    const notes = formatDividerNotes(style, subtitle);
    await handleAddItinerary({
      date: '',
      time: '',
      country: '',
      city: '',
      spot_name: title || '分隔線',
      category: '分隔線',
      lat: 0,
      lng: 0,
      ticket_status: '',
      cost_estimate: 0,
      notes,
    });
  };

  // 儲存編輯分隔線段落
  const handleSaveDivider = async ({
    title,
    subtitle,
    style,
  }: {
    title: string;
    subtitle?: string;
    style: DividerStyle;
  }) => {
    if (!editingDivider) return;
    const notes = formatDividerNotes(style, subtitle);
    const updated: ItineraryItem = {
      ...editingDivider,
      spot_name: title || '分隔線',
      notes,
    };
    await handleSaveItinerary(updated, { spot_name: updated.spot_name, notes });
    setEditingDivider(null);
  };

  // 刪除行程點（樂觀更新 + 後端持久化）
  const handleDeleteItinerary = async (spot: ItineraryItem) => {
    setItinerary(prev => prev.filter(item => item.id !== spot.id));

    if (selectedSpot?.id === spot.id) {
      setSelectedSpot(null);
    }

    try {
      const res = await fetch('/api/itinerary', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: spot.id, trip: currentTripId }),
      });
      if (!res.ok) throw new Error('刪除行程失敗');
    } catch (err) {
      console.error('Failed to delete itinerary spot:', err);
      fetchItinerary(currentTripId || undefined);
      toast.error('刪除行程失敗，已重新載入最新行程');
    }
  };

  // 記帳完成回呼
  const handleExpenseAdded = (newExp: ExpenseItem) => {
    setExpenses(prev => [newExp, ...prev]);
  };

  // 依據當前分頁篩選在地圖上顯示的行程點（排除分隔線與段落標題）
  const displayedItinerary =
    activeTab === 'pending'
      ? itinerary.filter(item => !isDividerItem(item) && !item.completed)
      : activeTab === 'completed'
      ? itinerary.filter(item => !isDividerItem(item) && item.completed)
      : itinerary.filter(item => !isDividerItem(item));

  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col font-sans selection:bg-sky-100 selection:text-sky-900">
      {/* 頂部導覽 */}
      <Header
        weather={weather}
        userCity={userCity}
        userLocation={userLocation}
        isLocating={isLocating}
        isGoogleConnected={isGoogleConnected}
        currentTrip={currentTrip}
        availableTrips={availableTrips}
        onSelectTrip={handleSelectTrip}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenMembers={() => setIsMembersOpen(true)}
        onOpenImport={() => setIsImportModalOpen(true)}
        onRefreshLocation={requestUserLocation}
        onOpenExpensesList={() => setIsExpensesListOpen(true)}
        expenseCount={expenses.length}
      />

      {/* 主地圖區塊 */}
      <main className="max-w-6xl mx-auto px-4 w-full flex-1">
        {startupError && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">資料來源載入失敗：{startupError}</div>}
        <div className="mt-3">
          <InteractiveMap
            itinerary={displayedItinerary}
            expenses={expenses}
            userLocation={userLocation}
            selectedSpot={selectedSpot}
            onSelectSpot={spot => setSelectedSpot(spot)}
            activeTab={activeTab}
          />
        </div>

        {/* 行程列表與拖拉區塊 */}
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-500">
            <RefreshCw className="w-8 h-8 animate-spin text-sky-500 mb-3" />
            <p className="font-bold text-sm">正在載入「{currentTrip}」行程與記帳分頁...</p>
          </div>
        ) : (
          <ItinerarySection
            itinerary={itinerary}
            selectedSpot={selectedSpot}
            onSelectSpot={spot => setSelectedSpot(spot)}
            onEditSpot={spot => {
              if (isDividerItem(spot)) {
                setEditingDivider(spot);
              } else {
                setEditingSpot(spot);
              }
            }}
            onReorder={handleReorder}
            onToggleComplete={handleToggleComplete}
            onDeleteSpot={handleDeleteItinerary}
            onOpenAddModal={() => setIsAddOpen(true)}
            onOpenAddDivider={() => setIsAddDividerOpen(true)}
            activeTab={activeTab}
            onTabChange={setActiveTab}
          />
        )}
      </main>

      {/* 浮動十字操作按鈕 (內含：購物模式、記帳明細、新增踩點、即時記帳) */}
      <FloatingActionButton
        onOpenExpense={() => {
          setPrefilledExpense({ amount: '', currency: 'EUR' });
          setIsExpenseOpen(true);
        }}
        onOpenAddSpot={() => setIsAddOpen(true)}
        onOpenAddDivider={() => setIsAddDividerOpen(true)}
        onOpenExpensesList={() => setIsExpensesListOpen(true)}
        onOpenShopping={() => setIsShoppingOpen(true)}
        expenseCount={expenses.length}
      />

      {/* 編輯行程 Modal */}
      <EditItineraryModal
        spot={editingSpot}
        isOpen={Boolean(editingSpot)}
        onClose={() => setEditingSpot(null)}
        onSave={handleSaveItinerary}
        onDelete={handleDeleteItinerary}
      />

      {/* 新增行程 Modal */}
      <AddItineraryModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onAdd={handleAddItinerary}
      />

      {/* 新增分隔段落 Modal */}
      <DividerModal
        isOpen={isAddDividerOpen}
        onClose={() => setIsAddDividerOpen(false)}
        onSave={handleAddDivider}
      />

      {/* 編輯分隔段落 Modal */}
      <DividerModal
        isOpen={Boolean(editingDivider)}
        onClose={() => setEditingDivider(null)}
        initialData={
          editingDivider
            ? {
                id: editingDivider.id,
                title: editingDivider.spot_name === '分隔線' ? '' : editingDivider.spot_name,
                ...parseDividerNotes(editingDivider.notes),
              }
            : null
        }
        onSave={handleSaveDivider}
        onDelete={
          editingDivider
            ? async () => {
                await handleDeleteItinerary(editingDivider);
                setEditingDivider(null);
              }
            : undefined
        }
      />

      {/* 購物模式 Modal (計算機 + 即時翻譯) */}
      <ShoppingModal
        isOpen={isShoppingOpen}
        onClose={() => setIsShoppingOpen(false)}
        rates={rates}
        onTransferToExpense={(amount, currency) => {
          setPrefilledExpense({ amount: amount.toString(), currency });
          setIsShoppingOpen(false);
          setIsExpenseOpen(true);
        }}
      />

      {/* 記帳 Modal */}
      <ExpenseModal
        isOpen={isExpenseOpen}
        onClose={() => {
          setIsExpenseOpen(false);
          setPrefilledExpense({ amount: '', currency: 'EUR' });
        }}
        userLocation={userLocation}
        rates={rates}
        currentTrip={currentTrip}
        initialAmount={prefilledExpense.amount}
        initialCurrency={prefilledExpense.currency}
        initialCategory={prefilledExpense.amount ? '購物' : '美食'}
        onExpenseAdded={handleExpenseAdded}
      />

      {/* 記帳明細列表 Modal */}
      <ExpensesListModal
        isOpen={isExpensesListOpen}
        onClose={() => setIsExpensesListOpen(false)}
        expenses={expenses}
      />

      {/* Google Sheets 連線設定與多旅行分頁管理 Modal */}
      <DataSourceSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => { if (!needsOnboarding) setIsSettingsOpen(false); }}
        needsOnboarding={needsOnboarding}
        currentTrip={currentTrip}
        currentTripId={currentTripId}
        trips={tripEntries}
        onCreated={async trip => {
          setNeedsOnboarding(false);
          setIsSettingsOpen(false);
          const response = await fetch('/api/data-sources');
          if (response.ok) {
            const data = await response.json();
            setTripEntries(data.trips || []);
            setAvailableTrips((data.trips || []).map((item: { name: string }) => item.name));
          }
          await handleSelectTrip(trip);
        }}
      />

      {/* 快速匯入行程 Modal (貼上 TSV / 公開 Google Sheet) */}
      <QuickImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        currentTrip={currentTrip}
        currentTripId={currentTripId}
        onImportSuccess={async () => {
          await fetchItinerary(currentTripId || undefined);
        }}
      />

      {/* 旅伴共編成員管理 Modal */}
      <TripMembersModal
        isOpen={isMembersOpen}
        onClose={() => setIsMembersOpen(false)}
        currentTrip={currentTrip}
        currentTripId={currentTripId}
        onMembersUpdated={async () => {
          await fetchItinerary(currentTripId || undefined);
        }}
      />

      {/* 頁尾旅行小語 */}
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <p className="flex items-center justify-center gap-1.5 font-medium">
          <span>🥐 歐洲旅行萬用小手冊</span>
          <span>·</span>
          <span>App DB 或自有 Google Sheet</span>
          <span>·</span>
          <span>Powered by GCP Cloud Run</span>
        </p>
      </footer>
    </div>
  );
}
