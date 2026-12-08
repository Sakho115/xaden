import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { APP_BLUEPRINT } from './blueprint';
import type {
  QualityProfileId,
  SceneController,
  SceneTelemetry,
} from './adaptiveEngine';

const PROFILE_LABELS: Record<QualityProfileId, string> = {
  ultra: 'Ultra',
  high: 'High',
  balanced: 'Balanced',
  performance: 'Performance',
  low: 'Low',
};

const FINISH_PRESETS = [
  { label: 'Cyan Anodized', hex: '#00f3ff' },
  { label: 'Brushed Silver', hex: '#e2e8f0' },
  { label: 'Matte Crimson', hex: '#ef4444' },
  { label: 'Violet Carbon', hex: '#a855f7' },
  { label: 'Solar Gold', hex: '#eab308' },
];

function detectInitialProfile(): QualityProfileId {
  if (typeof window === 'undefined') return 'low';
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return 'low';
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'balanced';
  if ((nav.deviceMemory && nav.deviceMemory <= 2) || navigator.hardwareConcurrency <= 2) return 'low';
  if (window.innerWidth < 768) return 'balanced';
  return 'high';
}

interface CartItem {
  id: string;
  label: string;
  price: number;
  finish: string;
  qty: number;
}

interface PersistedOrder {
  orderId: string;
  customer?: string;
  total: number;
  items: CartItem[];
  createdAt: string;
}

interface OsWindowState {
  id: string;
  title: string;
  open: boolean;
  minimized: boolean;
  maximized: boolean;
  x: number;
  y: number;
  z: number;
}

