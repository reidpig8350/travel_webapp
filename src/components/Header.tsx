'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MapPin, Database, Settings, ChevronDown, LogOut, FileSpreadsheet, Users } from 'lucide-react';
import { WeatherInfo } from '@/types';

interface HeaderProps {
  weather: WeatherInfo | null;
  userCity: string;
  userLocation?: { lat: number; lng: number } | null;
  isLocating?: boolean;
  isGoogleConnected: boolean;
  currentTrip: string;
  availableTrips: string[];
  onSelectTrip: (trip: string) => void;
  onOpenSettings: () => void;
  onOpenMembers?: () => void;
  onOpenImport?: () => void;
  onRefreshLocation?: () => void;
  onOpenExpensesList?: () => void;
  expenseCount?: number;
}

export default function Header({
  weather,
  userCity,
  userLocation,
  isLocating = false,
  isGoogleConnected,
  currentTrip,
  availableTrips,
  onSelectTrip,
  onOpenSettings,
  onOpenMembers,
  onOpenImport,
  onRefreshLocation,
}: HeaderProps) {
  const [taipeiTime, setTaipeiTime] = useState<string>('');
  const [capsuleMode, setCapsuleMode] = useState<'weather' | 'gps'>('weather');
  const [currentUser, setCurrentUser] = useState<{ email: string; name?: string; picture?: string } | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    // 取得當前 Google 登入使用者資訊
    fetch('/api/auth/me')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.authenticated && data.user) {
          setCurrentUser(data.user);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const updateClocks = () => {
      const now = new Date();

      // 台北時間：24小時制 (HH:mm)，仿手機狀態列
      const tpeStr = new Intl.DateTimeFormat('zh-TW', {
        timeZone: 'Asia/Taipei',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(now);
      setTaipeiTime(tpeStr);
    };

    updateClocks();
    const timer = setInterval(updateClocks, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatGpsText = () => {
    if (isLocating) return '正在抓取 GPS...';
    if (userLocation) {
      const coords = `${userLocation.lat.toFixed(3)}, ${userLocation.lng.toFixed(3)}`;
      if (userCity && !userCity.startsWith('GPS') && !userCity.includes('未開啟GPS定位')) {
        return `${userCity} (${coords})`;
      }
      return `GPS (${coords})`;
    }
    return userCity || '未開啟定位';
  };

  const handleToggleCapsule = () => {
    const nextMode = capsuleMode === 'weather' ? 'gps' : 'weather';
    setCapsuleMode(nextMode);
    if (nextMode === 'gps' && !userLocation && onRefreshLocation) {
      onRefreshLocation();
    }
  };

  const tripList = availableTrips.length > 0 ? availableTrips : [currentTrip || '歐洲行_2026'];

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-100 px-3 sm:px-4 py-2 sm:py-2.5 shadow-xs">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
        {/* 左側：品牌 Logo */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-base sm:text-lg shadow-xs text-sky-600 shrink-0">
            ✈️
          </div>
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 font-sans hidden sm:block">
            EuroTrip
          </h1>
        </div>

        {/* 右側：膠囊 + 台北時間 + 大頭貼選單 */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* 天氣/日落 ↔ GPS 定位 切換膠囊 (在台北時間左側) */}
          <button
            type="button"
            onClick={handleToggleCapsule}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-sky-50/70 hover:bg-sky-100/70 active:scale-95 border border-sky-200/80 text-slate-800 text-xs font-medium transition-all cursor-pointer shadow-2xs select-none max-w-[190px] sm:max-w-[320px] truncate"
            title="點擊切換：天氣/日落 ↔ GPS 定位"
          >
            {capsuleMode === 'weather' ? (
              weather ? (
                <div className="flex items-center gap-1.5 truncate">
                  <span className="text-sm leading-none shrink-0">{weather.weatherIcon}</span>
                  <span className="font-semibold text-sky-900 shrink-0">{weather.temperature}°C</span>
                  <span className="text-slate-300">|</span>
                  <span className="text-slate-700 font-medium whitespace-nowrap truncate">日落{weather.sunsetTime}</span>
                </div>
              ) : (
                <span className="text-slate-500 text-xs">載入天氣...</span>
              )
            ) : (
              <div className="flex items-center gap-1.5 truncate">
                <MapPin
                  className={`w-3.5 h-3.5 text-sky-600 shrink-0 ${
                    isLocating ? 'animate-bounce' : ''
                  }`}
                />
                <span className="font-medium text-slate-800 truncate">
                  {formatGpsText()}
                </span>
              </div>
            )}
          </button>

          {taipeiTime && (
            <div
              className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100/90 border border-slate-200/70 text-slate-700 text-[11px] leading-tight select-none"
              title="台北標準時間 (UTC+8, 24小時制)"
            >
              <span className="text-[10px] text-slate-500 font-medium">台北</span>
              <span className="font-mono font-semibold text-slate-900 tracking-tight">
                {taipeiTime}
              </span>
            </div>
          )}

          {/* 大頭貼 (點擊展開浮動選單) */}
          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setIsMenuOpen(prev => !prev)}
              className="rounded-full focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-1 transition-all cursor-pointer block"
              title={currentUser?.name || currentUser?.email || '帳號與設定選單'}
              aria-label="帳號與選單"
            >
              {currentUser?.picture ? (
                <img
                  src={currentUser.picture}
                  alt={currentUser.name || currentUser.email}
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-slate-200 object-cover hover:brightness-95 transition-all"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-sky-100 border border-sky-300 text-sky-700 text-xs font-bold flex items-center justify-center hover:bg-sky-200 transition-colors">
                  {(currentUser?.name || currentUser?.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
            </button>

            {/* 浮動選單 Popover Menu */}
            {isMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-64 sm:w-72 bg-white rounded-2xl shadow-xl border border-slate-200 z-50 overflow-hidden divide-y divide-slate-100">
                {/* 1. 使用者 */}
                <div className="px-4 py-3 bg-slate-50/70">
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    使用者
                  </div>
                  <div className="text-xs font-bold text-slate-800 truncate">
                    {currentUser?.name || '使用者'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {currentUser?.email || ''}
                  </div>
                </div>

                {/* 2. 旅行 */}
                <div className="p-3 space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 block">
                    旅行
                  </label>
                  <div className="relative flex items-center">
                    <select
                      value={currentTrip}
                      onChange={e => {
                        setIsMenuOpen(false);
                        if (e.target.value === '__MANAGE_TRIPS__') {
                          onOpenSettings();
                        } else {
                          onSelectTrip(e.target.value);
                        }
                      }}
                      className="w-full appearance-none pl-2.5 pr-7 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-medium text-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-300 transition-colors"
                    >
                      {tripList.map(trip => (
                        <option key={trip} value={trip}>
                          {trip}
                        </option>
                      ))}
                      <option value="__MANAGE_TRIPS__">新增 / 管理旅行...</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2" />
                  </div>
                </div>

                {/* 2.5. 匯入行程 */}
                {onOpenImport && (
                  <div className="p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenImport();
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-sky-50 text-sky-800 transition-colors text-xs font-semibold cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" />
                        <span>匯入行程</span>
                      </div>
                      <span className="text-[11px] text-sky-600 font-normal">Excel / Sheet</span>
                    </button>
                  </div>
                )}

                {/* 2.6. 邀請旅伴 / 共同編輯 */}
                {onOpenMembers && (
                  <div className="p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenMembers();
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-indigo-50 text-indigo-900 transition-colors text-xs font-semibold cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-indigo-600" />
                        <span>邀請旅伴共編</span>
                      </div>
                      <span className="text-[11px] text-indigo-600 font-normal">成員管理</span>
                    </button>
                  </div>
                )}

                {/* 3. 資料來源 */}
                <div className="p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-slate-50 transition-colors text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Database className="w-3.5 h-3.5 text-slate-500" />
                      <span>資料來源</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isGoogleConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                        }`}
                      />
                      <span className="text-[11px] text-slate-500">
                        {isGoogleConnected ? 'Google Sheet' : 'App DB'}
                      </span>
                      <Settings className="w-3 h-3 text-slate-400" />
                    </div>
                  </button>
                </div>

                {/* 4. 登出 */}
                <div className="p-1.5">
                  <a
                    href="/api/auth/logout"
                    className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>登出</span>
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
