// Nexa HomeOS - Mobile App Emulator Logic

// Mobile Specific State
const mobileState = {
  currentScreen: 'splash',
  isLoggedIn: false
};

document.addEventListener('DOMContentLoaded', () => {
  initMobileEmulator();
});

// Initialise Mobile UI
function initMobileEmulator() {
  // Listen for global state updates (sync web changes to mobile UI)
  if (typeof state !== 'undefined') {
    state.addChangeListener((appState, source) => {
      if (source === 'web') {
        syncStateToMobile(appState);
      }
    });
  }

  // Set up screen navigation listeners
  document.querySelectorAll('.phone-nav-item').forEach(item => {
    item.addEventListener('click', () => {
      if (!mobileState.isLoggedIn) return; // Prevent navigation before login
      const targetScreen = item.getAttribute('data-screen');
      mobileNavigate(targetScreen);
    });
  });

  // Simulated Splash Screen timeout
  setTimeout(() => {
    mobileNavigate('login');
  }, 2500);

  // Set up login buttons
  const btnLogin = document.getElementById('m-btn-login');
  if (btnLogin) {
    btnLogin.addEventListener('click', () => {
      performMobileLogin();
    });
  }

  const btnFaceID = document.getElementById('m-faceid');
  if (btnFaceID) {
    btnFaceID.addEventListener('click', () => {
      performMobileLogin();
    });
  }
}

// Mobile Screen Navigation Router
function mobileNavigate(screenId) {
  mobileState.currentScreen = screenId;
  
  // Hide all screens
  document.querySelectorAll('.mobile-screen').forEach(screen => {
    screen.classList.remove('active');
  });

  // Show target screen
  const target = document.getElementById(`m-screen-${screenId}`);
  if (target) {
    target.classList.add('active');
  }

  // Update navigation items state
  document.querySelectorAll('.phone-nav-item').forEach(item => {
    item.classList.remove('active');
    if (item.getAttribute('data-screen') === screenId) {
      item.classList.add('active');
    }
  });

  // Render specific screens dynamically on navigation
  if (screenId === 'home') {
    renderMobileDashboard();
  } else if (screenId === 'devices') {
    renderMobileDevices();
  } else if (screenId === 'analytics') {
    renderMobileAnalytics();
  } else if (screenId === 'security') {
    renderMobileSecurity();
  } else if (screenId === 'profile') {
    renderMobileProfile();
  }
}

// Log in transition
function performMobileLogin() {
  const usernameInput = document.getElementById('m-login-username');
  const passwordInput = document.getElementById('m-login-password');
  const username = usernameInput ? usernameInput.value.trim() : '';
  const password = passwordInput ? passwordInput.value.trim() : '';

  if (!username || !password) {
    alert('Please enter your username and password.');
    return;
  }

  // Store logged-in user name for display
  mobileState.isLoggedIn = true;
  mobileState.userName = username;

  // Update greeting header
  const helloEl = document.getElementById('m-hello-name');
  if (helloEl) helloEl.textContent = 'Hello ' + username;

  mobileNavigate('home');
  // Reveal bottom nav bar inside phone
  const navBar = document.getElementById('m-phone-nav-bar');
  if (navBar) {
    navBar.classList.remove('hidden');
  }
}


// Bidirectional Synchronization: Sync Web State into Mobile UI
function syncStateToMobile(appState) {
  if (!mobileState.isLoggedIn) return;

  // Refresh current visible screen data
  if (mobileState.currentScreen === 'home') {
    renderMobileDashboard();
  } else if (mobileState.currentScreen === 'devices') {
    renderMobileDevices();
  } else if (mobileState.currentScreen === 'analytics') {
    renderMobileAnalytics();
  } else if (mobileState.currentScreen === 'security') {
    renderMobileSecurity();
  } else if (mobileState.currentScreen === 'profile') {
    renderMobileProfile();
  }
}

// Update state on interactive mobile action -> replicates to web via backend API
function mobileToggleDevice(id, checked) {
  fetch('/api/device/toggle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, status: checked })
  });

  if (typeof state !== 'undefined') {
    const dev = state.devices.find(d => d.id === id);
    if (dev) {
      dev.status = checked;
      dev.lastActive = checked ? 'Active now' : 'Just turned off';
      
      if (id === 'g-pump') {
        state.waterPumpRunning = checked;
      }
      if (id === 's-cctv') {
        state.securityArmed = checked;
      }

      state.notifyChange('mobile');
    }
  }
}

// ----------------------------------------------------
// MOBILE SCREENS RENDER ENGINE
// ----------------------------------------------------

