<p align="center">
  <img src="assets/banner.png" alt="Nexa HomeOS Banner" width="100%">
</p>

<h1 align="center">🔮 Nexa HomeOS</h1>
<p align="center">
  <strong>Futuristic Home Automation Ecosystem & AI-Powered Smart Home Dashboard</strong>
</p>

<p align="center">
  <a href="https://github.com/gousic-kp/nexa-homeos"><img src="https://img.shields.io/badge/Founder-Gousic%20KP-00f2fe?style=for-the-badge&logo=github&logoColor=white" alt="Founder"></a>
  <img src="https://img.shields.io/badge/Platform-Node.js%20%7C%20Express-007acc?style=for-the-badge&logo=node.js&logoColor=white" alt="Platform">
  <img src="https://img.shields.io/badge/Frontend-HTML5%20%7C%20CSS3-e34f26?style=for-the-badge&logo=html5&logoColor=white" alt="Frontend">
  <img src="https://img.shields.io/badge/Real--time-WebSockets-8b5cf6?style=for-the-badge&logo=socket.io&logoColor=white" alt="Real-time">
  <img src="https://img.shields.io/badge/Deployable-Vercel-black?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel">
</p>

---

## 🌌 Introduction

**Nexa HomeOS** is a high-fidelity, futuristic home automation platform that adapts to your everyday routines. Designed with glowing glassmorphism aesthetics, an interactive architectural floor map, live camera feeds, and automated energy tracking, Nexa HomeOS is the ultimate dashboard to optimize comfort, cost, and security.

Designed by **Gousic KP**, the ecosystem bridges the gap between hardware controls and elegant software visualizers.

---

## ⚡ Key Features

| Feature | Description | Status |
| :--- | :--- | :---: |
| 🗺️ **Interactive Floor Map** | Real-time floor plan overlay that syncs with appliance power modes. | **Active** |
| 🎙️ **Nexa AI Assistant** | Command parsing parser with dynamic voice wave animations. | **Active** |
| 📹 **Backyard CCTV Scanner** | Simulated canvas overlay with active grid scans and object logging. | **Active** |
| 📊 **Energy Analytics** | Graph trends mapping hourly power draws alongside carbon savings. | **Active** |
| 💧 **Water Reservoir Control** | Dynamic fluid rendering showing real-time volume states and pump triggers. | **Active** |
| 🔌 **Offline Mode** | Intelligent local fallback using local storage synchronization. | **Active** |

---

## 🗺️ System Architecture

```mermaid
graph TD
    User([User Client]) <-->|WebSockets / REST API| Server[Node.js Express Server]
    Server <-->|I/O| JSON_DB[(db.json State Storage)]
    User -.->|Offline Sync| LocalStorage[(Client LocalStorage)]
    
    subgraph UI Dashboard Console
        Main[Dashboard View] --> Map[Interactive Floor Map]
        Main --> CCTV[Backyard Scanner]
        Main --> Energy[Energy Analytics]
        Main --> Water[Water Tank Fluid Controls]
        Main --> AI[Nexa AI Voice Helper]
    end
```

---

## 🚀 Getting Started

Follow the simple instructions below to launch Nexa HomeOS locally in developer mode:

### Prerequisites

* [Node.js](https://nodejs.org/) (v16 or higher recommended)
* [npm](https://www.npmjs.com/)

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/gousic-kp/nexa-homeos.git
   cd nexa-homeos
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the local server:**
   ```bash
   npm run dev
   ```

4. **Open the browser:**
   Go to [http://localhost:8000](http://localhost:8000) to access the Nexa HomeOS console.

---

## 🌐 Deploy to the Web

Nexa HomeOS is fully configured to deploy straight to Vercel via [Vercel Serverless Functions](https://vercel.com).

Simply connect your GitHub repository to Vercel or deploy via CLI:

```bash
npm install -g vercel
vercel
```

---

## 💻 Tech Stack

* **Backend & API:** [Node.js](https://nodejs.org/), [Express](https://expressjs.com/), [ws (WebSockets)](https://github.com/websockets/ws)
* **Frontend UI:** Vanilla JavaScript, Custom Glassmorphic CSS grid layout
* **State Management:** WebSocket broadcasting with local storage fallback
* **Visuals:** Custom SVGs, HTML Canvas, dynamic CSS animation layers

---

<p align="center">
  <sub>Created and maintained by <strong>Gousic KP</strong> • Nexa HomeOS Systems Inc. © 2026</sub>
</p>
