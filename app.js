// Nexa HomeOS - Core Application Logic (Client Network Engine)

// Global System State
const state = {
  theme: 'dark',
  activeView: 'dashboard',
  selectedRoom: 'all',
  activeScene: 'none',
  waterTankLevel: 65,
  waterPumpRunning: false,
  indoorTemp: 22.5,
  securityArmed: true,
  co2Level: 350,
  geofencingDistance: 2.5,
  voiceLogs: [],
  devices: [],
  rules: [],
  notifications: [],
  maintenanceHealth: [
    { name: 'Refrigerator Compressor', score: 91, label: 'Excellent', lastCheck: 'June 10, 2026' },
    { name: 'Air Conditioner Filter', score: 72, label: 'Service Soon', lastCheck: 'May 04, 2026' },
    { name: 'Irrigation Pump Impeller', score: 85, label: 'Good', lastCheck: 'June 01, 2026' },
    { name: 'Smart Lock Deadbolt', score: 99, label: 'Perfect', lastCheck: 'June 18, 2026' },
    { name: 'CCTV Outdoor Housing', score: 94, label: 'Excellent', lastCheck: 'June 15, 2026' }
  ],
  syncCallbacks: []
};

let isOfflineMode = false;

// Default client side fallback state for Vercel / offline mode
const DEFAULT_FALLBACK_STATE = {
  theme: 'dark',
  activeScene: 'none',
  waterTankLevel: 65,
  waterPumpRunning: false,
  indoorTemp: 22.5,
  securityArmed: true,
  co2Level: 350,
  geofencingDistance: 2.5,
  voiceLogs: [
    { id: 1, sender: 'bot', text: 'Hello Sarah, Nexa AI active. You can type commands here, e.g. "turn on Living Room AC".', time: '12:00 PM' }
  ],
  devices: [
    { id: 'lr-light', name: 'Living Room Light', category: 'light', room: 'livingroom', status: true, value: 75, power: 12, lastActive: '2 mins ago' },
    { id: 'lr-fan', name: 'Living Room Fan', category: 'fan', room: 'livingroom', status: true, value: 3, power: 45, lastActive: 'Active now' },
    { id: 'lr-ac', name: 'Living Room AC', category: 'ac', room: 'livingroom', status: false, value: 22, power: 1200, lastActive: '1 hr ago' },
    { id: 'lr-tv', name: 'Smart TV', category: 'tv', room: 'livingroom', status: false, value: 15, power: 120, lastActive: '3 hrs ago' },
    { id: 'br-light', name: 'Bedroom Lights', category: 'light', room: 'bedroom', status: false, value: 50, power: 18, lastActive: '5 hrs ago' },
    { id: 'br-fan', name: 'Bedroom Fan', category: 'fan', room: 'bedroom', status: false, value: 2, power: 40, lastActive: '5 hrs ago' },
    { id: 'br-ac', name: 'Bedroom AC', category: 'ac', room: 'bedroom', status: true, value: 24, power: 950, lastActive: 'Active now' },
    { id: 'k-fridge', name: 'Smart Refrigerator', category: 'refrigerator', room: 'kitchen', status: true, value: 4, power: 180, lastActive: 'Constant' },
    { id: 'k-oven', name: 'Smart Oven', category: 'oven', room: 'kitchen', status: false, value: 180, power: 1500, lastActive: 'Yesterday' },
    { id: 'k-gas', name: 'Gas & Smoke Detector', category: 'security', room: 'kitchen', status: true, value: 0, power: 2, lastActive: 'Constant' },
    { id: 'bh-heater', name: 'Water Heater', category: 'water', room: 'bathroom', status: false, value: 60, power: 2000, lastActive: '3 hrs ago' },
    { id: 'bh-leak', name: 'Flood Sensor', category: 'security', room: 'bathroom', status: true, value: 0, power: 1, lastActive: 'Constant' },
    { id: 'g-pump', name: 'Irrigation Pump', category: 'water', room: 'garden', status: false, value: 0, power: 750, lastActive: '6 hrs ago' },
    { id: 'g-light', name: 'Outdoor Floodlights', category: 'light', room: 'garden', status: false, value: 80, power: 80, lastActive: '12 hrs ago' },
    { id: 'f-lock', name: 'Main Smart Lock', category: 'security', room: 'livingroom', status: true, value: 0, power: 3, lastActive: 'Constant' },
    { id: 's-cctv', name: 'Main CCTV Camera', category: 'security', room: 'garden', status: true, value: 0, power: 15, lastActive: 'Constant' }
  ],
  rules: [
    { id: 1, trigger: 'Time is 10:00 PM', action: 'Turn ON Outdoor Floodlights', active: true },
    { id: 2, trigger: 'Gas Leakage Detected', action: 'Sound Emergency Alarm', active: true },
    { id: 3, trigger: 'Water Level < 30%', action: 'Start Irrigation Pump', active: false }
  ],
  notifications: [
    { id: 1, type: 'security', title: 'System Armed', desc: 'Nexa HomeOS security system armed and sync active.', time: '10 mins ago', unread: true },
    { id: 2, type: 'energy', title: 'High Power Alert', desc: 'Bedroom AC has been active for 6 hours continuously.', time: '1 hr ago', unread: true },
    { id: 3, type: 'system', title: 'Predictive Service Check', desc: 'Refrigerator compressor health index drops below 80%. Maintenance scheduled.', time: '2 hrs ago', unread: false }
  ]
};

