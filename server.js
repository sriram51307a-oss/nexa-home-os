const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 8000;
const DB_FILE = path.join(__dirname, 'db.json');

// Default Seed Database State
const DEFAULT_STATE = {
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

// --- DATABASE FUNCTIONS ---
function loadState() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const loaded = JSON.parse(raw);
      if (loaded.geofencingDistance === undefined) loaded.geofencingDistance = DEFAULT_STATE.geofencingDistance;
      if (loaded.voiceLogs === undefined) loaded.voiceLogs = DEFAULT_STATE.voiceLogs;
      return loaded;
    }
  } catch (err) {
    console.error("Failed to read database, reloading defaults.", err);
  }
  saveState(DEFAULT_STATE);
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function saveState(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error("Failed to write to database file.", err);
  }
}

// Global server memory state loaded from file
let dbState = loadState();

// --- WEBSOCKET BROADCASTER ---
function broadcastState(sourceClient = null) {
  const payload = JSON.stringify({ type: 'sync', data: dbState });
  wss.clients.forEach(client => {
    if (client !== sourceClient && client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

// Add system notifications dynamically
function addNotification(type, title, desc) {
  dbState.notifications.unshift({
    id: dbState.notifications.length + 1,
    type,
    title,
    desc,
    time: 'Just now',
    unread: true
  });
}

// --- SERVE STATIC FILES ---
app.use(express.static(path.join(__dirname)));
app.use(express.json());

// --- REST API ENDPOINTS ---

// 1. Fetch entire database state
app.get('/api/state', (req, res) => {
  res.json(dbState);
});

// 2. Toggle device status
app.post('/api/device/toggle', (req, res) => {
  const { id, status } = req.body;
  const dev = dbState.devices.find(d => d.id === id);
  if (dev) {
    dev.status = status;
    dev.lastActive = status ? 'Active now' : 'Just turned off';
    
    if (id === 'g-pump') {
      dbState.waterPumpRunning = status;
      handlePumpStateUpdate(status);
    }
    if (id === 's-cctv') {
      dbState.securityArmed = status;
    }

    saveState(dbState);
    broadcastState();
    res.json({ success: true, state: dbState });
  } else {
    res.status(404).json({ error: 'Device not found' });
  }
});

// 3. Update slider value
app.post('/api/device/slider', (req, res) => {
  const { id, value } = req.body;
  const dev = dbState.devices.find(d => d.id === id);
  if (dev) {
    dev.value = parseInt(value);
    saveState(dbState);
    broadcastState();
    res.json({ success: true, state: dbState });
  } else {
    res.status(404).json({ error: 'Device not found' });
  }
});

// Shared Scene activation logic
function activateSceneInternal(name) {
  dbState.activeScene = name;

  const setStatus = (id, status, value = null) => {
    const d = dbState.devices.find(dev => dev.id === id);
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
    dbState.waterPumpRunning = true;
    handlePumpStateUpdate(true);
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
    dbState.devices.forEach(d => {
      if (d.category !== 'security' && d.id !== 'k-fridge') {
        d.status = false;
      }
    });
    setStatus('f-lock', true);
    setStatus('s-cctv', true);
    dbState.securityArmed = true;
  } else if (name === 'work') {
    setStatus('lr-light', false);
    setStatus('br-light', true, 80);
    setStatus('lr-ac', false);
    setStatus('br-ac', true, 23);
  }

  addNotification('system', 'Scene Activated', `${name.charAt(0).toUpperCase() + name.slice(1)} Mode loaded.`);
}

// 4. Activate scene
app.post('/api/scene/activate', (req, res) => {
  const { name } = req.body;
  activateSceneInternal(name);
  saveState(dbState);
  broadcastState();
  res.json({ success: true, state: dbState });
});

// 5. Add visual automation rule
app.post('/api/rules/add', (req, res) => {
  const { trigger, action } = req.body;
  const newRule = {
    id: dbState.rules.length + 1,
    trigger,
    action,
    active: true
  };
  dbState.rules.push(newRule);
  addNotification('system', 'Automation Added', `New trigger rule registered.`);
  saveState(dbState);
  broadcastState();
  res.json({ success: true, state: dbState });
});

// 6. Toggle rule status
app.post('/api/rules/toggle', (req, res) => {
  const { id, active } = req.body;
  const rule = dbState.rules.find(r => r.id === parseInt(id));
  if (rule) {
    rule.active = active;
    saveState(dbState);
    broadcastState();
    res.json({ success: true, state: dbState });
  } else {
    res.status(404).json({ error: 'Rule not found' });
  }
});

// 7. Update simulated geofencing distance location
app.post('/api/geofencing/update', (req, res) => {
  const { distance } = req.body;
  const oldDist = dbState.geofencingDistance;
  dbState.geofencingDistance = parseFloat(distance);

  // Trigger: Under 0.1km -> Welcome Home (unlock main lock, disarm security)
  if (dbState.geofencingDistance < 0.1 && oldDist >= 0.1) {
    if (dbState.securityArmed) {
      dbState.securityArmed = false;
      const lock = dbState.devices.find(d => d.id === 'f-lock');
      if (lock) lock.status = false; // unlock
      
      addNotification('security', 'Welcome Home!', 'Geofencing Trigger: Sarah arrived home. Locks disengaged & security perimeter disarmed.');
    }
  } 
  // Trigger: Over 1.0km -> Armed Away (lock main lock, arm security)
  else if (dbState.geofencingDistance > 1.0 && oldDist <= 1.0) {
    if (!dbState.securityArmed) {
      dbState.securityArmed = true;
      const lock = dbState.devices.find(d => d.id === 'f-lock');
      if (lock) lock.status = true; // lock
      
      addNotification('security', 'System Armed', 'Geofencing Trigger: User left home perimeter. Main lock secured and perimeter armed.');
    }
  }

  saveState(dbState);
  broadcastState();
  res.json({ success: true, state: dbState });
});

// 8. Process NLP voice command
app.post('/api/voice/command', (req, res) => {
  const { command } = req.body;
  if (!command) {
    return res.status(400).json({ error: 'Command query string empty' });
  }

  const cmd = command.toLowerCase().trim();
  let responseText = "I'm not sure how to process that command. Try 'turn on Bedroom Lights' or 'activate Work Mode'.";
  let actionTaken = false;

  // 1. Toggles: turn on/off devices
  if (cmd.includes('turn on') || cmd.includes('switch on') || cmd.includes('start')) {
    const target = cmd.replace('turn on', '').replace('switch on', '').replace('start', '').trim();
    const dev = dbState.devices.find(d => d.name.toLowerCase().includes(target) || d.id.toLowerCase() === target);
    if (dev) {
      dev.status = true;
      dev.lastActive = 'Active now';
      if (dev.id === 'g-pump') {
        dbState.waterPumpRunning = true;
        handlePumpStateUpdate(true);
      }
      responseText = `I've switched ON the ${dev.name}.`;
      actionTaken = true;
    } else {
      responseText = `I couldn't find a device matching "${target}".`;
    }
  } else if (cmd.includes('turn off') || cmd.includes('switch off') || cmd.includes('stop')) {
    const target = cmd.replace('turn off', '').replace('switch off', '').replace('stop', '').trim();
    const dev = dbState.devices.find(d => d.name.toLowerCase().includes(target) || d.id.toLowerCase() === target);
    if (dev) {
      dev.status = false;
      dev.lastActive = 'Just turned off';
      if (dev.id === 'g-pump') {
        dbState.waterPumpRunning = false;
        handlePumpStateUpdate(false);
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
      activateSceneInternal(sceneName);
      responseText = `Understood. Activating the ${sceneName.toUpperCase()} scene parameters now.`;
      actionTaken = true;
    } else {
      responseText = `I couldn't find an environment scene for that name. Available scenes are Morning, Movie, Night, Work, and Vacation.`;
    }
  }
  // 3. Status queries
  else if (cmd.includes('status') || cmd.includes('temperature') || cmd.includes('temp')) {
    responseText = `Nexa HomeOS status: Indoor temperature is ${dbState.indoorTemp.toFixed(1)}°C. Reserve water tank is at ${dbState.waterTankLevel}%.`;
    actionTaken = true;
  }

  // Record command log entry
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  dbState.voiceLogs.push({ id: dbState.voiceLogs.length + 1, sender: 'user', text: command, time: timeStr });
  dbState.voiceLogs.push({ id: dbState.voiceLogs.length + 2, sender: 'bot', text: responseText, time: timeStr });

  // Bound array size
  if (dbState.voiceLogs.length > 20) {
    dbState.voiceLogs = dbState.voiceLogs.slice(-20);
  }

  if (actionTaken) {
    addNotification('system', 'Voice Control', `Voice instruction: "${command}" parsed successfully.`);
  }

  saveState(dbState);
  broadcastState();
  res.json({ success: true, state: dbState });
});

// 9. Reset database to factory mock settings
app.post('/api/reset', (req, res) => {
  dbState = JSON.parse(JSON.stringify(DEFAULT_STATE));
  saveState(dbState);
  broadcastState();
  res.json({ success: true, state: dbState });
});

// --- WEBSOCKET CONNECTION CLIENTS HOOK ---
wss.on('connection', (ws) => {
  // Sync client immediately
  ws.send(JSON.stringify({ type: 'sync', data: dbState }));

  ws.on('message', (message) => {
    try {
      const payload = JSON.parse(message);
      if (payload.type === 'state_change') {
        dbState = payload.data;
        saveState(dbState);
        broadcastState(ws);
      }
    } catch (e) {
      console.error("Failed to process incoming WS package:", e);
    }
  });
});

// --- PUMP MOTOR LOOP SIMULATION ---
let waterInterval = null;
function handlePumpStateUpdate(start) {
  if (start) {
    if (waterInterval) clearInterval(waterInterval);
    waterInterval = setInterval(() => {
      if (dbState.waterTankLevel < 100) {
        dbState.waterTankLevel += 2;
        if (dbState.waterTankLevel >= 100) {
          dbState.waterTankLevel = 100;
          dbState.waterPumpRunning = false;
          const pump = dbState.devices.find(d => d.id === 'g-pump');
          if (pump) pump.status = false;
          addNotification('system', 'Tank Overflow Block', 'Water level reached 100%. Motor shut off automatically.');
          clearInterval(waterInterval);
          waterInterval = null;
        }
        saveState(dbState);
        broadcastState();
      }
    }, 1500);
  } else {
    if (waterInterval) {
      clearInterval(waterInterval);
      waterInterval = null;
    }
  }
}

// Run loop for live sensor variations & auto automation rules checks
setInterval(() => {
  // Temperature drift
  const acActive = dbState.devices.some(d => d.id.includes('ac') && d.status);
  if (acActive) {
    dbState.indoorTemp -= 0.05;
    if (dbState.indoorTemp < 20.0) dbState.indoorTemp = 20.0;
  } else {
    dbState.indoorTemp += 0.05;
    if (dbState.indoorTemp > 25.5) dbState.indoorTemp = 25.5;
  }

  // Water level drop
  if (!dbState.waterPumpRunning && dbState.waterTankLevel > 10) {
    if (Math.random() > 0.7) {
      dbState.waterTankLevel -= 1;
    }
  }

  // Check automation rules
  dbState.rules.forEach(rule => {
    if (!rule.active) return;
    
    if (rule.trigger.includes('Time is 10:00 PM')) {
      const gLight = dbState.devices.find(d => d.id === 'g-light');
      if (gLight && !gLight.status) {
        gLight.status = true;
        addNotification('security', 'Rule Fired', 'Timer Rule: Outdoor Floodlights switched ON.');
      }
    }
    if (rule.trigger.includes('Water Level < 30%') && dbState.waterTankLevel < 30) {
      const pump = dbState.devices.find(d => d.id === 'g-pump');
      if (pump && !pump.status) {
        pump.status = true;
        dbState.waterPumpRunning = true;
        handlePumpStateUpdate(true);
        addNotification('system', 'Rule Fired', 'Water pump activated: Tank level below 30%.');
      }
    }
  });

  saveState(dbState);
  broadcastState();
}, 5000);

// --- START LISTENERS ---
server.listen(PORT, () => {
  console.log(`Nexa HomeOS backend server active on port ${PORT}`);
});