// 1. Mobile Home Screen Dashboard
function renderMobileDashboard() {
  // Update status summary text
  const activeCount = state.devices.filter(d => d.status).length;
  const powerToday = state.devices.reduce((acc, curr) => acc + (curr.status ? curr.power : 0), 0) / 1000 * 24;
  
  const spanActive = document.getElementById('m-active-count');
  const spanPower = document.getElementById('m-power-count');
  const spanWater = document.getElementById('m-water-count');
  const spanTemp = document.getElementById('m-temp-count');

  if (spanActive) spanActive.innerText = activeCount;
  if (spanPower) spanPower.innerText = powerToday.toFixed(1) + ' kWh';
  if (spanWater) spanWater.innerText = state.waterTankLevel + '%';
  if (spanTemp) spanTemp.innerText = state.indoorTemp.toFixed(1) + ' °C';

  // Render Horizontal scrolling Quick Toggles
  const container = document.getElementById('m-quick-scroll-list');
  if (container) {
    container.innerHTML = '';
    
    // Pick 5 top controllable devices
    const quickDevs = state.devices.filter(d => ['lr-light', 'br-ac', 'lr-fan', 'g-pump', 'f-lock'].includes(d.id));
    
    quickDevs.forEach(dev => {
      const card = document.createElement('div');
      card.className = `glass mobile-quick-card ${dev.status ? 'active' : ''} ${dev.category}`;
      card.innerHTML = `
        <div class="mobile-quick-icon">
          ${getCategoryIcon(dev.category)}
        </div>
        <span class="mobile-quick-name">${dev.name.split(' ')[0]} ${dev.name.split(' ')[1] || ''}</span>
      `;
      
      // Tap triggers toggle
      card.addEventListener('click', () => {
        mobileToggleDevice(dev.id, !dev.status);
      });
      container.appendChild(card);
    });
  }

  // Security Status Banner
  const secBanner = document.getElementById('m-sec-banner');
  if (secBanner) {
    secBanner.className = `glass ${state.securityArmed ? 'badge-success' : 'badge-warning'}`;
    secBanner.style.padding = '12px';
    secBanner.style.borderRadius = '12px';
    secBanner.style.display = 'flex';
    secBanner.style.justifyContent = 'space-between';
    secBanner.style.alignItems = 'center';
    secBanner.style.cursor = 'pointer';
    
    secBanner.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        <span style="font-weight:600; font-size:0.75rem;">Security: ${state.securityArmed ? 'ARMED' : 'DISARMED'}</span>
      </div>
      <span style="font-size:0.7rem; text-decoration:underline;">Manage</span>
    `;
    
    secBanner.onclick = () => mobileNavigate('security');
  }
}

// 2. Mobile Device Screen Controls
function renderMobileDevices() {
  const container = document.getElementById('m-devices-list');
  if (!container) return;
  
  container.innerHTML = '';
  state.devices.forEach(dev => {
    const card = document.createElement('div');
    card.className = 'glass';
    card.style.padding = '10px 14px';
    card.style.marginBottom = '8px';
    card.style.display = 'flex';
    card.style.alignItems = 'center';
    card.style.justifyContent = 'space-between';
    card.style.borderRadius = '12px';

    card.innerHTML = `
      <div style="display:flex; align-items:center; gap:12px;">
        <div class="appliance-icon-wrapper" style="width:32px; height:32px; font-size:0.95rem; border-radius:8px;">
          ${getCategoryIcon(dev.category)}
        </div>
        <div>
          <h5 style="font-size:0.85rem; margin-bottom:1px;">${dev.name}</h5>
          <p style="font-size:0.65rem; color:var(--text-muted);">${dev.room.toUpperCase()}</p>
        </div>
      </div>
      <label class="switch" style="width:36px; height:20px;">
        <input type="checkbox" ${dev.status ? 'checked' : ''} onchange="mobileToggleDevice('${dev.id}', this.checked)">
        <span class="slider" style="border-radius:20px;"></span>
      </label>
    `;
    
    // Style toggle slider specifically for mobile size
    const toggleBefore = card.querySelector('.slider');
    if (toggleBefore) {
      toggleBefore.style.setProperty('--slider-height', '20px');
    }
    
    container.appendChild(card);
  });
}

// 3. Mobile Energy Analytics Screen
function renderMobileAnalytics() {
  const container = document.getElementById('m-analytics-card');
  if (!container) return;
  
  const activeCount = state.devices.filter(d => d.status).length;
  const baseCurve = [20, 25, 45, 30, 20, 48, 65, 80, 50, 40, 30, 22];
  const scaledPoints = baseCurve.map(pt => pt + (activeCount * 3));
  
  // Calculate relative coordinate path for mobile viewport (260px wide)
  let pathD = `M 0,${100 - (scaledPoints[0]/1.5)} `;
  const stepX = 260 / 11;
  for (let i = 1; i < scaledPoints.length; i++) {
    const x = i * stepX;
    const y = 100 - (scaledPoints[i]/1.5);
    pathD += `L ${x.toFixed(1)},${y.toFixed(1)} `;
  }
  
  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; margin-bottom:12px; font-size:0.8rem;">
      <span>Weekly Average</span>
      <span class="text-success" style="font-weight:600;">-14.2% Saved</span>
    </div>
    <div style="height:120px; width:100%;">
      <svg width="100%" height="100%" viewBox="0 0 260 100">
        <path d="${pathD}" fill="none" stroke="var(--accent-cyan)" stroke-width="2"></path>
      </svg>
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:12px; font-size:0.75rem; text-align:center;">
      <div class="glass" style="padding:10px; border-radius:8px;">
        <span style="color:var(--text-secondary)">Estimated Cost</span>
        <h4 style="font-size:0.95rem; margin-top:2px; color:var(--accent-cyan);">$42.80</h4>
      </div>
      <div class="glass" style="padding:10px; border-radius:8px;">
        <span style="color:var(--text-secondary)">Eco footprint</span>
        <h4 style="font-size:0.95rem; margin-top:2px; color:var(--accent-green);">12kg CO2</h4>
      </div>
    </div>
  `;
}

// 4. Mobile Security Screen
function renderMobileSecurity() {
  const container = document.getElementById('m-security-card');
  if (!container) return;
  
  container.innerHTML = `
    <div class="cctv-card" style="aspect-ratio:16/9; margin-bottom:12px;">
      <div class="cctv-placeholder">
        <canvas id="m-cctv-canvas" class="cctv-canvas" width="320" height="180" style="width:100%; height:100%; object-fit:cover;"></canvas>
        <div class="cctv-feed-overlay" style="font-size:0.55rem; padding:2px 4px;">
          <div class="live-dot-pulse"></div>
          <span>CAM_GARDEN</span>
        </div>
        <div class="cctv-scan-line"></div>
      </div>
    </div>
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; font-size:0.8rem;">
      <span>System Perimeter Status</span>
      <span class="${state.securityArmed ? 'text-success' : 'text-warning'}" style="font-weight:600;">
        ${state.securityArmed ? 'SECURED' : 'UNARMED'}
      </span>
    </div>
    <div style="display:flex; gap:10px; margin-bottom:12px;">
      <button class="btn ${state.securityArmed ? 'btn-secondary' : 'btn-primary'}" style="flex:1; padding:8px; font-size:0.75rem;" onclick="mobileToggleDevice('s-cctv', !state.securityArmed)">
        ${state.securityArmed ? 'Disarm System' : 'Arm Security'}
      </button>
      <button class="btn btn-secondary" style="padding:8px;" onclick="mobileTriggerSOS()">
        SOS Alert
      </button>
    </div>
  `;
}

function mobileTriggerSOS() {
  if (typeof triggerEmergencySOS === 'function') {
    triggerEmergencySOS();
  }
}

// 5. Mobile Profile Screen
function renderMobileProfile() {
  const container = document.getElementById('m-profile-card');
  if (!container) return;
  
  container.innerHTML = `
    <div style="display:flex; flex-direction:column; align-items:center; gap:8px; margin-bottom:20px; text-align:center;">
      <img src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" style="width:64px; height:64px; border-radius:50%; border:2px solid var(--accent-cyan);">
      <div>
        <h4 style="font-size:0.95rem;">Sarah Connor</h4>
        <p style="font-size:0.7rem; color:var(--text-muted);">Family Head • Admin Account</p>
      </div>
    </div>
    <div class="glass" style="padding:12px; border-radius:12px; display:flex; flex-direction:column; gap:12px; font-size:0.8rem;">
      <div style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;" onclick="toggleMobileTheme()">
        <span>Dark/Light Theme Sync</span>
        <span style="color:var(--accent-cyan); font-weight:600;">${state.theme.toUpperCase()}</span>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid rgba(255,255,255,0.03); padding-top:10px;">
        <span>Multi-user Geofencing</span>
        <span style="color:var(--accent-cyan); font-weight:600;">${state.geofencingDistance.toFixed(1)} km</span>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid rgba(255,255,255,0.03); padding-top:10px;">
        <span>Cloud Database Backup</span>
        <span style="color:var(--text-secondary);">SUCCESSFUL</span>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid rgba(255,255,255,0.03); padding-top:10px; cursor:pointer;" onclick="alert('Scan pairing QR code printed on the physical router panel.')">
        <span>Pair New Companion App</span>
        <span style="text-decoration:underline; font-size:0.7rem; color:var(--accent-cyan);">PAIR DEVICE</span>
      </div>
    </div>
  `;
}

function toggleMobileTheme() {
  if (typeof toggleGlobalTheme === 'function') {
    toggleGlobalTheme();
  }
}