// Local Database manager (Hits REST API endpoints, falls back to localStorage in offline mode)
const NexaDatabase = {
  clear() {
    if (isOfflineMode) {
      localStorage.removeItem('nexa_state');
      location.reload();
    } else {
      fetch('/api/reset', { method: 'POST' })
        .then(() => location.reload())
        .catch(err => console.error("Database reset failed:", err));
    }
  }
};

// Add listener hook to allow mobile.js to watch changes
state.addChangeListener = (callback) => {
  state.syncCallbacks.push(callback);
};

// Notify changes helper: posts to backend state (or replicates locally first)
state.notifyChange = (source) => {
  state.syncCallbacks.forEach(cb => cb(state, source));
  updateDashboardDOM();
};

// WebSocket connection setup
let socket = null;
function initWebSocket() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}`;
  socket = new WebSocket(wsUrl);

  socket.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload.type === 'sync') {
        applyServerSync(payload.data);
      }
    } catch (e) {
      console.error("Failed to parse WebSocket message:", e);
    }
  };

  socket.onclose = () => {
    console.warn("WebSocket channel closed. Retrying connection in 5 seconds...");
    setTimeout(initWebSocket, 5000);
  };
}

// Apply network sync payloads
function applyServerSync(data) {
  state.theme = data.theme || state.theme;
  state.activeScene = data.activeScene || state.activeScene;
  state.waterTankLevel = data.waterTankLevel !== undefined ? data.waterTankLevel : state.waterTankLevel;
  state.waterPumpRunning = data.waterPumpRunning !== undefined ? data.waterPumpRunning : state.waterPumpRunning;
  state.indoorTemp = data.indoorTemp !== undefined ? data.indoorTemp : state.indoorTemp;
  state.securityArmed = data.securityArmed !== undefined ? data.securityArmed : state.securityArmed;
  state.co2Level = data.co2Level !== undefined ? data.co2Level : state.co2Level;
  state.geofencingDistance = data.geofencingDistance !== undefined ? data.geofencingDistance : state.geofencingDistance;
  state.voiceLogs = data.voiceLogs || state.voiceLogs;
  state.devices = data.devices || state.devices;
  state.rules = data.rules || state.rules;
  state.notifications = data.notifications || state.notifications;

  // Sync to local components
  state.notifyChange('server');

  renderAppliances();
  renderRules();
  renderNotifications();
  renderMaintenance();
  renderVoiceConsole();
  renderGeofencingRadar();
}

// Fetch initial REST database state on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  fetch('/api/state')
    .then(res => res.json())
    .then(data => {
      applyServerSync(data);
      initWebSocket();
      initDashboard();
      initCCTVFeed();
    })
    .catch(err => {
      console.warn("Backend REST server not detected. Switching to offline-client simulation mode (Vercel compatible).");
      isOfflineMode = true;
      
      const saved = localStorage.getItem('nexa_state');
      if (saved) {
        try {
          applyServerSync(JSON.parse(saved));
        } catch (e) {
          applyServerSync(DEFAULT_FALLBACK_STATE);
        }
      } else {
        applyServerSync(DEFAULT_FALLBACK_STATE);
      }
      
      initDashboard();
      initCCTVFeed();
      startOfflineSimulation();
    });
});

// View Navigation Router
function switchView(viewId) {
  state.activeView = viewId;
  
  document.querySelectorAll('.sidebar-item').forEach(item => {
    item.classList.remove('active');
    if (item.getAttribute('data-view') === viewId) {
      item.classList.add('active');
    }
  });

  document.querySelectorAll('.dashboard-section').forEach(section => {
    section.classList.add('hidden');
  });
  
  const targetSection = document.getElementById(`sect-${viewId}`);
  if (targetSection) {
    targetSection.classList.remove('hidden');
  }

  if (viewId === 'energy') {
    setTimeout(renderEnergyCharts, 100);
  }
}

// Initialise Dashboard components
function initDashboard() {
  document.querySelectorAll('.sidebar-item').forEach(item => {
    item.addEventListener('click', () => {
      const view = item.getAttribute('data-view');
      switchView(view);
    });
  });

  document.querySelectorAll('.room-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.room-tab').forEach(t => t.classList.remove('active', 'btn-primary'));
      document.querySelectorAll('.room-tab').forEach(t => t.classList.add('btn-secondary'));
      tab.classList.remove('btn-secondary');
      tab.classList.add('btn-primary', 'active');
      state.selectedRoom = tab.getAttribute('data-room');
      renderAppliances();
    });
  });

  const btnAddRule = document.getElementById('btn-add-rule');
  if (btnAddRule) {
    btnAddRule.addEventListener('click', () => {
      const triggerSelect = document.getElementById('rule-trigger');
      const actionSelect = document.getElementById('rule-action');
      const trigger = triggerSelect.options[triggerSelect.selectedIndex].text;
      const action = actionSelect.options[actionSelect.selectedIndex].text;

      if (isOfflineMode) {
        localAddRule(trigger, action);
      } else {
        fetch('/api/rules/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trigger, action })
        });
      }
    });
  }

  // Double trigger full map view cloning
  const fullMapSvg = document.getElementById('floor-plan-full');
  const miniMapSvg = document.getElementById('floor-plan');
  if (fullMapSvg && miniMapSvg) {
    fullMapSvg.innerHTML = miniMapSvg.innerHTML;
  }
}

// Render dynamic appliance cards
function renderAppliances() {
  const container = document.getElementById('appliances-grid');
  if (!container) return;

  container.innerHTML = '';
  
  const filtered = state.devices.filter(d => state.selectedRoom === 'all' || d.room === state.selectedRoom);
  
  filtered.forEach(dev => {
    const card = document.createElement('div');
    card.className = `glass appliance-card ${dev.status ? 'active' : ''} ${dev.category}`;
    card.id = `card-${dev.id}`;
    
    let iconSvg = getCategoryIcon(dev.category);
    let sliderControl = '';
    
    if (dev.category === 'light' || dev.category === 'fan' || dev.category === 'ac' || dev.category === 'tv') {
      let valLabel = '%';
      let min = 0, max = 100;
      if (dev.category === 'ac') { valLabel = '°C'; min = 16; max = 30; }
      if (dev.category === 'fan') { valLabel = ' Speed'; min = 1; max = 5; }
      
      sliderControl = `
        <div class="appliance-slider-container">
          <div class="appliance-slider-label">
            <span>Level</span>
            <span id="slide-val-${dev.id}">${dev.value}${valLabel}</span>
          </div>
          <input type="range" class="range-slider" min="${min}" max="${max}" value="${dev.value}" 
            oninput="handleSliderChange('${dev.id}', this.value)" ${!dev.status ? 'disabled' : ''}>
        </div>
      `;
    }

    card.innerHTML = `
      <div class="appliance-card-top">
        <div class="appliance-icon-wrapper">
          ${iconSvg}
        </div>
        <label class="switch">
          <input type="checkbox" ${dev.status ? 'checked' : ''} onchange="toggleDeviceState('${dev.id}', this.checked)">
          <span class="slider"></span>
        </label>
      </div>
      <div class="appliance-details">
        <h4>${dev.name}</h4>
        <p>${dev.room.toUpperCase()} • ${dev.lastActive}</p>
      </div>
      ${sliderControl}
      <div class="appliance-metrics">
        <span>Usage: ${dev.status ? dev.power : 0} W</span>
        <span>Health: 95%</span>
      </div>
    `;
    container.appendChild(card);
  });
}

function getCategoryIcon(cat) {
  switch (cat) {
    case 'light':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/></svg>`;
    case 'fan':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v7M12 15v7M2 12h7M15 12h7"/></svg>`;
    case 'ac':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M6 10h12M6 14h12M10 17v4M14 17v4"/></svg>`;
    case 'tv':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="15" rx="2"/><path d="M12 18v4M8 22h8M12 3L9 1M12 3l3-2"/></svg>`;
    case 'refrigerator':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M5 10h14M9 6v1M9 15v2"/></svg>`;
    case 'oven':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h12M6 12h12M10 16h4"/></svg>`;
    case 'water':
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22a7 7 0 0 0 7-7c0-4.3-7-11-7-11S5 10.7 5 15a7 7 0 0 0 7 7z"/></svg>`;
    case 'security':
    default:
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;
  }
}

