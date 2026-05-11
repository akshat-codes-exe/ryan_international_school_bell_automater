/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo } from 'react';
import { 
  Bell, 
  Clock, 
  Plus, 
  Trash2, 
  Code, 
  Settings, 
  Info, 
  Zap,
  CheckCircle2,
  Copy,
  Terminal,
  Calendar,
  Sun,
  Snowflake,
  ChevronRight,
  Monitor
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { BellSchedule, INITIAL_CONFIG, AppConfig, Season, Holiday, SpecialEvent } from './types';
import { generateArduinoCode } from './lib/arduinoGenerator';

export default function App() {
  const [config, setConfig] = useState<AppConfig>(() => {
    const saved = localStorage.getItem('ryan_bell_config');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse saved config", e);
      }
    }
    return INITIAL_CONFIG;
  });

  // Persist config to localStorage
  useEffect(() => {
    localStorage.setItem('ryan_bell_config', JSON.stringify(config));
  }, [config]);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isRinging, setIsRinging] = useState(false);
  const [activeTab, setActiveTab] = useState<'schedule' | 'hardware' | 'code' | 'seasonal' | 'holidays'>('schedule');
  const [lastRungId, setLastRungId] = useState<string | null>(null);
  const [viewingSeason, setViewingSeason] = useState<Season | 'special'>('summer');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  // Check if today is a holiday
  const isHoliday = useMemo(() => {
    const month = currentTime.getMonth() + 1;
    const day = currentTime.getDate();
    return config.holidays.some(h => h.month === month && h.day === day);
  }, [currentTime, config.holidays]);

  // Check if today is a special event
  const todaySpecialEvent = useMemo(() => {
    const month = currentTime.getMonth() + 1;
    const day = currentTime.getDate();
    return config.specialEvents.find(e => e.month === month && e.day === day);
  }, [currentTime, config.specialEvents]);

  // Determine current season based on logic in Arduino
  const currentSeason = useMemo(() => {
    if (todaySpecialEvent) return 'summer'; // Default to summer logic if special event
    const month = currentTime.getMonth() + 1;
    const day = currentTime.getDate();
    const currentVal = month * 100 + day;
    const sStart = config.seasonalConfig.summerStart.month * 100 + config.seasonalConfig.summerStart.day;
    const wStart = config.seasonalConfig.winterStart.month * 100 + config.seasonalConfig.winterStart.day;

    if (sStart < wStart) {
      return (currentVal >= sStart && currentVal < wStart) ? 'summer' : 'winter';
    } else {
      return (currentVal >= sStart || currentVal < wStart) ? 'summer' : 'winter';
    }
  }, [currentTime, config.seasonalConfig, todaySpecialEvent]);

  // Update clock every second
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(now);

      const hour = now.getHours();
      const minute = now.getMinutes();
      const timeStr = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
      
      const dayToday = now.getDay();
      
      // No rings on holidays
      const month = now.getMonth() + 1;
      const date = now.getDate();
      const isTodayHoliday = config.holidays.some(h => h.month === month && h.day === date);
      if (isTodayHoliday) return;

      const specialEvent = config.specialEvents.find(e => e.month === month && e.day === date);
      const scheduleToUse = specialEvent 
        ? specialEvent.schedule 
        : (currentSeason === 'summer' ? config.summerSchedule : config.winterSchedule);

      const currentBell = scheduleToUse.find(s => s.time === timeStr && s.days.includes(dayToday));
      
      if (currentBell && lastRungId !== currentBell.id) {
        setIsRinging(true);
        setLastRungId(currentBell.id);
        setTimeout(() => setIsRinging(false), 5000);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [config, lastRungId, currentSeason]);

  const addSchedule = () => {
    const newId = Math.random().toString(36).substr(2, 9);
    const newEntry = { 
      id: newId, 
      time: '12:00', 
      label: 'New Event', 
      type: 'short' as const, 
      repeats: 1,
      days: [1, 2, 3, 4, 5, 6]
    };
    
    if (viewingSeason === 'special' && selectedEventId) {
      setConfig({
        ...config,
        specialEvents: config.specialEvents.map(e => 
          e.id === selectedEventId ? { ...e, schedule: [...e.schedule, newEntry] } : e
        )
      });
    } else if (viewingSeason === 'summer') {
      setConfig({ ...config, summerSchedule: [...config.summerSchedule, newEntry] });
    } else if (viewingSeason === 'winter') {
      setConfig({ ...config, winterSchedule: [...config.winterSchedule, newEntry] });
    }
  };

  const removeSchedule = (id: string) => {
    if (viewingSeason === 'special' && selectedEventId) {
      setConfig({
        ...config,
        specialEvents: config.specialEvents.map(e => 
          e.id === selectedEventId ? { ...e, schedule: e.schedule.filter(s => s.id !== id) } : e
        )
      });
    } else if (viewingSeason === 'summer') {
      setConfig({ ...config, summerSchedule: config.summerSchedule.filter(s => s.id !== id) });
    } else if (viewingSeason === 'winter') {
      setConfig({ ...config, winterSchedule: config.winterSchedule.filter(s => s.id !== id) });
    }
  };

  const updateSchedule = (id: string, updates: Partial<BellSchedule>) => {
    if (viewingSeason === 'special' && selectedEventId) {
      setConfig({
        ...config,
        specialEvents: config.specialEvents.map(e => 
          e.id === selectedEventId 
            ? { ...e, schedule: e.schedule.map(s => s.id === id ? { ...s, ...updates } : s) } 
            : e
        )
      });
    } else if (viewingSeason === 'summer') {
      setConfig({ 
        ...config, 
        summerSchedule: config.summerSchedule.map(s => s.id === id ? { ...s, ...updates } : s) 
      });
    } else if (viewingSeason === 'winter') {
      setConfig({ 
        ...config, 
        winterSchedule: config.winterSchedule.map(s => s.id === id ? { ...s, ...updates } : s) 
      });
    }
  };

  const addHoliday = () => {
    const newHoliday: Holiday = {
      id: Math.random().toString(36).substr(2, 9),
      name: 'New Holiday',
      month: 1,
      day: 1
    };
    setConfig({ ...config, holidays: [...config.holidays, newHoliday] });
  };

  const removeHoliday = (id: string) => {
    setConfig({ ...config, holidays: config.holidays.filter(h => h.id !== id) });
  };

  const updateHoliday = (id: string, updates: Partial<Holiday>) => {
    setConfig({
      ...config,
      holidays: config.holidays.map(h => h.id === id ? { ...h, ...updates } : h)
    });
  };

  const addSpecialEvent = () => {
    const newEvent: SpecialEvent = {
        id: Math.random().toString(36).substr(2, 9),
        name: 'New Special Event',
        month: 1,
        day: 1,
        schedule: []
    };
    setConfig({ ...config, specialEvents: [...config.specialEvents, newEvent] });
  };

  const removeSpecialEvent = (id: string) => {
    setConfig({ ...config, specialEvents: config.specialEvents.filter(e => e.id !== id) });
    if (selectedEventId === id) {
        setSelectedEventId(null);
        setViewingSeason('summer');
    }
  };

  const updateSpecialEvent = (id: string, updates: Partial<SpecialEvent>) => {
    setConfig({
      ...config,
      specialEvents: config.specialEvents.map(e => e.id === id ? { ...e, ...updates } : e)
    });
  };

  const toggleDay = (bellId: string, day: number) => {
    let list: BellSchedule[] = [];
    if (viewingSeason === 'special' && selectedEventId) {
        list = config.specialEvents.find(e => e.id === selectedEventId)?.schedule || [];
    } else {
        list = viewingSeason === 'summer' ? config.summerSchedule : config.winterSchedule;
    }
    const item = list.find(s => s.id === bellId);
    if (!item) return;

    const newDays = item.days.includes(day)
      ? item.days.filter(d => d !== day)
      : [...item.days, day].sort();

    updateSchedule(bellId, { days: newDays });
  };

  const updateSeasonalConfig = (season: 'summer' | 'winter', field: 'month' | 'day', value: number) => {
    setConfig({
      ...config,
      seasonalConfig: {
        ...config.seasonalConfig,
        [season === 'summer' ? 'summerStart' : 'winterStart']: {
          ...config.seasonalConfig[season === 'summer' ? 'summerStart' : 'winterStart'],
          [field]: value
        }
      }
    });
  };

  const arduinoCode = useMemo(() => generateArduinoCode(config), [config]);

  const copyCode = () => {
    navigator.clipboard.writeText(arduinoCode);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      {/* Ringing Notification Overlay */}
      <AnimatePresence>
        {isRinging && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-indigo-600 flex items-center justify-center p-6 text-white text-center"
          >
            <div className="max-w-md">
              <motion.div
                animate={{ scale: [1, 1.1, 1], rotate: [0, -5, 5, -5, 5, 0] }}
                transition={{ repeat: Infinity, duration: 1 }}
                className="mb-8 flex justify-center"
              >
                <Bell size={120} fill="currentColor" strokeWidth={1} />
              </motion.div>
              <h2 className="text-6xl font-black uppercase tracking-tight mb-4 italic">Signal Active</h2>
              <p className="font-mono text-indigo-200 uppercase tracking-widest text-sm">Transmitting Pulse to Pin 7</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-[1200px] mx-auto px-8 py-12">
        {/* Header Section */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-end mb-12 border-b border-slate-200 pb-8 gap-8">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className={`w-2.5 h-2.5 rounded-full shadow-[0_0_8px_rgba(0,0,0,0.1)] ${isRinging ? 'bg-red-500 animate-ping' : isHoliday ? 'bg-amber-500' : 'bg-green-500'}`} />
              <h1 className="text-[10px] font-black tracking-[0.25em] uppercase text-indigo-900/40">
                {isHoliday ? 'Holiday Mode' : todaySpecialEvent ? <span>Event: {todaySpecialEvent.name}</span> : `System: ${currentSeason === 'summer' ? 'Summer' : 'Winter'} Mode`}
              </h1>
            </div>
            <h2 className="text-4xl md:text-5xl font-black tracking-tight text-slate-900 leading-tight">
              RYAN <span className="text-indigo-700">INTERNATIONAL</span> <br className="hidden md:block" />
              <span className="text-slate-400 font-light italic">Smart Bell System</span>
            </h2>
          </div>
          <div className="text-left md:text-right">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">RTC Current Time (DS3231)</p>
            <p className="text-6xl font-mono tracking-tighter text-slate-900 leading-none">
              {currentTime.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
            <p className="text-xs font-medium text-slate-500 mt-2 uppercase tracking-wide">
              {currentTime.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
        </header>

        {/* Navigation & Tabs */}
        <div className="flex flex-wrap gap-2 mb-8 bg-indigo-100/30 p-1 rounded-2xl w-fit border border-indigo-100/50">
          {[
            { id: 'schedule', icon: Clock, label: 'Standard Timings' },
            { id: 'holidays', icon: Calendar, label: 'Holiday & Events' },
            { id: 'seasonal', icon: Settings, label: 'Transitions' },
            { id: 'hardware', icon: Monitor, label: 'Diagnostics' },
            { id: 'code', icon: Terminal, label: 'Generate Firmware' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                activeTab === tab.id 
                ? 'bg-white text-indigo-600 shadow-sm' 
                : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <tab.icon size={14} />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-12 gap-12">
          
          {/* Left Column: Diagnostics & Controls */}
          <div className="col-span-12 lg:col-span-4 space-y-6">
            
            {/* Simulation Card */}
            <div className={`p-8 rounded-[2.5rem] text-white shadow-2xl transition-colors duration-500 ${isHoliday ? 'bg-amber-600' : 'bg-indigo-950'}`}>
               <h3 className="text-[10px] font-bold uppercase tracking-widest opacity-50 mb-6">Simulation Engine</h3>
                {(() => {
                  if (isHoliday) {
                    return (
                        <div className="flex flex-col items-center justify-center py-4 text-center">
                            <Calendar size={48} className="mb-4 opacity-40" />
                            <p className="text-xl font-bold">Holiday Today</p>
                            <p className="text-xs opacity-60 mt-1 uppercase tracking-widest">Bells remain silent</p>
                        </div>
                    );
                  }

                  const dayToday = currentTime.getDay();
                  const month = currentTime.getMonth() + 1;
                  const date = currentTime.getDate();

                  const specialEvent = config.specialEvents.find(e => e.month === month && e.day === date);
                  const currentSch = specialEvent 
                    ? specialEvent.schedule 
                    : (currentSeason === 'summer' ? config.summerSchedule : config.winterSchedule);

                  const filteredSch = currentSch.filter(s => s.days.includes(dayToday));
                  const sortedSch = [...filteredSch].sort((a,b) => a.time.localeCompare(b.time));
                  const timeNowStr = currentTime.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
                  const nextEvent = sortedSch.find(s => s.time > timeNowStr) || sortedSch[0];

                 return (
                   <div className="flex items-center gap-6">
                     <div className="w-16 h-16 rounded-3xl bg-white/10 flex items-center justify-center relative overflow-hidden backdrop-blur-md">
                        <motion.div 
                          animate={{ y: isRinging ? [0, -4, 4, -4, 0] : 0 }}
                          transition={{ repeat: Infinity, duration: 0.2 }}
                        >
                            <Bell size={24} className="text-white" />
                        </motion.div>
                     </div>
                     <div>
                       <p className="text-4xl font-black tracking-tighter mb-0.5 leading-none">{nextEvent?.time || '--:--'}</p>
                       <p className="text-[11px] font-black text-indigo-300 uppercase tracking-[0.15em] mb-1 leading-none">{nextEvent?.label || 'No active timings'}</p>
                       {specialEvent && <span className="text-[9px] bg-white/20 px-2 py-0.5 rounded-full font-bold">Special Event</span>}
                     </div>
                   </div>
                 );
               })()}
            </div>

            {/* Hardware Status Card */}
            <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-6">System Diagnostics</h3>
              <div className="space-y-4">
                <div className="flex justify-between items-center group">
                  <span className="text-sm font-medium text-slate-500">RTC Module</span>
                  <span className="flex items-center gap-2 px-3 py-1 bg-green-50 text-green-700 rounded-full text-[10px] font-bold border border-green-100">
                    <CheckCircle2 size={10} /> I2C OK
                  </span>
                </div>
                <div className="flex justify-between items-center group">
                  <span className="text-sm font-medium text-slate-500">Relay Node</span>
                  <span className="flex items-center gap-2 px-3 py-1 bg-green-50 text-green-700 rounded-full text-[10px] font-bold border border-green-100">
                    <Zap size={10} /> PIN 7 READY
                  </span>
                </div>
                <div className="flex justify-between items-center group">
                  <span className="text-sm font-medium text-slate-500">Current Rail</span>
                  <span className="flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-[10px] font-bold border border-blue-100">
                    5.02V STABLE
                  </span>
                </div>
              </div>
            </div>

            {/* Reference */}
            <div className="bg-slate-100 p-6 rounded-3xl border border-dashed border-slate-300">
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-4">Hardware Wiring</h3>
              <div className="space-y-3 font-mono text-[11px] text-slate-500 leading-relaxed">
                <p>PIN 7: Relay Input (Active Low)</p>
                <p>A4 & A5: RTC Data (SDA/SCL)</p>
                <p>VCC: Arduino 5V Output</p>
                <p className="text-orange-600 font-bold mt-4 uppercase text-[9px] tracking-widest pt-2 border-t border-slate-200">Safety Check Required</p>
              </div>
            </div>
          </div>

          {/* Right Column: Dynamic Tabs */}
          <div className="col-span-12 lg:col-span-8">
            <AnimatePresence mode="wait">
              {activeTab === 'schedule' && (
                <motion.div
                  key="schedule"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden"
                >
                  <div className="p-8 border-b border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="flex items-center gap-4 bg-slate-100 p-1 rounded-xl">
                      {viewingSeason === 'special' ? (
                        <button 
                          onClick={() => {
                              setViewingSeason('summer');
                              setSelectedEventId(null);
                          }}
                          className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black bg-indigo-600 text-white shadow-sm transition-all"
                        >
                          <ChevronRight size={14} className="rotate-180" /> Back to Standard
                        </button>
                      ) : (
                        <>
                          <button 
                            onClick={() => setViewingSeason('summer')}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${viewingSeason === 'summer' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                          >
                            <Sun size={14} /> Summer
                          </button>
                          <button 
                            onClick={() => setViewingSeason('winter')}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${viewingSeason === 'winter' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                          >
                            <Snowflake size={14} /> Winter
                          </button>
                        </>
                      )}
                    </div>
                    <button 
                      onClick={addSchedule}
                      className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-100"
                    >
                      <Plus size={16} /> Add Timing
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50/50 text-[10px] font-bold uppercase tracking-widest text-indigo-900/40 border-b border-slate-100">
                        <tr>
                          <th className="px-8 py-4">Time</th>
                          <th className="px-8 py-4">Event Description</th>
                          <th className="px-8 py-4">Active Days</th>
                          <th className="px-8 py-4">Ringing Profile</th>
                          <th className="px-8 py-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {(() => {
                            let list: BellSchedule[] = [];
                            if (viewingSeason === 'summer') list = config.summerSchedule;
                            else if (viewingSeason === 'winter') list = config.winterSchedule;
                            else if (viewingSeason === 'special' && selectedEventId) {
                                list = config.specialEvents.find(e => e.id === selectedEventId)?.schedule || [];
                            }

                            return list.sort((a,b) => a.time.localeCompare(b.time)).map((item) => (
                              <tr key={item.id} className="group hover:bg-indigo-50/30 transition-colors">
                                <td className="px-8 py-5">
                                  <input 
                                    type="time" 
                                    value={item.time || ''}
                                    onChange={(e) => updateSchedule(item.id, { time: e.target.value })}
                                    className="font-mono text-base font-black text-indigo-700 bg-transparent focus:outline-none" 
                                  />
                                </td>
                                <td className="px-8 py-5">
                                  <input 
                                    type="text"
                                    value={item.label || ''}
                                    onChange={(e) => updateSchedule(item.id, { label: e.target.value })}
                                    className="text-sm font-bold text-slate-800 bg-transparent focus:outline-none w-full placeholder:text-slate-300"
                                    placeholder="Assembly Start"
                                  />
                                </td>
                                <td className="px-8 py-5">
                                  <div className="flex gap-1">
                                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((dayInitial, idx) => (
                                      <button
                                        key={idx}
                                        onClick={() => toggleDay(item.id, idx)}
                                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-black transition-all ${
                                          item.days.includes(idx) 
                                          ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200' 
                                          : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                                        }`}
                                      >
                                        {dayInitial}
                                      </button>
                                    ))}
                                  </div>
                                </td>
                                <td className="px-8 py-5">
                                  <div className="flex items-center gap-3">
                                    <div className="relative group/select">
                                      <select 
                                        value={item.type}
                                        onChange={(e) => updateSchedule(item.id, { type: e.target.value as any })}
                                        className="text-[10px] font-black uppercase tracking-widest text-indigo-400 bg-indigo-50 px-3 py-2 rounded-full border-none focus:outline-none appearance-none cursor-pointer hover:bg-indigo-600 hover:text-white transition-all pr-8"
                                      >
                                        <option value="short">Short</option>
                                        <option value="long">Long</option>
                                      </select>
                                      <ChevronRight size={10} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none rotate-90" />
                                    </div>
                                    {item.type === 'short' && (
                                      <div className="flex items-center gap-2 bg-slate-50 p-1 rounded-lg border border-slate-200">
                                        <span className="text-[9px] font-black uppercase text-slate-400 pl-2">x</span>
                                        <input 
                                          type="number"
                                          min="1"
                                          max="9"
                                          value={item.repeats || 1}
                                          onChange={(e) => updateSchedule(item.id, { repeats: parseInt(e.target.value) || 1 })}
                                          className="w-8 h-6 flex items-center justify-center text-center text-xs font-black bg-white rounded-md focus:outline-none"
                                        />
                                      </div>
                                    )}
                                  </div>
                                </td>
                                <td className="px-8 py-5 text-right">
                                  <button 
                                    onClick={() => removeSchedule(item.id)}
                                    className="w-10 h-10 rounded-full flex items-center justify-center text-slate-300 hover:text-red-500 hover:bg-red-50 transition-all opacity-0 group-hover:opacity-100"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </td>
                              </tr>
                            ));
                        })()}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              )}

              {activeTab === 'holidays' && (
                <motion.div
                  key="holidays"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-8"
                >
                  <div className="bg-white rounded-[2rem] border border-slate-200 p-8 shadow-sm">
                    <div className="flex justify-between items-center mb-8">
                        <div>
                            <h3 className="text-lg font-black text-slate-900 tracking-tight">Annual Holidays</h3>
                            <p className="text-xs text-slate-500 mt-1 uppercase tracking-widest font-bold">Closed days (No Bells)</p>
                        </div>
                        <button 
                          onClick={addHoliday}
                          className="flex items-center gap-2 px-6 py-3 bg-slate-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-800 transition-all"
                        >
                          <Plus size={14} /> Add Holiday
                        </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {config.holidays.map(h => (
                            <div key={h.id} className="bg-slate-50 p-6 rounded-3xl border border-slate-200 relative group">
                                <input 
                                  value={h.name || ''}
                                  onChange={(e) => updateHoliday(h.id, { name: e.target.value })}
                                  className="text-sm font-black text-slate-800 bg-transparent focus:outline-none w-full mb-4 border-b border-slate-200"
                                />
                                <div className="flex gap-4">
                                    <div className="flex-1">
                                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Month</label>
                                        <select 
                                          value={h.month} 
                                          onChange={(e) => updateHoliday(h.id, { month: parseInt(e.target.value) })}
                                          className="w-full bg-white p-2 rounded-xl text-xs font-bold border-none"
                                        >
                                            {Array.from({ length: 12 }, (_, i) => (
                                                <option key={i+1} value={i+1}>{new Date(0, i).toLocaleString('default', { month: 'short' })}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="flex-1">
                                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Day</label>
                                        <input 
                                          type="number" min="1" max="31" 
                                          value={h.day || 1} 
                                          onChange={(e) => updateHoliday(h.id, { day: parseInt(e.target.value) || 1 })}
                                          className="w-full bg-white p-2 rounded-xl text-xs font-bold border-none"
                                        />
                                    </div>
                                </div>
                                <button 
                                  onClick={() => removeHoliday(h.id)}
                                  className="absolute top-4 right-4 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-[2rem] border border-slate-200 p-8 shadow-sm">
                    <div className="flex justify-between items-center mb-8">
                        <div>
                            <h3 className="text-lg font-black text-slate-900 tracking-tight">Special Event Days</h3>
                            <p className="text-xs text-slate-500 mt-1 uppercase tracking-widest font-bold">Custom timings (Republic Day, etc.)</p>
                        </div>
                        <button 
                          onClick={addSpecialEvent}
                          className="flex items-center gap-2 px-6 py-3 bg-indigo-700 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-600 transition-all shadow-xl shadow-indigo-100"
                        >
                          <Plus size={14} /> New Event Date
                        </button>
                    </div>
                    <div className="space-y-4">
                        {config.specialEvents.map(e => (
                            <div key={e.id} className="bg-indigo-50/50 p-6 rounded-[2rem] border border-indigo-100 flex flex-col md:flex-row items-start md:items-center gap-6 group">
                                <div className="flex-1 space-y-4">
                                    <div className="flex items-center gap-4">
                                        <input 
                                          value={e.name || ''}
                                          onChange={(ev) => updateSpecialEvent(e.id, { name: ev.target.value })}
                                          className="text-lg font-black text-indigo-900 bg-transparent focus:outline-none flex-1"
                                        />
                                        <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-2xl shadow-sm border border-indigo-100">
                                            <Calendar size={14} className="text-indigo-400" />
                                            <select 
                                              value={e.month} 
                                              onChange={(ev) => updateSpecialEvent(e.id, { month: parseInt(ev.target.value) })}
                                              className="bg-transparent text-xs font-black uppercase text-indigo-700 focus:outline-none border-none cursor-pointer"
                                            >
                                                {Array.from({ length: 12 }, (_, i) => (
                                                    <option key={i+1} value={i+1}>{new Date(0, i).toLocaleString('default', { month: 'long' })}</option>
                                                ))}
                                            </select>
                                            <input 
                                              type="number" min="1" max="31" 
                                              value={e.day || 1} 
                                              onChange={(ev) => updateSpecialEvent(e.id, { day: parseInt(ev.target.value) || 1 })}
                                              className="w-10 bg-transparent text-xs font-black text-indigo-700 focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <button 
                                      onClick={() => {
                                          setSelectedEventId(e.id);
                                          setViewingSeason('special');
                                          setActiveTab('schedule');
                                      }}
                                      className="flex items-center gap-2 px-4 py-2.5 bg-white text-indigo-600 rounded-xl text-[10px] font-black uppercase tracking-widest border border-indigo-200 hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                                    >
                                        Edit Timings ({e.schedule.length})
                                    </button>
                                    <button 
                                      onClick={() => removeSpecialEvent(e.id)}
                                      className="w-10 h-10 flex items-center justify-center text-indigo-300 hover:text-red-500 transition-all opacity-0 group-hover:opacity-100"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {activeTab === 'seasonal' && (
                <motion.div
                  key="seasonal"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-8"
                >
                  <div className="grid md:grid-cols-2 gap-8">
                    {/* Summer Start Configuration */}
                    <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-4 text-indigo-600">
                        <Sun size={24} />
                        <h3 className="font-bold uppercase tracking-widest text-xs">Summer Transition</h3>
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">Define the start of the summer academic session. The system will auto-switch to Summer Schedule at midnight on this date.</p>
                      
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase text-slate-400 block px-1">Month</label>
                          <select 
                            value={config.seasonalConfig.summerStart.month}
                            onChange={(e) => updateSeasonalConfig('summer', 'month', parseInt(e.target.value))}
                            className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                          >
                            {Array.from({ length: 12 }, (_, i) => (
                              <option key={i+1} value={i+1}>{new Date(0, i).toLocaleString('default', { month: 'long' })}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase text-slate-400 block px-1">Day</label>
                          <input 
                            type="number" 
                            min="1" 
                            max="31"
                            value={config.seasonalConfig.summerStart.day || 1}
                            onChange={(e) => updateSeasonalConfig('summer', 'day', parseInt(e.target.value) || 1)}
                            className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Winter Start Configuration */}
                    <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-4 text-blue-600">
                        <Snowflake size={24} />
                        <h3 className="font-bold uppercase tracking-widest text-xs">Winter Transition</h3>
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">Define the start of the winter academic session. The system will auto-switch to Winter Schedule at midnight on this date.</p>
                      
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase text-slate-400 block px-1">Month</label>
                          <select 
                            value={config.seasonalConfig.winterStart.month}
                            onChange={(e) => updateSeasonalConfig('winter', 'month', parseInt(e.target.value))}
                            className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                          >
                            {Array.from({ length: 12 }, (_, i) => (
                              <option key={i+1} value={i+1}>{new Date(0, i).toLocaleString('default', { month: 'long' })}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase text-slate-400 block px-1">Day</label>
                          <input 
                            type="number" 
                            min="1" 
                            max="31"
                            value={config.seasonalConfig.winterStart.day || 1}
                            onChange={(e) => updateSeasonalConfig('winter', 'day', parseInt(e.target.value) || 1)}
                            className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-indigo-50/50 border border-indigo-100 p-6 rounded-3xl flex items-start gap-4">
                    <div className="p-2 bg-indigo-600 text-white rounded-lg">
                      <Info size={20} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-indigo-900 mb-1">Calendar Logic Info</h4>
                      <p className="text-xs text-indigo-800 opacity-70 leading-relaxed">
                        The Arduino evaluates dates chronologically. If the Summer Start comes before the Winter Start in the year, Summer lasts until Winter begins. If Summer Start is later in the year (e.g., Nov), it lasts through the New Year until the Winter transition occurs.
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}

              {activeTab === 'hardware' && (
                <motion.div
                  key="hardware"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden"
                >
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      <tr>
                        <th className="px-8 py-5">Advanced Feature</th>
                        <th className="px-8 py-5">Subsystem</th>
                        <th className="px-8 py-5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      <tr>
                        <td className="px-8 py-5 font-bold text-sm">Watchdog Timer</td>
                        <td className="px-8 py-5 font-mono text-xs">AVR Hardware (Built-in)</td>
                        <td className="px-8 py-5"><span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-1 rounded">AUTO_REBOOT</span></td>
                      </tr>
                      <tr>
                        <td className="px-8 py-5 font-bold text-sm">EEPROM Persistence</td>
                        <td className="px-8 py-5 font-mono text-xs">Internal Memory (1KB)</td>
                        <td className="px-8 py-5"><span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-1 rounded">STATE_RECOVERY</span></td>
                      </tr>
                      <tr>
                        <td className="px-8 py-5 font-bold text-sm">Serial Interface</td>
                        <td className="px-8 py-5 font-mono text-xs">9600 Baud / USB</td>
                        <td className="px-8 py-5"><span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-1 rounded">ADMIN_SHELL</span></td>
                      </tr>
                      <tr>
                        <td className="px-8 py-5 font-bold text-sm">Manual Bypass</td>
                        <td className="px-8 py-5 font-mono text-xs">Parallel NO/COM</td>
                        <td className="px-8 py-5"><span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-1 rounded">READY</span></td>
                      </tr>
                    </tbody>
                  </table>
                  <div className="p-8 bg-indigo-50 border-t border-indigo-100">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-indigo-800 mb-2">Safety Architecture</h4>
                    <p className="text-[11px] text-indigo-700 leading-relaxed opacity-80">
                      The generated code now uses **EEPROM logging** to track rings, ensuring a 2 AM power reset won't cause morning bells to repeat. The **Watchdog Timer** will automatically reboot the board if it ever freezes. For manual tests, connect a laptop and send "ring" via Serial Monitor.
                    </p>
                  </div>
                </motion.div>
              )}

              {activeTab === 'code' && (
                <motion.div
                  key="code"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="flex justify-between items-center bg-slate-900 px-8 py-3 rounded-t-3xl text-white/40 font-mono text-[10px] uppercase tracking-widest">
                    <span>arduino_seasonal_automation.ino</span>
                    <button 
                      onClick={copyCode}
                      className="flex items-center gap-2 hover:text-white transition-colors"
                    >
                      <Copy size={12} /> Copy
                    </button>
                  </div>
                  <pre className="bg-slate-900 text-slate-300 p-8 pt-0 rounded-b-3xl overflow-x-auto text-[12px] leading-relaxed font-mono custom-scrollbar max-h-[600px]">
                    {arduinoCode}
                  </pre>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Footer Bar */}
        <footer className="mt-20 flex flex-col md:flex-row justify-between items-center text-[10px] uppercase tracking-[0.2em] text-slate-400 font-bold border-t border-slate-200 pt-12 gap-8">
          <div className="flex flex-wrap justify-center gap-10">
            <span className="flex items-center gap-2 underline underline-offset-4 decoration-indigo-200">Schematic Guide</span>
            <span className="flex items-center gap-2 underline underline-offset-4 decoration-indigo-200">Library Repo</span>
            <span className="flex items-center gap-2 underline underline-offset-4 decoration-indigo-200">Firmware Logs</span>
          </div>
          <div className="flex items-center gap-3 bg-slate-100 px-4 py-2 rounded-full">
            <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />
            <span>UNOSYS_CORE_v2.4</span>
          </div>
        </footer>
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #0f172a;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #334155;
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #475569;
        }
        input::-webkit-calendar-picker-indicator {
          filter: invert(0.5);
          cursor: pointer;
        }
        input::-webkit-outer-spin-button,
        input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
      `}</style>
    </div>
  );
}
