# Knaq — IoT Alert Triage & Resolution Platform

Knaq is a full-stack IoT equipment monitoring and triage system. It ingests raw device telemetry, flags threshold breaches, automatically instantiates system alerts, and provides a web application for operators to acknowledge, assign, and resolve alerts with a complete audit trail.

---

## Seeded Users & Tokens

For testing multi-tenancy and workflows, use the **User Switcher** dropdown in the top-right header of the web application. The application will authenticate as that user.

| User | Role | Company (Tenant) | Token |
|---|---|---|---|
| **Alice Vance** | Manager | Brookfield Properties | `token-alice` |
| **Bob Miller** | Technician | Brookfield Properties | `token-bob` |
| **Charlie Smith** | Technician | Brookfield Properties | `token-charlie` |
| **David Jones** | Manager | Hines | `token-david` |
| **Eva Green** | Technician | Hines | `token-eva` |
| **Frank Suzuki** | Manager | Mitsui Fudosan | `token-frank` |

---

## Option 1 — Quick Bring Up (Docker Compose)

The easiest way to run the entire stack (API, database, and frontend Web App) is using Docker Compose.

### Prerequisites:
- Docker installed and running on your system.

### Commands:
At the project root directory, run:
```bash
docker-compose up --build
```

This command will:
1. Spin up the backend API container, run Prisma migrations, parse and seed all devices/users, and ingest the 800 telemetry messages.
2. Spin up the frontend Next.js App.
3. Expose the **API Server** on `http://localhost:3001`.
4. Expose the **Web Client** on `http://localhost:3000`.

---

## Option 2 — Manual Local Bring Up

If you prefer to run the services locally on your machine, follow these steps:

### 1. Ingest & Start the Backend API (`/api`)

Open a terminal window and run:
```bash
cd api

# Install dependencies
npm install

# Run database migrations
npx prisma migrate dev --name init

# Run data ingestion and user/device seeding
npm run ingest

# Start the development server (runs on port 3001)
npm run dev
```

### 2. Start the Frontend Web App (`/web`)

Open a second terminal window and run:
```bash
cd web

# Install dependencies
npm install

# Start the development server (runs on port 3000)
npm run dev
```

Visit `http://localhost:3000` in your web browser.

---

## Testing

Both services include automated test suites.

### Backend Integration Tests (`/api`)
Tests cover authentication, multi-tenancy filters, and status transition conflict checking:
```bash
cd api
npm run test
```

### Frontend Unit Tests (`/web`)
Tests cover UI Redux state actions, theme modes, and selectors:
```bash
cd web
npm run test
```

---

## Environment Variables

Default environment variables are pre-configured, but you can override them:

- **API (`api/.env`)**:
  - `DATABASE_URL`: Prisma connection string (default: `file:./dev.db`)
  - `PORT`: Port server runs on (default: `3001`)

- **Web (`web/.env.local`)**:
  - `NEXT_PUBLIC_API_URL`: Backend API URL (default: `http://localhost:3001`)