// Post triggers back to REST API
function toggleDeviceState(id, checked) {
  if (isOfflineMode) {
    const dev = state.devices.find(d => d.id === id);
    if (dev) {
      dev.status = checked;
      dev.lastActive = checked ? 'Active now' : 'Just turned off';
      if (id === 'g-pump') {
        state.waterPumpRunning = checked;
        handleOfflinePumpStateUpdate(checked);
      }
      if (id === 's-cctv') {
        state.securityArmed = checked;
      }
      localStorage.setItem('nexa_state', JSON.stringify(state));
      state.notifyChange('web');
    }
  } else {
    fetch('/api/device/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: checked })
    });

    // Optimistic UI updates
    const dev = state.devices.find(d => d.id === id);
    if (dev) {
      dev.status = checked;
      const card = document.getElementById(`card-${id}`);
      if (card) {
        if (checked) card.classList.add('active');
        else card.classList.remove('active');
      }
    }
  }
}

function handleSliderChange(id, value) {
  if (isOfflineMode) {
    const dev = state.devices.find(d => d.id === id);
    if (dev) {
      dev.value = parseInt(value);
      localStorage.setItem('nexa_state', JSON.stringify(state));
      state.notifyChange('web');
    }
  } else {
    fetch('/api/device/slider', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, value: parseInt(value) })
    });

    const dev = state.devices.find(d => d.id === id);
    if (dev) {
      dev.value = parseInt(value);
      const valSpan = document.getElementById('slide-val-' + id);
      if (valSpan) {
        let suffix = '%';
        if (dev.category === 'ac') suffix = '°C';
        if (dev.category === 'fan') suffix = ' Speed';
        valSpan.innerText = value + suffix;
      }
    }
  }
}

function activateScene(sceneName) {
  if (isOfflineMode) {
    localActivateScene(sceneName);
  } else {
    fetch('/api/scene/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: sceneName })
    });

    state.activeScene = sceneName;
    document.querySelectorAll('.scene-card').forEach(card => {
      card.classList.remove('active');
      if (card.getAttribute('data-scene') === sceneName) {
        card.classList.add('active');
      }
    });
  }
}

function toggleWaterPump(checked) {
  toggleDeviceState('g-pump', checked);
}

