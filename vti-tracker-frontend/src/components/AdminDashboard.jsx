import FleetManagement from './FleetManagement';
import PortalSkeleton, { MapSkeleton, TelemetrySkeleton } from './Skeleton/PortalSkeleton';
import api from '../adminApi';
import React, { useState } from 'react';
import {
  IconMap,
  IconBus,
  IconRoute,
  IconDriver,
  IconReport,
  IconShield,
  IconLogout,
  IconAlert,
} from './Icons';
const LiveTrackingMap = React.lazy(() => import('./LiveTrackingMap'));

const philippineTime = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

// Keep the one-second updates local to the clock so the map stays idle.
function DashboardClock() {
  const [now, setNow] = useState(() => new Date());

  React.useEffect(() => {
    let timer;
    function update() {
      clearTimeout(timer);
      if (document.hidden) return;
      const current = new Date();
      setNow(current);
      timer = setTimeout(update, 1000 - current.getMilliseconds());
    }
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return (
    <div className="text-right whitespace-nowrap">
      <div className="text-[10px] font-medium text-[#586b75]">Philippine time</div>
      <time dateTime={now.toISOString()} className="block text-sm font-semibold tabular-nums text-[#203440]">
        {philippineTime.format(now)}
      </time>
    </div>
  );
}

// Each tab owns its transition so a late timer cannot reveal a different feature.
function FeaturePanel({ feature, loading, children }) {
  const [switching, setSwitching] = useState(() =>
    feature !== 'tracking' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  React.useEffect(() => {
    if (!switching) return;
    const timer = window.setTimeout(() => setSwitching(false), 200);
    return () => window.clearTimeout(timer);
  }, [switching]);

  return (
    <main className={`min-w-0 flex-1 overflow-y-auto ${feature === 'tracking' ? 'p-5' : 'p-6'}`}>
      {switching || loading ? <PortalSkeleton feature={feature} /> : children}
    </main>
  );
}

export default function AdminDashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('tracking');
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('vti-admin-theme') === 'dark';
    } catch {
      return false;
    }
  });

  function toggleTheme() {
    setDark(!dark);
    try {
      localStorage.setItem('vti-admin-theme', dark ? 'light' : 'dark');
    } catch {
      // The toggle still works when browser storage is disabled.
    }
  }
  const [selectedBusId, setSelectedBusId] = useState('BUS-101');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const toggleSidebar = () => {
    if (window.innerWidth < 768) {
      setMobileNavOpen((prev) => !prev);
    } else {
      setSidebarCollapsed((prev) => !prev);
    }
  };

  const [buses, setBuses] = useState([]);
  const [fleetState, setFleetState] = useState('loading');
  const [attempt, setAttempt] = useState(0);

  React.useEffect(() => {
    const controller = new AbortController();
    api.get('/fleet', { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(data)) throw new Error('Invalid fleet data');
      setBuses(data);
      setFleetState('ready');
    }).catch(error => {
      if (!controller.signal.aborted) setFleetState(error.response?.status === 401 ? 'expired' : 'error');
    });
    return () => controller.abort();
  }, [attempt]);

  const fleetNotice = fleetState !== 'loading' && (fleetState !== 'ready' || !buses.length) && (
    <div role="status" className="text-sm text-[#394f5b] p-3 bg-white rounded-lg">
      {fleetState === 'ready' && !buses.length && 'No vehicles found.'}
      {fleetState === 'expired' && <>Please <button className="underline cursor-pointer" onClick={onLogout}>sign in again</button> to load the fleet.</>}
      {fleetState === 'error' && <>Could not load the fleet. <button className="underline cursor-pointer" onClick={() => { setFleetState('loading'); setAttempt(n => n + 1); }}>Retry</button></>}
    </div>
  );

  const [alerts] = useState([
    { id: 1, type: 'Speed Violation', bus: 'BUS-104', message: 'Exceeded 50 km/h in Campus Zone', time: '2 mins ago', severity: 'warning' },
    { id: 2, type: 'Geofence Exit', bus: 'BUS-102', message: 'Crossed designated perimeter at Gate 3', time: '14 mins ago', severity: 'info' },
  ]);

  const [routes] = useState([
    { id: 'R-01', name: 'Campus Line Alpha', stops: 8, frequency: '15 mins', activeBuses: 2, status: 'Active' },
    { id: 'R-02', name: 'Express Downtown', stops: 12, frequency: '20 mins', activeBuses: 1, status: 'Active' },
    { id: 'R-03', name: 'Northlink Shuttle', stops: 6, frequency: '30 mins', activeBuses: 1, status: 'Active' },
  ]);

  const [drivers] = useState([
    { id: 'DRV-01', name: 'Arthur Pendelton', license: 'DL-893241-A', phone: '+1 555-0192', assignedBus: 'BUS-101', shift: 'Morning (06:00 - 14:00)', status: 'On Duty' },
    { id: 'DRV-02', name: 'Elena Rostova', license: 'DL-443912-B', phone: '+1 555-0243', assignedBus: 'BUS-102', shift: 'Morning (06:00 - 14:00)', status: 'On Duty' },
    { id: 'DRV-03', name: 'Marcus Kane', license: 'DL-908123-A', phone: '+1 555-0388', assignedBus: 'BUS-104', shift: 'Full Shift (08:00 - 18:00)', status: 'On Duty' },
    { id: 'DRV-04', name: 'Samantha Vance', license: 'DL-332910-A', phone: '+1 555-0455', assignedBus: 'Unassigned', shift: 'Evening (14:00 - 22:00)', status: 'Standby' },
  ]);

  const navItems = [
    { id: 'tracking', label: '1. Live Map & Tracking', sub: 'Real-time GPS & Telemetry', icon: IconMap, access: 'FULL CONTROL' },
    { id: 'fleet', label: '2. Fleet Management', sub: 'Vehicles & Hardware Pairing', icon: IconBus, access: 'FULL CONTROL' },
    { id: 'routes', label: '3. Routes & Schedules', sub: 'Stops, Lines & Timetables', icon: IconRoute, access: 'FULL CONTROL' },
    { id: 'drivers', label: '4. Driver Management', sub: 'Profiles & Shift Assignment', icon: IconDriver, access: 'MANAGER' },
    { id: 'reports', label: '5. Reports & Analytics', sub: 'Performance Data Export', icon: IconReport, access: 'READ / EXPORT' },
  ];

  return (
    <div data-theme={dark ? 'dark' : 'light'} className="min-h-screen bg-[#f4f3ef] text-[#233743] flex flex-col">
      <header className="h-16 border-b border-[#d8d8d3] bg-white/95 backdrop-blur-md px-2 sm:px-6 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-1 sm:gap-3">
          <button
            type="button"
            onClick={toggleSidebar}
            className="p-2 text-[#586b75] hover:text-[#203440] hover:bg-[#e7edef] rounded-lg border border-transparent hover:border-[#b9c9ce] transition-colors cursor-pointer"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 6h16M4 12h16M4 18h10"
              />
            </svg>
          </button>
          <div className="hidden sm:block p-2 bg-[#e6edef] text-[#305667] rounded-lg border border-[#cddce1]">
            <IconShield className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm sm:text-base font-bold tracking-tight text-[#203440]">VTI Bus Tracker</div>
            <div className="hidden md:block text-xs text-[#586b75]">Admin portal</div>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-4">
          <button
            type="button"
            aria-label="Dark mode"
            aria-pressed={dark}
            title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={toggleTheme}
            className="p-2 rounded-lg text-[#586b75] hover:bg-[#e7edef] transition-colors cursor-pointer"
          >
            <svg aria-hidden="true" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              {dark ? (
                <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5" />
                </>
              ) : (
                <path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z" />
              )}
            </svg>
          </button>
          <DashboardClock />
          <div className="hidden sm:block h-6 w-px bg-[#c9d1d3]" />

          <div className="text-right hidden sm:block">
            <div className="text-xs font-semibold text-[#284252]">{user?.name || 'Administrator'}</div>
            <div className="text-[10px] text-[#305667] font-mono tracking-wider">{user?.accessLevel || 'FULL CONTROL'}</div>
          </div>

          <button
            onClick={onLogout}
            className="p-2 text-[#586b75] hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
            title="Logout"
          >
            <IconLogout className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col md:flex-row">
        <aside
          className={`relative z-30 w-full shrink-0 bg-[#fcfbf9] border-b md:border-b-0 md:border-r border-[#deded8] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            sidebarCollapsed ? 'md:w-[72px]' : 'md:w-72'
          }`}
        >
          <div
            className={`grid md:block transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              mobileNavOpen
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 md:opacity-100'
            }`}
          >
            <div className="overflow-hidden md:overflow-visible">
              <div className="p-3 md:p-3.5 space-y-2">
                <div
                  className={`px-2 overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    sidebarCollapsed
                      ? 'py-1.5 md:h-0 md:py-0 md:opacity-0'
                      : 'py-1.5 opacity-100'
                  }`}
                >
                  <span className="block text-[11px] font-semibold tracking-wider text-[#596b74] uppercase whitespace-nowrap">
                    Administrative Core Modules
                  </span>
                </div>

                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const section = item.label.replace(/^\d+\.\s*/, '');
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={section}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`group relative w-full text-left rounded-xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer flex items-center border ${
                        sidebarCollapsed
                          ? 'p-3 gap-3 md:w-11 md:h-11 md:mx-auto md:p-0 md:justify-center md:gap-0'
                          : 'p-3 md:items-start gap-3'
                      } ${
                        isActive
                          ? 'bg-[#dde8ec] border-[#b7ccd5] text-[#305667] shadow-lg shadow-blue-500/5'
                          : 'bg-transparent border-transparent text-[#586b75] hover:bg-[#e7edef] hover:text-[#284252]'
                      }`}
                    >
                      <div
                        className={`shrink-0 transition-colors ${
                          sidebarCollapsed ? '' : 'md:mt-0.5'
                        } ${isActive ? 'text-[#305667]' : 'text-[#596b74]'}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      {sidebarCollapsed && (
                        <span
                          role="tooltip"
                          aria-hidden="true"
                          className="pointer-events-none invisible absolute left-full top-1/2 ml-4 hidden -translate-y-1/2 -translate-x-1 whitespace-nowrap rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-medium text-white opacity-0 shadow-xl transition duration-150 group-hover:visible group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:visible group-focus-visible:translate-x-0 group-focus-visible:opacity-100 md:block motion-reduce:transition-none"
                        >
                          <span className="absolute left-0 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-b border-l border-slate-600 bg-slate-800" />
                          {section}
                        </span>
                      )}
                      <div
                        className={`overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          sidebarCollapsed
                            ? 'flex-1 md:flex-none md:max-w-0 md:opacity-0'
                            : 'flex-1 max-w-[220px] opacity-100'
                        }`}
                      >
                        <div
                          className={`text-sm font-semibold truncate ${
                            isActive ? 'text-[#203440]' : 'text-[#394f5b]'
                          }`}
                        >
                          {item.label}
                        </div>
                        <div className="text-xs text-[#596b74] truncate">{item.sub}</div>
                        <span className="inline-block mt-1 text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#e7edef] text-[#586b75] border border-[#cad7da] whitespace-nowrap">
                          {item.access}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>

        <FeaturePanel key={activeTab} feature={activeTab} loading={activeTab === 'fleet' && fleetState === 'loading'}>
          {activeTab === 'tracking' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#d8d8d3] pb-2">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-[#203440]">Live Map & Tracking</h2>
                  <p className="text-xs text-[#586b75]">Panay Island · Western Visayas</p>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full bg-[#eaf1f3] text-[#305667] border border-[#cddce1] font-medium">
                  Full Control Mode
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] xl:grid-cols-[330px_1fr] gap-4 items-start">
                {/* Left Side: Alerts + Active Fleet Telemetry */}
                <div className="space-y-3 lg:max-h-[max(480px,calc(100vh-12rem))] lg:overflow-y-auto lg:pr-1">
                  <div className="space-y-3">
                    {alerts.map((alert) => (
                      <div
                        key={alert.id}
                        className={`flex items-start gap-2.5 p-3 rounded-xl border ${
                          alert.severity === 'warning'
                            ? 'bg-[#faf1e7] border-[#e6d2b9] text-[#895222]'
                            : 'bg-[#eaf1f3] border-[#cddce1] text-[#305667]'
                        }`}
                      >
                        <IconAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold flex items-center justify-between gap-2">
                            <span className="truncate">{alert.type} - {alert.bus}</span>
                            <span className="text-[11px] opacity-75 shrink-0">{alert.time}</span>
                          </div>
                          <p className="text-xs mt-1 opacity-90">{alert.message}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="bg-white border border-[#d8d8d3] rounded-xl p-3">
                    <div className="text-sm font-semibold text-[#203440] mb-2.5">Active Fleet Telemetry</div>
                    <div className="grid grid-cols-1 gap-2">
                      {fleetState === 'loading' ? <TelemetrySkeleton /> : fleetNotice}
                      {buses.map((bus) => {
                        const isSelected = bus.id === selectedBusId;
                        return (
                          <button
                            key={bus.id}
                            type="button"
                            onClick={() => setSelectedBusId(bus.id)}
                            className={`text-left border rounded-lg px-3 py-2.5 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#f0f5f6] border-[#668b9b] ring-1 ring-[#9db6bf]'
                                : 'border-[#d8d8d3] hover:border-[#96aeb9]'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-bold text-[#305667] text-sm">{bus.id}</span>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                                  bus.status === 'In Service'
                                    ? 'bg-[#e5efec] text-[#225c51]'
                                    : 'bg-[#f7ebdb] text-[#905a29]'
                                }`}
                              >
                                {bus.status}
                              </span>
                            </div>
                            <div className="text-xs text-[#394f5b] font-medium">{bus.plate} • {bus.model}</div>
                            <div className="mt-1.5 grid grid-cols-2 gap-1 text-xs text-[#586b75]">
                              <div>Speed: <span className="font-mono text-[#203440]">{bus.status === 'In Service' ? bus.speed : 0} km/h</span></div>
                              <div>GPS: <span className="font-mono text-[#284252]">{bus.tracker}</span></div>
                              <div className="col-span-2 text-[#394f5b] truncate">Route: {bus.route}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right Side: Live Map */}
                <div className="min-w-0 max-lg:order-first">
                  <React.Suspense fallback={<MapSkeleton />}>
                    <LiveTrackingMap
                      buses={buses}
                      selectedBusId={selectedBusId}
                      onSelectBus={setSelectedBusId}
                    />
                  </React.Suspense>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'fleet' && (
            <FleetManagement buses={buses} setBuses={setBuses} notice={fleetNotice} onLogout={onLogout} />
          )}

          {activeTab === 'routes' && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-[#203440]">3. Routes & Schedules</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {routes.map((r) => (
                  <div key={r.id} className="bg-white border border-[#d8d8d3] rounded-xl p-4">
                    <div className="font-bold text-[#203440] mb-2">{r.name}</div>
                    <div className="text-xs text-[#586b75]">Stops: {r.stops} • Frequency: {r.frequency}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'drivers' && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-[#203440]">4. Driver Management</h2>
              <div className="bg-white border border-[#d8d8d3] rounded-xl p-4">
                <div className="divide-y divide-slate-800">
                  {drivers.map((d) => (
                    <div key={d.id} className="py-3 flex justify-between items-center text-xs">
                      <div>
                        <div className="font-bold text-[#203440]">{d.name}</div>
                        <div className="text-[#586b75]">{d.license} • {d.shift}</div>
                      </div>
                      <span className="text-[#225c51] font-medium">{d.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-[#203440]">5. Reports & Analytics</h2>
              <div className="bg-white border border-[#d8d8d3] rounded-xl p-6 text-center">
                <p className="text-xs text-[#586b75] mb-4">Export performance, on-time arrivals, and compliance logs.</p>
                <button
                  onClick={() => alert("Downloading trip & telemetry audit log...")}
                  className="px-4 py-2 bg-[#305667] hover:bg-[#223d49] text-white rounded-lg text-xs font-semibold"
                >
                  Export Performance Report (CSV)
                </button>
              </div>
            </div>
          )}
        </FeaturePanel>
      </div>
    </div>
  );
}
