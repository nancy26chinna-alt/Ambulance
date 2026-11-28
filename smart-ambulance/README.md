# Smart Ambulance – Intelligent Emergency Rescue & Patient Transfer System

A complete full-stack web application built with **React, Tailwind CSS, Node.js, Express.js, MongoDB (Mongoose), Socket.IO, Leaflet/OpenStreetMap, JWT Authentication, and Nodemailer**.

---

## Key Features

- **Role-Based Authentication & Security**: Patient, Ambulance Driver, and Dispatcher/Admin registration, login, logout, password hashing (`bcryptjs`), JWT protection, and forgot/reset password flow.
- **Patient Emergency Portal**:
  - Prominent SOS Emergency Request trigger.
  - Automatic browser GPS detection and interactive Leaflet map manual pin selection.
  - Live nearby available ambulance discovery with distance & ETA.
  - Real-time ambulance tracking, driver details, hospital destination, status stepper, and rescue history.
- **Ambulance Driver Console**:
  - Mobile-friendly rescue request cards with patient condition, priority, and pickup location.
  - Accept or Decline emergency requests (declining automatically re-matches the next nearest available ambulance).
  - Step-by-step status updates (`On the Way` -> `Arrived at Pickup` -> `Patient Picked Up` -> `Reached Hospital` -> `Completed`).
  - Live GPS location updates and hospital handover confirmation.
- **Dispatcher / Admin Command Dashboard**:
  - **Overview**: Live KPIs for requests, active emergencies, available/busy ambulances, and completed rescues.
  - **Live Emergency Map**: Real-time markers for critical/active emergencies, ambulances, hospitals, and dispatch routes.
  - **Emergency Management**: Filter requests, manually assign/reassign ambulances, inspect rescue timelines.
  - **Ambulance Fleet Management**: Register new ambulances & drivers and update availability.
  - **Reports & Analytics**: Average response time, completed transfers, fleet utilization %, and condition/status breakdowns.
  - **Settings**: Admin profile, user activation controls, hospital directory management, and dispatch algorithm settings.
- **Intelligent Matching & Routing**:
  - Haversine great-circle distance + vehicle suitability scoring (`Cardiac Care Unit`, `ALS`, `BLS`) + OSRM driving route geometry (with automatic Haversine fallback when offline).

---

## Project Structure

```text
smart-ambulance/
├── client/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── .gitignore
└── README.md
```

---

## Local Setup & Installation

### 1. Prerequisites
- **Node.js** v18+ and **npm**
- **MongoDB** (local Community Server on `mongodb://127.0.0.1:27017` or a MongoDB Atlas URI)
  > Note: If local MongoDB is not running and `ENABLE_MEMORY_DB_FALLBACK=true` is set in `server/.env`, the server automatically launches a local `mongodb-memory-server` demonstration instance so you can test the full database workflow immediately.

### 2. Backend Setup
```bash
cd smart-ambulance/server
cp .env.example .env   # On Windows PowerShell: copy .env.example .env
npm install
npm run seed           # Optional: seeds hospitals, ambulances, and demo users
npm run dev            # Starts backend on http://localhost:5000
```

### 3. Frontend Setup
```bash
cd smart-ambulance/client
cp .env.example .env   # On Windows PowerShell: copy .env.example .env
npm install
npm run dev            # Starts Vite React app on http://localhost:5173
```

---

## Seeded Demo Accounts (Academic Evaluation)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Patient** | `patient@smartambulance.com` | `Password@123` |
| **Driver 1 (Cardiac Unit)** | `driver1@smartambulance.com` | `Password@123` |
| **Driver 2 (ALS Unit)** | `driver2@smartambulance.com` | `Password@123` |
| **Driver 3 (BLS Unit)** | `driver3@smartambulance.com` | `Password@123` |
| **Dispatcher / Admin** | `admin@smartambulance.com` | `Password@123` |

---

## API Reference Summary

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PUT /api/auth/profile`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password/:token`
- **Patient**: `POST /api/emergencies`, `GET /api/emergencies/my-requests`, `GET /api/emergencies/:id`, `PUT /api/emergencies/:id/cancel`, `GET /api/ambulances/nearby`, `GET /api/hospitals`
- **Driver**: `GET /api/driver/profile`, `GET /api/driver/requests`, `PUT /api/driver/requests/:id/accept`, `PUT /api/driver/requests/:id/decline`, `PUT /api/driver/requests/:id/status`, `PUT /api/driver/location`, `PUT /api/driver/availability`
- **Admin**: `GET /api/admin/dashboard`, `GET /api/admin/emergencies`, `PUT /api/admin/emergencies/:id/assign`, `GET /api/admin/ambulances`, `POST /api/admin/ambulances`, `PUT /api/admin/ambulances/:id`, `GET /api/admin/reports`, `GET /api/admin/users`, `GET /api/admin/drivers`, `GET/POST /api/admin/hospitals`, `GET/PUT /api/admin/settings`
- **Notifications**: `GET /api/notifications`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all`