function toggleRuleState(id, checked) {
  if (isOfflineMode) {
    const rule = state.rules.find(r => r.id === parseInt(id));
    if (rule) {
      rule.active = checked;
      localStorage.setItem('nexa_state', JSON.stringify(state));
      state.notifyChange('web');
    }
  } else {
    fetch('/api/rules/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: parseInt(id), active: checked })
    });
  }
}

// Render dynamic rules list
function renderRules() {
  const container = document.getElementById('rules-list-container');
  if (!container) return;
  
  container.innerHTML = '';
  state.rules.forEach(rule => {
    const item = document.createElement('div');
    item.className = 'glass-glow glass rule-builder-row';
    item.style.padding = '12px';
    item.style.borderRadius = '10px';
    item.style.justifyContent = 'space-between';
    
    item.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:4px;">
        <span style="font-weight:600; color:var(--text-primary);">IF: ${rule.trigger}</span>
        <span style="font-size:0.8rem; color:var(--accent-cyan);">THEN: ${rule.action}</span>
      </div>
      <label class="switch">
        <input type="checkbox" ${rule.active ? 'checked' : ''} onchange="toggleRuleState(${rule.id}, this.checked)">
        <span class="slider"></span>
      </label>
    `;
    container.appendChild(item);
  });
}

// Render Notifications
function renderNotifications() {
  const container = document.getElementById('notif-list-container');
  const badge = document.getElementById('notif-badge');
  if (!container) return;

  container.innerHTML = '';
  const unreadCount = state.notifications.filter(n => n.unread).length;
  
  if (badge) {
    badge.style.display = unreadCount > 0 ? 'block' : 'none';
  }

  state.notifications.forEach(notif => {
    const item = document.createElement('div');
    item.className = `notif-item ${notif.unread ? 'unread' : ''}`;
    
    let iconColor = 'text-success';
    if (notif.type === 'security') iconColor = 'text-danger';
    if (notif.type === 'energy') iconColor = 'text-warning';
    
    item.innerHTML = `
      <div class="notif-icon ${iconColor}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0"/></svg>
      </div>
      <div class="notif-text">
        <h5>${notif.title}</h5>
        <p>${notif.desc}</p>
      </div>
      <span class="notif-time">${notif.time}</span>
    `;
    container.appendChild(item);
  });
}

// Render Maintenance Module
function renderMaintenance() {
  const container = document.getElementById('maintenance-container');
  if (!container) return;

  container.innerHTML = '';
  state.maintenanceHealth.forEach(item => {
    const card = document.createElement('div');
    card.className = 'glass';
    card.style.padding = '14px';
    card.style.display = 'flex';
    card.style.alignItems = 'center';
    card.style.justifyContent = 'space-between';
    card.style.borderRadius = '12px';

    const dashArray = 2 * Math.PI * 28;
    const offset = dashArray - (item.score / 100) * dashArray;
    let strokeColor = 'var(--accent-green)';
    if (item.score < 80) strokeColor = 'var(--accent-amber)';
    if (item.score < 60) strokeColor = 'var(--accent-red)';

    card.innerHTML = `
      <div>
        <h5 style="margin-bottom: 2px;">${item.name}</h5>
        <p style="font-size:0.75rem; color:var(--text-muted);">Last Check: ${item.lastCheck} • ${item.label}</p>
      </div>
      <div class="health-circle-wrapper" style="position:relative;">
        <svg class="health-circle-svg">
          <circle class="health-circle-bg" cx="35" cy="35" r="28"></circle>
          <circle class="health-circle-progress" cx="35" cy="35" r="28" 
            stroke="${strokeColor}" stroke-dasharray="${dashArray}" stroke-dashoffset="${offset}"></circle>
        </svg>
        <span style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); font-size:0.75rem; font-weight:700;">${item.score}%</span>
      </div>
    `;
    container.appendChild(card);
  });
}

// Main overview panels updater
function updateDashboardDOM() {
  const totalCount = state.devices.length;
  const activeCount = state.devices.filter(d => d.status).length;
  const powerToday = state.devices.reduce((acc, curr) => acc + (curr.status ? curr.power : 0), 0) / 1000 * 24;
  
  const spanTotal = document.getElementById('stat-total-devices');
  const spanActive = document.getElementById('stat-active-devices');
  const spanPower = document.getElementById('stat-power-today');
  const spanTemp = document.getElementById('stat-indoor-temp');
  const spanSecurity = document.getElementById('stat-security-status');
  const spanWater = document.getElementById('stat-water-level');

  if (spanTotal) spanTotal.innerText = totalCount;
  if (spanActive) spanActive.innerText = activeCount;
  if (spanPower) spanPower.innerText = powerToday.toFixed(1) + ' kWh';
  if (spanTemp) spanTemp.innerText = state.indoorTemp.toFixed(1) + ' °C';
  if (spanSecurity) {
    spanSecurity.innerText = state.securityArmed ? 'SECURE' : 'UNARMED';
    spanSecurity.className = `stat-card-value ${state.securityArmed ? 'text-success' : 'text-warning'}`;
  }
  if (spanWater) spanWater.innerText = state.waterTankLevel + '%';

  updateSvgFloorMap();
  updateWaterTankUI();
}

function updateSvgFloorMap() {
  const mapSvg = document.getElementById('floor-plan');
  if (!mapSvg) return;

  state.devices.forEach(dev => {
    const dot = mapSvg.querySelector(`.device-dot[data-dev="${dev.id}"]`);
    if (dot) {
      if (dev.status) dot.classList.add('active');
      else dot.classList.remove('active');
    }
  });

  // Keep full map view synced too
  const fullMapSvg = document.getElementById('floor-plan-full');
  if (fullMapSvg && fullMapSvg.children.length > 0) {
    state.devices.forEach(dev => {
      const dot = fullMapSvg.querySelector(`.device-dot[data-dev="${dev.id}"]`);
      if (dot) {
        if (dev.status) dot.classList.add('active');
        else dot.classList.remove('active');
      }
    });
  }
}

function handleFloorPlanClick(devId) {
  const dev = state.devices.find(d => d.id === devId);
  if (dev) {
    toggleDeviceState(devId, !dev.status);
  }
}

function updateWaterTankUI() {
  const tank = document.getElementById('water-liquid-level');
  const levelText = document.getElementById('water-tank-text');
  const btnPump = document.getElementById('btn-toggle-pump');
  
  if (tank) tank.style.height = `${state.waterTankLevel}%`;
  if (levelText) levelText.innerText = `${state.waterTankLevel}%`;
  if (btnPump) {
    if (state.waterPumpRunning) {
      btnPump.innerText = 'Stop Pump Motor';
      btnPump.className = 'btn btn-primary glass-glow';
    } else {
      btnPump.innerText = 'Start Pump Motor';
      btnPump.className = 'btn btn-secondary';
    }
  }
}

// CCTV Scan Canvas with device camera
let videoEl = null;
let webcamStream = null;

function startWebcam() {
  if (videoEl) return;
  videoEl = document.createElement('video');
  videoEl.autoplay = true;
  videoEl.playsInline = true;
  videoEl.muted = true;

  navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } })
    .then(stream => {
      webcamStream = stream;
      videoEl.srcObject = stream;
      videoEl.play();
    })
    .catch(err => {
      console.warn("Webcam access denied or unavailable. Falling back to wireframe simulation.", err);
    });
}

function initCCTVFeed() {
  startWebcam();
  
  const canvas = document.getElementById('cctv-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  
  let frame = 0;
  function drawFrame() {
    if (!state.securityArmed) {
      ctx.fillStyle = '#060a14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '16px Outfit';
      ctx.fillText('CAMERA FEED OFFLINE', canvas.width/2 - 80, canvas.height/2);
    } else {
      if (webcamStream && videoEl && videoEl.readyState === videoEl.HAVE_ENOUGH_DATA) {
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(0, 242, 254, 0.06)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        ctx.fillStyle = '#050c18';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = 'rgba(0, 242, 254, 0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(50, 200); ctx.lineTo(150, 100); ctx.lineTo(350, 100); ctx.lineTo(450, 200);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(150, 100); ctx.lineTo(150, 280);
        ctx.moveTo(350, 100); ctx.lineTo(350, 280);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(255,255,255,0.01)';
      for (let i = 0; i < 200; i++) {
        const rx = Math.random() * canvas.width;
        const ry = Math.random() * canvas.height;
        ctx.fillRect(rx, ry, 1.5, 1.5);
      }

      frame++;
      const scanY = (frame % 300) * (canvas.height / 300);
      ctx.strokeStyle = 'rgba(0, 242, 254, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, scanY);
      ctx.lineTo(canvas.width, scanY);
      ctx.stroke();

      if (frame % 400 > 250) {
        ctx.strokeStyle = 'var(--accent-amber)';
        ctx.lineWidth = 2;
        ctx.strokeRect(200, 120, 60, 100);
        ctx.fillStyle = 'var(--accent-amber)';
        ctx.font = '10px Courier New';
        ctx.fillText('WARNING: MOTION DETECTED', 200, 110);
        
        if (frame % 400 === 251) {
          addSecurityLog('Motion alert', 'Backyard perimeter entry detected.', true);
        }
      }

      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(canvas.width/2 - 10, canvas.height/2); ctx.lineTo(canvas.width/2 + 10, canvas.height/2);
      ctx.moveTo(canvas.width/2, canvas.height/2 - 10); ctx.lineTo(canvas.width/2, canvas.height/2 + 10);
      ctx.stroke();
    }

    const mobileCanvas = document.getElementById('m-cctv-canvas');
    if (mobileCanvas) {
      const mCtx = mobileCanvas.getContext('2d');
      if (!state.securityArmed) {
        mCtx.fillStyle = '#060a14';
        mCtx.fillRect(0, 0, mobileCanvas.width, mobileCanvas.height);
        mCtx.fillStyle = '#94a3b8';
        mCtx.font = '10px Outfit';
        mCtx.fillText('FEED OFFLINE', mobileCanvas.width/2 - 35, mobileCanvas.height/2);
      } else {
        if (webcamStream && videoEl && videoEl.readyState === videoEl.HAVE_ENOUGH_DATA) {
          mCtx.drawImage(videoEl, 0, 0, mobileCanvas.width, mobileCanvas.height);
          mCtx.fillStyle = 'rgba(0, 242, 254, 0.06)';
          mCtx.fillRect(0, 0, mobileCanvas.width, mobileCanvas.height);
        } else {
          mCtx.fillStyle = '#050c18';
          mCtx.fillRect(0, 0, mobileCanvas.width, mobileCanvas.height);
          mCtx.strokeStyle = 'rgba(0, 242, 254, 0.1)';
          mCtx.lineWidth = 1;
          mCtx.beginPath();
          mCtx.moveTo(30, 120); mCtx.lineTo(90, 60); mCtx.lineTo(210, 60); mCtx.lineTo(270, 120);
          mCtx.stroke();
        }

        const mScanY = (frame % 300) * (mobileCanvas.height / 300);
        mCtx.strokeStyle = 'rgba(0, 242, 254, 0.2)';
        mCtx.lineWidth = 1;
        mCtx.beginPath();
        mCtx.moveTo(0, mScanY);
        mCtx.lineTo(mobileCanvas.width, mScanY);
        mCtx.stroke();
      }
    }

    requestAnimationFrame(drawFrame);
  }
  drawFrame();
}

function addSecurityLog(type, details, critical = false) {
  const container = document.getElementById('security-log-container');
  if (!container) return;

  const item = document.createElement('div');
  item.className = `security-log-item ${critical ? 'critical' : ''}`;
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  
  item.innerHTML = `
    <span>[${timeStr}] <strong>${type}</strong>: ${details}</span>
    <span class="${critical ? 'text-danger' : 'text-success'}">${critical ? 'CRITICAL' : 'OK'}</span>
  `;
  container.insertBefore(item, container.firstChild);
}

function triggerEmergencySOS() {
  alert('Emergency SOS Signal Sent! Nexa HomeOS is notifying security services and locking all access doors.');
  fetch('/api/scene/activate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'vacation' })
  });
}

// Render dynamic charts SVG paths
function renderEnergyCharts() {
  const lineChart = document.getElementById('energy-line-chart');
  const barChart = document.getElementById('energy-bar-chart');
  
  if (lineChart) {
    const activeCount = state.devices.filter(d => d.status).length;
    const baseCurve = [20, 25, 45, 30, 20, 48, 65, 80, 50, 40, 30, 22];
    const scaledPoints = baseCurve.map(pt => pt + (activeCount * 4));
    
    let pathD = `M 0,${150 - scaledPoints[0]} `;
    let fillD = `M 0,${150 - scaledPoints[0]} `;
    
    const stepX = 400 / 11;
    for (let i = 1; i < scaledPoints.length; i++) {
      const x = i * stepX;
      const y = 150 - scaledPoints[i];
      pathD += `L ${x.toFixed(1)},${y.toFixed(1)} `;
      fillD += `L ${x.toFixed(1)},${y.toFixed(1)} `;
    }
    
    fillD += `L 400,180 L 0,180 Z`;
    
    const pathEl = lineChart.querySelector('.chart-path');
    const fillEl = lineChart.querySelector('.chart-fill');
    
    if (pathEl) pathEl.setAttribute('d', pathD);
    if (fillEl) fillEl.setAttribute('d', fillD);
  }

  if (barChart) {
    const bars = barChart.querySelectorAll('.bar-chart-rect');
    const activeCount = state.devices.filter(d => d.status).length;
    
    bars.forEach((bar, index) => {
      const heights = [40, 55, 35, 70, 90, 80, 45];
      const scaledHeight = heights[index] + (activeCount * 5);
      bar.setAttribute('height', scaledHeight);
      bar.setAttribute('y', 160 - scaledHeight);
    });
  }
}

// Theme toggler
function toggleGlobalTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.body.setAttribute('data-theme', state.theme);
  
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    themeBtn.innerHTML = state.theme === 'dark' 
      ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>`
      : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  }

  renderAppliances();
  renderRules();
  renderMaintenance();
}