const INITIAL_OS_WINDOWS: OsWindowState[] = [
  { id: 'Terminal', title: 'XSH Terminal', open: true, minimized: false, maximized: false, x: 18, y: 18, z: 12 },
  { id: 'Notes', title: 'Spatial Notes (LocalStorage)', open: true, minimized: false, maximized: false, x: 376, y: 18, z: 11 },
  { id: 'Telemetry Monitor', title: 'Telemetry Monitor', open: true, minimized: false, maximized: false, x: 18, y: 274, z: 10 },
  { id: 'Scene Studio', title: '3D Kernel Studio', open: false, minimized: false, maximized: false, x: 376, y: 274, z: 9 },
];

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);

  const [profileId, setProfileId] = useState<QualityProfileId>(() => detectInitialProfile());
  const initialProfileRef = useRef<QualityProfileId>(profileId);
  const [selectedId, setSelectedId] = useState<string | null>(
    APP_BLUEPRINT.entities[0]?.id ?? null
  );
  const [paused, setPaused] = useState(false);
  const [timeScale, setTimeScale] = useState(1);
  const [paintHex, setPaintHex] = useState('#00f3ff');
  const [sunDeg, setSunDeg] = useState(45);
  const [sunAzimuthDeg, setSunAzimuthDeg] = useState(35);
  const [score, setScore] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [orders, setOrders] = useState<PersistedOrder[]>([]);
  const [orderStatus, setOrderStatus] = useState<string | null>(null);

  // Spatial OS window manager state
  const [osWindows, setOsWindows] = useState<OsWindowState[]>(INITIAL_OS_WINDOWS);
  const [topZ, setTopZ] = useState(15);
  const [termInput, setTermInput] = useState('');
  const [termLines, setTermLines] = useState<string[]>([
    'XSH v2.6 — Spatial Shell Ready. Type "help" for commands.',
  ]);
  const [notesText, setNotesText] = useState<string>(() => {
    try {
      return localStorage.getItem('xaden_os_notes') ?? 'Xaden Spatial OS workspace notes synced to localStorage.';
    } catch {
      return 'Spatial OS workspace notes.';
    }
  });
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const [telemetry, setTelemetry] = useState<SceneTelemetry>({
    fps: null,
    drawCalls: 0,
    triangles: 0,
    profileId,
    webglBackend: 'webgl2',
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let cancelled = false;
    void import('./adaptiveEngine').then(({ mountAdaptiveScene }) => {
      if (cancelled) return;
      const ctrl = mountAdaptiveScene(el, {
        domain: APP_BLUEPRINT.domain,
        backgroundHex: APP_BLUEPRINT.backgroundHex,
        cameraPosition: APP_BLUEPRINT.cameraPosition,
        cameraTarget: APP_BLUEPRINT.cameraTarget,
        entities: APP_BLUEPRINT.entities,
        profileId: initialProfileRef.current,
        onSelect: (id) => {
          setSelectedId(id);
          if (APP_BLUEPRINT.domain === 'desktop-os' && id) {
            const ent = APP_BLUEPRINT.entities.find((e) => e.id === id);
            const targetWin = ent?.metadata?.windowTarget;
            if (typeof targetWin === 'string') {
              setOsWindows((prev) =>
                prev.map((w) => (w.id === targetWin ? { ...w, open: true, minimized: false, z: 99 } : w))
              );
            }
          }
        },
        onTelemetry: setTelemetry,
        onScoreChange: (delta) => setScore((s) => s + delta),
      });
      controllerRef.current = ctrl;
    });
    return () => {
      cancelled = true;
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setProfile(profileId);
  }, [profileId]);

  useEffect(() => {
    controllerRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    controllerRef.current?.setTimeScale(timeScale);
  }, [timeScale]);

  useEffect(() => {
    controllerRef.current?.setEntityColor(paintHex, selectedId ?? undefined);
  }, [paintHex, selectedId]);

  useEffect(() => {
    controllerRef.current?.setSunElevation(sunDeg);
  }, [sunDeg]);

  useEffect(() => {
    controllerRef.current?.setSunAzimuth(sunAzimuthDeg);
  }, [sunAzimuthDeg]);

  useEffect(() => {
    if (!APP_BLUEPRINT.needsBackend) return;
    void fetch('/api/orders')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { orders?: PersistedOrder[] } | null) => {
        if (data?.orders) setOrders(data.orders);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      setOsWindows((prev) =>
        prev.map((w) =>
          w.id === d.id ? { ...w, x: Math.max(8, d.origX + dx), y: Math.max(8, d.origY + dy) } : w
        )
      );
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const e of APP_BLUEPRINT.entities) {
      if (typeof e.metadata.category === 'string') set.add(e.metadata.category);
    }
    return Array.from(set);
  }, []);

  const filteredEntities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return APP_BLUEPRINT.entities.filter((e) => {
      if (categoryFilter !== 'All' && e.metadata.category !== categoryFilter) return false;
      if (!q) return true;
      return e.label.toLowerCase().includes(q) || e.kind.toLowerCase().includes(q);
    });
  }, [searchQuery, categoryFilter]);

  const selectedEntity = useMemo(
    () => APP_BLUEPRINT.entities.find((e) => e.id === selectedId) ?? APP_BLUEPRINT.entities[0] ?? null,
    [selectedId]
  );

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cart]
  );

  const addToCart = (id: string, label: string, price: number) => {
    const finishName = FINISH_PRESETS.find((f) => f.hex === paintHex)?.label ?? paintHex;
    setCart((prev) => {
      const existing = prev.find((i) => i.id === id && i.finish === finishName);
      if (existing) {
        return prev.map((i) => (i.id === id && i.finish === finishName ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { id, label, price, finish: finishName, qty: 1 }];
    });
  };

  const updateCartQty = (id: string, finish: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.id === id && i.finish === finish ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (APP_BLUEPRINT.needsBackend) {
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customer: customerName.trim() || 'Guest Buyer',
            items: cart,
            total: cartTotal,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { order: PersistedOrder; orderId: string };
          setOrderStatus(`Order confirmed: ${data.orderId}`);
          if (data.order) setOrders((prev) => [data.order, ...prev]);
          setCart([]);
          return;
        }
      } catch {
        // Offline client fallback persistence
      }
    }
    const localOrd: PersistedOrder = {
      orderId: 'local-' + Date.now(),
      customer: customerName.trim() || 'Guest Buyer',
      items: cart,
      total: cartTotal,
      createdAt: new Date().toISOString(),
    };
    setOrders((prev) => [localOrd, ...prev]);
    setOrderStatus(`Order recorded locally ($${cartTotal})`);
    setCart([]);
  };

  const focusOsWindow = (id: string) => {
    const nextZ = topZ + 1;
    setTopZ(nextZ);
    setOsWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, open: true, minimized: false, z: nextZ } : w))
    );
  };

  const handleTerminalSubmit = (e: FormEvent) => {
    e.preventDefault();
    const raw = termInput.trim();
    if (!raw) return;
    const [cmd, ...args] = raw.split(/\s+/);
    let out = '';
    if (cmd === 'help') {
      out = 'Commands: help | status | apps | profile <ultra|high|balanced|performance|low> | date | echo <msg> | clear';
    } else if (cmd === 'clear') {
      setTermLines([]);
      setTermInput('');
      return;
    } else if (cmd === 'status') {
      out = `backend=${telemetry.webglBackend} profile=${telemetry.profileId} fps=${telemetry.fps ?? 'measuring'} drawCalls=${telemetry.drawCalls}`;
    } else if (cmd === 'apps') {
      out = osWindows.map((w) => `${w.id}(${w.open ? (w.minimized ? 'min' : 'open') : 'closed'})`).join(' ');
    } else if (cmd === 'date') {
      out = new Date().toISOString();
    } else if (cmd === 'echo') {
      out = args.join(' ');
    } else if (cmd === 'profile' && args[0] && args[0] in PROFILE_LABELS) {
      setProfileId(args[0] as QualityProfileId);
      out = `Switched render profile to ${args[0]}`;
    } else {
      out = `Unknown command: ${cmd}`;
    }
    setTermLines((prev) => [...prev.slice(-24), `$ ${raw}`, out]);
    setTermInput('');
  };

  const openOsCount = osWindows.filter((w) => w.open && !w.minimized).length;
  const showSunControls =
    APP_BLUEPRINT.domain === 'architecture-viz' ||
    APP_BLUEPRINT.domain === 'configurator' ||
    APP_BLUEPRINT.domain === 'solar-system' ||
    APP_BLUEPRINT.domain === 'game-3d';
  const showFinishControls =
    APP_BLUEPRINT.domain === 'ecommerce-3d' ||
    APP_BLUEPRINT.domain === 'configurator' ||
    APP_BLUEPRINT.domain === 'portfolio';

  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand">{APP_BLUEPRINT.title} // {APP_BLUEPRINT.domain.toUpperCase()}</div>
        <div className="metrics" data-testid="telemetry-bar">
          <span>ENGINE: {APP_BLUEPRINT.techStack.renderingEngine}</span>
          <span>BACKEND: {telemetry.webglBackend}</span>
          <span>PROFILE: {telemetry.profileId}</span>
          <span>FPS: {telemetry.fps ?? 'measuring'}</span>
          <span>DRAW CALLS: {telemetry.drawCalls}</span>
          <span>TRIS: {telemetry.triangles}</span>
          {APP_BLUEPRINT.domain === 'game-3d' && <span>SCORE: {score}</span>}
        </div>
      </header>

      <main className="workspace">
        <div className="viewport-stage">
          <div ref={containerRef} className="viewport" data-testid="viewport-3d" />

          {APP_BLUEPRINT.domain === 'desktop-os' && (
            <div className="os-layer">
              {osWindows
                .filter((w) => w.open && !w.minimized)
                .map((w) => (
                  <section
                    key={w.id}
                    className={`os-window ${w.maximized ? 'maximized' : ''}`}
                    style={{ left: w.x, top: w.y, zIndex: w.z }}
                    data-testid={`os-window-${w.id.toLowerCase().replace(/\s+/g, '-')}`}
                    onPointerDown={() => focusOsWindow(w.id)}
                  >
                    <header
                      className="os-window-header"
                      onPointerDown={(e) => {
                        focusOsWindow(w.id);
                        dragRef.current = { id: w.id, startX: e.clientX, startY: e.clientY, origX: w.x, origY: w.y };
                      }}
                    >
                      <span>{w.title}</span>
                      <div className="os-window-actions" onPointerDown={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={`Minimize ${w.title}`}
                          onClick={() =>
                            setOsWindows((prev) => prev.map((x) => (x.id === w.id ? { ...x, minimized: true } : x)))
                          }
                        >
                          _
                        </button>
                        <button
                          type="button"
                          aria-label={`Maximize ${w.title}`}
                          onClick={() =>
                            setOsWindows((prev) => prev.map((x) => (x.id === w.id ? { ...x, maximized: !x.maximized } : x)))
                          }
                        >
                          □
                        </button>
                        <button
                          type="button"
                          aria-label={`Close ${w.title}`}
                          onClick={() =>
                            setOsWindows((prev) => prev.map((x) => (x.id === w.id ? { ...x, open: false, maximized: false } : x)))
                          }
                        >
                          ×
                        </button>
                      </div>
                    </header>

                    <div className="os-window-body">
                      {w.id === 'Terminal' && (
                        <>
                          <div className="os-terminal-log" data-testid="os-terminal-log">
                            {termLines.map((line, i) => (
                              <div key={i}>{line}</div>
                            ))}
                          </div>
                          <form onSubmit={handleTerminalSubmit} style={{ display: 'flex', gap: 6 }}>
                            <input
                              type="text"
                              value={termInput}
                              onChange={(e) => setTermInput(e.target.value)}
                              placeholder="Type help, status, profile low..."
                              style={{ flex: 1 }}
                            />
                            <button type="submit" className="primary">Run</button>
                          </form>
                        </>
                      )}

                      {w.id === 'Notes' && (
                        <>
                          <textarea
                            rows={5}
                            value={notesText}
                            onChange={(e) => {
                              const next = e.target.value;
                              setNotesText(next);
                              try {
                                localStorage.setItem('xaden_os_notes', next);
                              } catch {
                                // ignore storage quota errors
                              }
                            }}
                            style={{ width: '100%', resize: 'vertical' }}
                          />
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            Characters: {notesText.length} • Persisted in localStorage
                          </div>
                        </>
                      )}

                      {w.id === 'Telemetry Monitor' && (
                        <>
                          <div className="list-item"><span>WebGL Backend</span><span>{telemetry.webglBackend}</span></div>
                          <div className="list-item"><span>Active Profile</span><span>{telemetry.profileId}</span></div>
                          <div className="list-item"><span>Frame Rate</span><span>{telemetry.fps ?? 'measuring'} FPS</span></div>
                          <div className="list-item"><span>Draw Calls / Tris</span><span>{telemetry.drawCalls} / {telemetry.triangles}</span></div>
                        </>
                      )}

                      {w.id === 'Scene Studio' && (
                        <>
                          <div className="list-item"><span>Motion State</span><span>{paused ? 'PAUSED' : `LIVE (${timeScale}x)`}</span></div>
                          <div className="btn-row">
                            <button type="button" onClick={() => setPaused((p) => !p)}>{paused ? 'Resume' : 'Pause'}</button>
                            <button type="button" onClick={() => controllerRef.current?.resetCamera()}>Reset Camera</button>
                          </div>
                        </>
                      )}
                    </div>
                  </section>
                ))}

              <nav className="os-dock" aria-label="Spatial OS Taskbar">
                {osWindows.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className={w.open && !w.minimized ? 'active' : ''}
                    onClick={() => focusOsWindow(w.id)}
                  >
                    {w.id}
                  </button>
                ))}
              </nav>
            </div>
          )}
        </div>

        <aside className="sidebar">
          <section className="card">
            <h3>Adaptive Rendering Profile</h3>
            <div className="btn-row">
              {(Object.keys(PROFILE_LABELS) as QualityProfileId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  className={profileId === id ? 'active' : ''}
                  onClick={() => setProfileId(id)}
                >
                  {PROFILE_LABELS[id]}
                </button>
              ))}
            </div>
            <div className="btn-row">
              <button type="button" onClick={() => setPaused((p) => !p)}>
                {paused ? 'Resume' : 'Pause'}
              </button>
              <button type="button" onClick={() => controllerRef.current?.resetCamera()}>
                Reset Camera
              </button>
            </div>
          </section>

          <section className="card">
            <h3>Domain Controls</h3>
            <label>
              Search {APP_BLUEPRINT.domain === 'ecommerce-3d' ? 'Catalog' : 'Entities'}:
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter 3D objects..."
                style={{ width: '100%', marginTop: 4 }}
              />
            </label>
            {APP_BLUEPRINT.domain === 'ecommerce-3d' && categories.length > 1 && (
              <div className="btn-row">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={categoryFilter === cat ? 'active' : ''}
                    onClick={() => setCategoryFilter(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
            <label>
              Simulation Speed ({timeScale}x):
              <input
                type="range"
                min={0}
                max={5}
                step={0.5}
                value={timeScale}
                onChange={(e) => setTimeScale(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </label>
            {showSunControls && (
              <>
                <label>
                  Sun Elevation ({sunDeg}deg):
                  <input
                    type="range"
                    min={10}
                    max={85}
                    value={sunDeg}
                    onChange={(e) => setSunDeg(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </label>
                {APP_BLUEPRINT.domain === 'architecture-viz' && (
                  <label>
                    Sun Azimuth ({sunAzimuthDeg}deg):
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={sunAzimuthDeg}
                      onChange={(e) => setSunAzimuthDeg(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </label>
                )}
              </>
            )}
            {showFinishControls && (
              <div className="btn-row">
                {FINISH_PRESETS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    className={paintHex === preset.hex ? 'active' : ''}
                    onClick={() => setPaintHex(preset.hex)}
                    style={{ borderColor: preset.hex }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <h3>
              {APP_BLUEPRINT.domain === 'ecommerce-3d' ? '3D Catalog' : 'Scene Entities'} ({filteredEntities.length})
            </h3>
            {filteredEntities.map((ent) => (
              <div key={ent.id} className="list-item">
                <button
                  type="button"
                  className={selectedId === ent.id ? 'active' : ''}
                  onClick={() => {
                    setSelectedId(ent.id);
                    controllerRef.current?.focusEntity(ent.id);
                  }}
                >
                  {ent.label}
                </button>
                {(APP_BLUEPRINT.domain === 'ecommerce-3d' || APP_BLUEPRINT.domain === 'configurator') && (
                  <button
                    type="button"
                    className="primary"
                    onClick={() =>
                      addToCart(
                        ent.id,
                        ent.label,
                        Number(ent.metadata.price ?? ent.metadata.basePriceUsd ?? 199)
                      )
                    }
                  >
                    + Add (${Number(ent.metadata.price ?? ent.metadata.basePriceUsd ?? 199)})
                  </button>
                )}
              </div>
            ))}
          </section>

          {selectedEntity && (
            <section className="card" data-testid="entity-inspector">
              <h3>Selected: {selectedEntity.label}</h3>
              {Object.entries(selectedEntity.metadata).map(([k, v]) => (
                <div key={k} className="list-item">
                  <span>{k}</span>
                  <span>{String(v)}</span>
                </div>
              ))}
            </section>
          )}

          {APP_BLUEPRINT.domain === 'desktop-os' && (
            <section className="card" data-testid="desktop-windows">
              <h3>Window Manager ({openOsCount}/{osWindows.length} Active)</h3>
              {osWindows.map((win) => (
                <div key={win.id} className="list-item">
                  <span>{win.id} ({win.open ? (win.minimized ? 'Minimized' : 'Active') : 'Closed'})</span>
                  <button
                    type="button"
                    onClick={() =>
                      win.open && !win.minimized
                        ? setOsWindows((prev) => prev.map((w) => (w.id === win.id ? { ...w, open: false } : w)))
                        : focusOsWindow(win.id)
                    }
                  >
                    {win.open && !win.minimized ? 'Close' : 'Launch'}
                  </button>
                </div>
              ))}
            </section>
          )}

          {(APP_BLUEPRINT.domain === 'ecommerce-3d' || APP_BLUEPRINT.domain === 'configurator' || cart.length > 0 || orderStatus || orders.length > 0) && (
            <section className="card" data-testid="cart-panel">
              <h3>Cart & Orders (${cartTotal})</h3>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Buyer name for order receipt..."
                style={{ width: '100%' }}
              />
              {cart.map((item) => (
                <div key={item.id + item.finish} className="list-item">
                  <span>{item.label} ({item.finish}) × {item.qty}</span>
                  <div className="btn-row">
                    <button type="button" onClick={() => updateCartQty(item.id, item.finish, -1)}>-</button>
                    <button type="button" onClick={() => updateCartQty(item.id, item.finish, 1)}>+</button>
                    <span>${item.price * item.qty}</span>
                  </div>
                </div>
              ))}
              <button type="button" className="primary" onClick={handleCheckout} disabled={cart.length === 0}>
                Place Order (${cartTotal})
              </button>
              {orderStatus && <div style={{ fontSize: '0.78rem', color: '#10b981' }}>{orderStatus}</div>}
              {orders.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }} data-testid="persisted-orders">
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Persisted Orders ({orders.length})</div>
                  {orders.slice(0, 4).map((o) => (
                    <div key={o.orderId} className="list-item">
                      <span>{o.orderId}</span>
                      <span>${o.total}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </aside>
      </main>
    </div>
  );
}
