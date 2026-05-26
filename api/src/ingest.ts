import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import prisma from './db';

interface DeviceJSON {
  device_id: string;
  type: string;
  company: string;
  name: string;
  location: string;
  timezone: string;
  floor_count?: number;
  installed_date: string;
  reading_types: string[];
  alert_thresholds: Record<string, number>;
}

interface MessageJSON {
  device_id?: string;
  message_type?: string;
  timestamp?: any;
  inputs?: Array<{ input_name: string; input_value: any }>;
  alert_type?: string;
  severity?: string;
  threshold?: any;
  reading_value?: any;
  reading_name?: string;
}

// Normalized hash to prevent duplicates
function getMessageHash(msg: any): string {
  const normalized = JSON.stringify(msg, Object.keys(msg).sort());
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

const seedUsers = [
  { id: 'USR-001', name: 'Alice Vance', role: 'Manager', company: 'Brookfield Properties', token: 'token-alice' },
  { id: 'USR-002', name: 'Bob Miller', role: 'Technician', company: 'Brookfield Properties', token: 'token-bob' },
  { id: 'USR-003', name: 'Charlie Smith', role: 'Technician', company: 'Brookfield Properties', token: 'token-charlie' },
  { id: 'USR-004', name: 'David Jones', role: 'Manager', company: 'Hines', token: 'token-david' },
  { id: 'USR-005', name: 'Eva Green', role: 'Technician', company: 'Hines', token: 'token-eva' },
  { id: 'USR-006', name: 'Frank Suzuki', role: 'Manager', company: 'Mitsui Fudosan', token: 'token-frank' },
];

async function main() {
  console.log('--- Starting Database Seeding & Message Ingestion ---');

  // 1. Seed Users
  console.log('Seeding users...');
  for (const user of seedUsers) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: user,
      create: user,
    });
  }
  console.log(`Seeded ${seedUsers.length} users.`);

  // Paths to source data files
  const dataDir = path.join(__dirname, '../../data');
  const devicesPath = path.join(dataDir, 'devices.json');
  const messagesPath = path.join(dataDir, 'sensor_messages.json');

  if (!fs.existsSync(devicesPath)) {
    console.error(`Devices file not found at ${devicesPath}`);
    process.exit(1);
  }
  if (!fs.existsSync(messagesPath)) {
    console.error(`Sensor messages file not found at ${messagesPath}`);
    process.exit(1);
  }

  // 2. Seed Devices
  console.log('Loading devices...');
  const devicesData: DeviceJSON[] = JSON.parse(fs.readFileSync(devicesPath, 'utf8'));
  const deviceMap = new Map<string, DeviceJSON>();

  for (const dev of devicesData) {
    deviceMap.set(dev.device_id, dev);
    await prisma.device.upsert({
      where: { device_id: dev.device_id },
      update: {
        type: dev.type,
        company: dev.company,
        name: dev.name,
        location: dev.location,
        timezone: dev.timezone,
        floor_count: dev.floor_count ?? null,
        installed_date: dev.installed_date,
        reading_types: JSON.stringify(dev.reading_types),
        alert_thresholds: JSON.stringify(dev.alert_thresholds),
      },
      create: {
        device_id: dev.device_id,
        type: dev.type,
        company: dev.company,
        name: dev.name,
        location: dev.location,
        timezone: dev.timezone,
        floor_count: dev.floor_count ?? null,
        installed_date: dev.installed_date,
        reading_types: JSON.stringify(dev.reading_types),
        alert_thresholds: JSON.stringify(dev.alert_thresholds),
      },
    });
  }
  console.log(`Seeded ${devicesData.length} devices.`);

  // 3. Seed Sensor Messages
  console.log('Ingesting sensor messages...');
  const messagesData: MessageJSON[] = JSON.parse(fs.readFileSync(messagesPath, 'utf8'));
  
  let malformedCount = 0;
  let duplicateCount = 0;
  let processedCount = 0;

  for (const msg of messagesData) {
    // 3.1 Malformed message check
    if (!msg.device_id || !msg.message_type || msg.timestamp === undefined || msg.timestamp === null) {
      malformedCount++;
      continue;
    }

    // Safely parse timestamp to number
    let timestampVal: number;
    if (typeof msg.timestamp === 'string') {
      timestampVal = Date.parse(msg.timestamp);
    } else if (typeof msg.timestamp === 'number') {
      timestampVal = msg.timestamp;
    } else {
      malformedCount++;
      continue;
    }

    if (isNaN(timestampVal)) {
      malformedCount++;
      continue;
    }

    // 3.2 Duplicate message check
    const hash = getMessageHash(msg);
    const existingHash = await prisma.messageHash.findUnique({
      where: { hash },
    });

    if (existingHash) {
      duplicateCount++;
      continue;
    }

    // Persist hash to database
    await prisma.messageHash.create({
      data: {
        hash,
        timestamp: timestampVal,
      },
    });

    // Verify device exists
    const device = deviceMap.get(msg.device_id);
    if (!device) {
      console.warn(`[Orphan skipped] Device ${msg.device_id} not found in registry.`);
      continue;
    }

    processedCount++;

    // Helper to safely parse float
    const safeFloat = (val: any): number | null => {
      if (val === undefined || val === null) return null;
      const parsed = typeof val === 'number' ? val : parseFloat(val);
      return isNaN(parsed) ? null : parsed;
    };

    // 3.3 Message processing by type
    if (msg.message_type === 'reading') {
      const inputs = msg.inputs || [];
      for (const input of inputs) {
        // Validate against reading types
        if (!device.reading_types.includes(input.input_name)) {
          console.warn(`[Schema warning] Device ${device.device_id} received unexpected reading type: ${input.input_name}`);
        }

        const inputVal = safeFloat(input.input_value);
        if (inputVal === null) {
          console.warn(`[Malformed input skipped] Device ${device.device_id} field ${input.input_name} is not a valid number: ${input.input_value}`);
          continue;
        }

        // Check threshold breaches
        let isBreached = false;
        let breachedKey: string | null = null;
        let thresholdVal: number | null = null;

        const thresholds = device.alert_thresholds || {};
        const highKey = `${input.input_name}_high`;
        const lowKey = `${input.input_name}_low`;

        if (thresholds[highKey] !== undefined && inputVal > thresholds[highKey]) {
          isBreached = true;
          breachedKey = highKey;
          thresholdVal = thresholds[highKey];
        } else if (thresholds[lowKey] !== undefined && inputVal < thresholds[lowKey]) {
          isBreached = true;
          breachedKey = lowKey;
          thresholdVal = thresholds[lowKey];
        }

        // Save reading
        await prisma.reading.create({
          data: {
            device_id: device.device_id,
            timestamp: timestampVal,
            input_name: input.input_name,
            input_value: inputVal,
            is_breached: isBreached,
            breached_threshold_key: breachedKey,
          },
        });

        // Trigger Alert if breached and no active alert of this type exists
        if (isBreached && breachedKey) {
          const activeAlert = await prisma.alert.findFirst({
            where: {
              device_id: device.device_id,
              alert_type: breachedKey,
              status: { in: ['new', 'acknowledged'] },
            },
          });

          if (!activeAlert) {
            const alertId = `ALT-${crypto.randomUUID().split('-')[0].toUpperCase()}`;
            await prisma.alert.create({
              data: {
                id: alertId,
                device_id: device.device_id,
                timestamp: timestampVal,
                alert_type: breachedKey,
                severity: breachedKey.endsWith('_high') ? 'critical' : 'warning',
                status: 'new',
                reading_value: inputVal,
                reading_name: input.input_name,
                threshold: thresholdVal,
                timeline: {
                  create: {
                    timestamp: timestampVal,
                    action: 'created',
                    user_name: 'System',
                    details: `Threshold breached: ${input.input_name} value ${inputVal} exceeded threshold limit ${thresholdVal}`,
                  },
                },
              },
            });
          }
        }
      }
    } 
    else if (msg.message_type === 'alert') {
      const alertId = `ALT-${crypto.randomUUID().split('-')[0].toUpperCase()}`;
      await prisma.alert.create({
        data: {
          id: alertId,
          device_id: device.device_id,
          timestamp: timestampVal,
          alert_type: msg.alert_type || 'unknown_anomaly',
          severity: msg.severity || 'critical',
          status: 'new',
          reading_value: safeFloat(msg.reading_value),
          reading_name: msg.reading_name ?? null,
          threshold: safeFloat(msg.threshold),
          timeline: {
            create: {
              timestamp: timestampVal,
              action: 'created',
              user_name: 'System',
              details: `Device reported alert event: ${msg.alert_type || 'unknown_anomaly'}`,
            },
          },
        },
      });
    } 
    else if (msg.message_type === 'recovery') {
      const readingVal = safeFloat(msg.reading_value) || 0;
      // Save it in the Reading table for time-series logging
      await prisma.reading.create({
        data: {
          device_id: device.device_id,
          timestamp: timestampVal,
          input_name: msg.reading_name || 'recovery_signal',
          input_value: readingVal,
          is_breached: false,
        },
      });

      // Find the most recent active alert for this device & alert_type to attach recovery info
      const activeAlert = await prisma.alert.findFirst({
        where: {
          device_id: device.device_id,
          alert_type: msg.alert_type || 'unknown_anomaly',
          status: { in: ['new', 'acknowledged'] },
        },
        orderBy: { timestamp: 'desc' },
      });

      if (activeAlert) {
        await prisma.timelineEvent.create({
          data: {
            alert_id: activeAlert.id,
            timestamp: timestampVal,
            action: 'recovery',
            user_name: 'System',
            details: `Device reported recovery. Current value: ${msg.reading_value ?? 'normal'} (threshold: ${msg.threshold ?? 'N/A'})`,
          },
        });
      }
    }
  }

  console.log(`Ingestion completed:`);
  console.log(`- Success: ${processedCount} processed`);
  console.log(`- Duplicates skipped: ${duplicateCount}`);
  console.log(`- Malformed skipped: ${malformedCount}`);
  console.log('----------------------------------------------------');
}

main()
  .catch((e) => {
    console.error('Ingestion failed with error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