// Render the scrollable voice query logs console
function renderVoiceConsole() {
  const container = document.getElementById('voice-console-log');
  if (!container) return;

  container.innerHTML = '';
  state.voiceLogs.forEach(log => {
    const item = document.createElement('div');
    item.className = `voice-log-item ${log.sender}`;
    item.innerHTML = `
      <span class="voice-log-time">${log.time}</span>
      <span class="voice-log-text">${log.text}</span>
    `;
    container.appendChild(item);
  });
  
  // Scroll automatically to latest entry
  container.scrollTop = container.scrollHeight;
}

// Trigger simulated sound waves and post query
function submitVoiceCommand() {
  const inputEl = document.getElementById('voice-input-text');
  if (!inputEl) return;

  const val = inputEl.value.trim();
  if (!val) return;
  inputEl.value = '';

  // Trigger animations
  const waveBars = document.querySelectorAll('#voice-waves .voice-bar');
  waveBars.forEach(bar => bar.classList.add('active-wave'));

  if (isOfflineMode) {
    const cmd = val.toLowerCase().trim();
    let responseText = "I'm not sure how to process that command. Try 'turn on Bedroom Lights' or 'activate Work Mode'.";
    let actionTaken = false;

    // 1. Toggles: turn on/off devices
    if (cmd.includes('turn on') || cmd.includes('switch on') || cmd.includes('start')) {
      const target = cmd.replace('turn on', '').replace('switch on', '').replace('start', '').trim();
      const dev = state.devices.find(d => d.name.toLowerCase().includes(target) || d.id.toLowerCase() === target);
      if (dev) {
        dev.status = true;
        dev.lastActive = 'Active now';
        if (dev.id === 'g-pump') {
          state.waterPumpRunning = true;
          handleOfflinePumpStateUpdate(true);
        }
        responseText = `I've switched ON the ${dev.name}.`;
        actionTaken = true;
      } else {
        responseText = `I couldn't find a device matching "${target}".`;
      }
    } else if (cmd.includes('turn off') || cmd.includes('switch off') || cmd.includes('stop')) {
      const target = cmd.replace('turn off', '').replace('switch off', '').replace('stop', '').trim();
      const dev = state.devices.find(d => d.name.toLowerCase().includes(target) || d.id.toLowerCase() === target);
      if (dev) {
        dev.status = false;
        dev.lastActive = 'Just turned off';
        if (dev.id === 'g-pump') {
          state.waterPumpRunning = false;
          handleOfflinePumpStateUpdate(false);
        }
        responseText = `I've switched OFF the ${dev.name}.`;
        actionTaken = true;
      } else {
        responseText = `I couldn't find a device matching "${target}".`;
      }
    }
    // 2. Scenes: activate scene
    else if (cmd.includes('scene') || cmd.includes('mode')) {
      let sceneName = null;
      if (cmd.includes('morning')) sceneName = 'morning';
      else if (cmd.includes('movie')) sceneName = 'movie';
      else if (cmd.includes('night')) sceneName = 'night';
      else if (cmd.includes('vacation') || cmd.includes('away')) sceneName = 'vacation';
      else if (cmd.includes('work')) sceneName = 'work';

      if (sceneName) {
        localActivateScene(sceneName);
        responseText = `Understood. Activating the ${sceneName.toUpperCase()} scene parameters now.`;
        actionTaken = true;
      } else {
        responseText = `I couldn't find an environment scene for that name. Available scenes are Morning, Movie, Night, Work, and Vacation.`;
      }
    }
    // 3. Status queries
    else if (cmd.includes('status') || cmd.includes('temperature') || cmd.includes('temp')) {
      responseText = `Nexa HomeOS status: Indoor temperature is ${state.indoorTemp.toFixed(1)}°C. Reserve water tank is at ${state.waterTankLevel}%.`;
      actionTaken = true;
    }

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    state.voiceLogs.push({ id: state.voiceLogs.length + 1, sender: 'user', text: val, time: timeStr });
    state.voiceLogs.push({ id: state.voiceLogs.length + 2, sender: 'bot', text: responseText, time: timeStr });

    if (state.voiceLogs.length > 20) {
      state.voiceLogs = state.voiceLogs.slice(-20);
    }

    if (actionTaken) {
      localAddNotification('system', 'Voice Control', `Voice instruction: "${val}" parsed successfully.`);
    }

    localStorage.setItem('nexa_state', JSON.stringify(state));
    applyServerSync(state);

    setTimeout(() => {
      waveBars.forEach(bar => bar.classList.remove('active-wave'));
    }, 1500);
  } else {
    fetch('/api/voice/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: val })
    })
    .then(res => res.json())
    .then(data => {
      applyServerSync(data);
      // Keep waves animating slightly, then stop
      setTimeout(() => {
        waveBars.forEach(bar => bar.classList.remove('active-wave'));
      }, 1500);
    })
    .catch(err => {
      console.error("Failed to parse voice command:", err);
      waveBars.forEach(bar => bar.classList.remove('active-wave'));
    });
  }
}

