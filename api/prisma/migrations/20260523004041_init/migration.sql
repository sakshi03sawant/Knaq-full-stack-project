-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "token" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Device" (
    "device_id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "floor_count" INTEGER,
    "installed_date" TEXT NOT NULL,
    "reading_types" TEXT NOT NULL,
    "alert_thresholds" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Reading" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "device_id" TEXT NOT NULL,
    "timestamp" INTEGER NOT NULL,
    "input_name" TEXT NOT NULL,
    "input_value" REAL NOT NULL,
    "is_breached" BOOLEAN NOT NULL DEFAULT false,
    "breached_threshold_key" TEXT,
    CONSTRAINT "Reading_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "Device" ("device_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "device_id" TEXT NOT NULL,
    "timestamp" INTEGER NOT NULL,
    "alert_type" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "assigned_to" TEXT,
    "acknowledged_at" INTEGER,
    "resolved_at" INTEGER,
    "resolution_type" TEXT,
    "resolution_root_cause" TEXT,
    "resolution_action_taken" TEXT,
    "resolution_preventive_measures" TEXT,
    "resolution_time_spent_minutes" INTEGER,
    "reading_value" REAL,
    "reading_name" TEXT,
    "threshold" REAL,
    CONSTRAINT "Alert_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "Device" ("device_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Alert_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TimelineEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "alert_id" TEXT NOT NULL,
    "timestamp" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "user_name" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "note" TEXT,
    CONSTRAINT "TimelineEvent_alert_id_fkey" FOREIGN KEY ("alert_id") REFERENCES "Alert" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MessageHash" (
    "hash" TEXT NOT NULL PRIMARY KEY,
    "timestamp" INTEGER NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "User_token_key" ON "User"("token");