// Render Geofencing Radar user dot and slider
function renderGeofencingRadar() {
  const distValEl = document.getElementById('geofencing-dist-val');
  const sliderEl = document.getElementById('geofencing-slider');
  const userGroup = document.getElementById('radar-user-group');

  if (distValEl) {
    distValEl.innerText = `${state.geofencingDistance.toFixed(1)} km`;
  }

  if (sliderEl) {
    sliderEl.value = Math.round(state.geofencingDistance * 10);
  }

  if (userGroup) {
    const maxRadius = 70; // bounds of outer radar ring
    // Scale distance (0 to 5km) to SVG radius (0 to 70px)
    const radius = Math.min((state.geofencingDistance / 5.0) * maxRadius, maxRadius);

    // Position marker at a neat angle (e.g. 45 degrees)
    const dx = radius * 0.707;
    const dy = -radius * 0.707;
    userGroup.setAttribute('transform', `translate(${dx.toFixed(1)}, ${dy.toFixed(1)})`);
  }
}

// Post simulated geofence distance slide updates
function updateGeofencingDistance(val) {
  const dist = parseFloat(val);
  const oldDist = state.geofencingDistance;
  state.geofencingDistance = dist;
  renderGeofencingRadar(); // Optimistic visual feedback

  if (isOfflineMode) {
    // Trigger checks
    if (dist < 0.1 && oldDist >= 0.1) {
      if (state.securityArmed) {
        state.securityArmed = false;
        const lock = state.devices.find(d => d.id === 'f-lock');
        if (lock) lock.status = false;
        localAddNotification('security', 'Welcome Home!', 'Geofencing Trigger: Sarah arrived home. Locks disengaged & security perimeter disarmed.');
      }
    } else if (dist > 1.0 && oldDist <= 1.0) {
      if (!state.securityArmed) {
        state.securityArmed = true;
        const lock = state.devices.find(d => d.id === 'f-lock');
        if (lock) lock.status = true;
        localAddNotification('security', 'System Armed', 'Geofencing Trigger: User left home perimeter. Main lock secured and perimeter armed.');
      }
    }
    localStorage.setItem('nexa_state', JSON.stringify(state));
    applyServerSync(state);
  } else {
    fetch('/api/geofencing/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ distance: dist })
    })
    .then(res => res.json())
    .then(data => {
      applyServerSync(data);
    })
    .catch(err => console.error("Geofence distance update failed:", err));
  }
}

// ========================================================
// OFFLINE MODE CLIENT SIDE LOGIC ENGINE
// ========================================================

// Local helper: add notification
function localAddNotification(type, title, desc) {
  state.notifications.unshift({
    id: state.notifications.length + 1,
    type,
    title,
    desc,
    time: 'Just now',
    unread: true
  });
}

// Local helper: add rule
function localAddRule(trigger, action) {
  const newRule = {
    id: state.rules.length + 1,
    trigger,
    action,
    active: true
  };
  state.rules.push(newRule);
  localAddNotification('system', 'Automation Added', `New trigger rule registered.`);
  localStorage.setItem('nexa_state', JSON.stringify(state));
  applyServerSync(state);
}

// Local helper: activate scene
function localActivateScene(name) {
  state.activeScene = name;

  const setStatus = (id, status, value = null) => {
    const d = state.devices.find(dev => dev.id === id);
    if (d) {
      d.status = status;
      if (value !== null) d.value = value;
    }
  };

  if (name === 'morning') {
    setStatus('lr-light', true, 60);
    setStatus('br-light', true, 30);
    setStatus('lr-ac', false);
    setStatus('br-ac', false);
    setStatus('g-pump', true);
    state.waterPumpRunning = true;
    handleOfflinePumpStateUpdate(true);
  } else if (name === 'movie') {
    setStatus('lr-light', true, 15);
    setStatus('lr-tv', true, 35);
    setStatus('lr-ac', true, 21);
    setStatus('lr-fan', true, 2);
  } else if (name === 'night') {
    setStatus('lr-light', false);
    setStatus('br-light', false);
    setStatus('g-light', true, 80);
    setStatus('f-lock', true);
    setStatus('br-ac', true, 24);
  } else if (name === 'vacation') {
    state.devices.forEach(d => {
      if (d.category !== 'security' && d.id !== 'k-fridge') {
        d.status = false;
      }
    });
    setStatus('f-lock', true);
    setStatus('s-cctv', true);
    state.securityArmed = true;
  } else if (name === 'work') {
    setStatus('lr-light', false);
    setStatus('br-light', true, 80);
    setStatus('lr-ac', false);
    setStatus('br-ac', true, 23);
  }

  localAddNotification('system', 'Scene Activated', `${name.charAt(0).toUpperCase() + name.slice(1)} Mode loaded.`);
  localStorage.setItem('nexa_state', JSON.stringify(state));
  applyServerSync(state);
}

// Local helper: offline pump motor timer
let offlineWaterInterval = null;
function handleOfflinePumpStateUpdate(start) {
  if (start) {
    if (offlineWaterInterval) clearInterval(offlineWaterInterval);
    offlineWaterInterval = setInterval(() => {
      if (state.waterTankLevel < 100) {
        state.waterTankLevel += 2;
        if (state.waterTankLevel >= 100) {
          state.waterTankLevel = 100;
          state.waterPumpRunning = false;
          const pump = state.devices.find(d => d.id === 'g-pump');
          if (pump) pump.status = false;
          localAddNotification('system', 'Tank Overflow Block', 'Water level reached 100%. Motor shut off automatically.');
          clearInterval(offlineWaterInterval);
          offlineWaterInterval = null;
        }
        localStorage.setItem('nexa_state', JSON.stringify(state));
        applyServerSync(state);
      }
    }, 1500);
  } else {
    if (offlineWaterInterval) {
      clearInterval(offlineWaterInterval);
      offlineWaterInterval = null;
    }
  }
}

// Local helper: offline background simulator loop (every 5 seconds)
function startOfflineSimulation() {
  setInterval(() => {
    // 1. Temperature variation drift
    const acActive = state.devices.some(d => d.id.includes('ac') && d.status);
    if (acActive) {
      state.indoorTemp -= 0.05;
      if (state.indoorTemp < 20.0) state.indoorTemp = 20.0;
    } else {
      state.indoorTemp += 0.05;
      if (state.indoorTemp > 25.5) state.indoorTemp = 25.5;
    }

    // 2. Water level slow draining
    if (!state.waterPumpRunning && state.waterTankLevel > 10) {
      if (Math.random() > 0.7) {
        state.waterTankLevel -= 1;
      }
    }

    // 3. Automation triggers
    state.rules.forEach(rule => {
      if (!rule.active) return;

      if (rule.trigger.includes('Time is 10:00 PM')) {
        const gLight = state.devices.find(d => d.id === 'g-light');
        if (gLight && !gLight.status) {
          gLight.status = true;
          localAddNotification('security', 'Rule Fired', 'Timer Rule: Outdoor Floodlights switched ON.');
        }
      }
      if (rule.trigger.includes('Water Level < 30%') && state.waterTankLevel < 30) {
        const pump = state.devices.find(d => d.id === 'g-pump');
        if (pump && !pump.status) {
          pump.status = true;
          state.waterPumpRunning = true;
          handleOfflinePumpStateUpdate(true);
          localAddNotification('system', 'Rule Fired', 'Water pump activated: Tank level below 30%.');
        }
      }
    });

    localStorage.setItem('nexa_state', JSON.stringify(state));
    applyServerSync(state);
  }, 5000);
}
