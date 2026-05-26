import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { DateTime } from 'luxon';
import crypto from 'crypto';
import prisma from './db';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Extend express request interface to include authenticated user
interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    name: string;
    role: string;
    company: string;
    token: string;
  };
}

// Authentication & Multi-Tenancy Middleware
const authenticateToken = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    res.status(401).json({ error: 'Authorization token is required' });
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { token },
    });

    if (!user) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('Authentication error:', error);
    res.status(500).json({ error: 'Internal server error during authentication' });
  }
};

// Apply auth middleware to all endpoints
app.use(authenticateToken as any);

// GET /users - Get company users for assignment
app.get('/users', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      where: { company: req.user!.company },
      select: { id: true, name: true, role: true, company: true },
    });
    res.json(users);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to retrieve users' });
  }
});

// GET /devices - Get company devices
app.get('/devices', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const devices = await prisma.device.findMany({
      where: { company: req.user!.company },
    });

    // Parse reading types and thresholds from stringified JSON
    const parsedDevices = devices.map((d) => ({
      ...d,
      reading_types: JSON.parse(d.reading_types),
      alert_thresholds: JSON.parse(d.alert_thresholds),
    }));

    res.json(parsedDevices);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to retrieve devices' });
  }
});

// GET /devices/:id - Get device details
app.get('/devices/:id', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;

  try {
    const device = await prisma.device.findUnique({
      where: { device_id: id },
    });

    if (!device) {
      res.status(404).json({ error: 'Device not found' });
      return;
    }

    if (device.company !== req.user!.company) {
      res.status(403).json({ error: 'Forbidden: Device belongs to another company' });
      return;
    }

    res.json({
      ...device,
      reading_types: JSON.parse(device.reading_types),
      alert_thresholds: JSON.parse(device.alert_thresholds),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to retrieve device' });
  }
});

// GET /devices/:id/readings - Get readings in local timezone
app.get('/devices/:id/readings', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;
  const { start, end } = req.query;

  if (!start || !end) {
    res.status(400).json({ error: 'Query parameters "start" and "end" (ISO strings) are required' });
    return;
  }

  try {
    const device = await prisma.device.findUnique({
      where: { device_id: id },
    });

    if (!device) {
      res.status(404).json({ error: 'Device not found' });
      return;
    }

    if (device.company !== req.user!.company) {
      res.status(403).json({ error: 'Forbidden: Device belongs to another company' });
      return;
    }

    // Parse start and end times in device's local timezone
    const dtStart = DateTime.fromISO(start as string, { zone: device.timezone });
    const dtEnd = DateTime.fromISO(end as string, { zone: device.timezone });

    if (!dtStart.isValid || !dtEnd.isValid) {
      res.status(400).json({ error: 'Invalid start or end date format' });
      return;
    }

    const startUtcMillis = dtStart.valueOf();
    const endUtcMillis = dtEnd.valueOf();

    const readings = await prisma.reading.findMany({
      where: {
        device_id: id,
        timestamp: {
          gte: startUtcMillis,
          lte: endUtcMillis,
        },
      },
      orderBy: { timestamp: 'asc' },
    });

    // Format timestamps to device local timezone ISO strings in the response
    const formattedReadings = readings.map((r) => ({
      id: r.id,
      device_id: r.device_id,
      timestamp: Number(r.timestamp),
      timestamp_local: DateTime.fromMillis(Number(r.timestamp), { zone: device.timezone }).toISO(),
      input_name: r.input_name,
      input_value: r.input_value,
      is_breached: r.is_breached,
      breached_threshold_key: r.breached_threshold_key,
    }));

    res.json(formattedReadings);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to retrieve readings' });
  }
});

// GET /alerts/stats - Resolution Analytics
app.get('/alerts/stats', async (req: AuthenticatedRequest, res: Response) => {
  try {
    // Get all alerts for the company
    const alerts = await prisma.alert.findMany({
      where: {
        device: { company: req.user!.company }
      }
    });

    const total = alerts.length;
    const byStatus = {
      new: alerts.filter(a => a.status === 'new').length,
      acknowledged: alerts.filter(a => a.status === 'acknowledged').length,
      resolved: alerts.filter(a => a.status === 'resolved').length,
      dismissed: alerts.filter(a => a.status === 'dismissed').length,
    };

    const bySeverity = {
      critical: alerts.filter(a => a.severity === 'critical').length,
      warning: alerts.filter(a => a.severity === 'warning').length,
      info: alerts.filter(a => a.severity === 'info').length,
    };

    // Calculate MTTR for resolved alerts in minutes
    const resolvedAlerts = alerts.filter(a => a.status === 'resolved' && a.resolved_at);
    let mttrMinutes = 0;
    if (resolvedAlerts.length > 0) {
      const sumDiff = resolvedAlerts.reduce((acc, a) => {
        const diffMs = Number(a.resolved_at!) - Number(a.timestamp);
        return acc + diffMs;
      }, 0);
      mttrMinutes = Math.round(sumDiff / resolvedAlerts.length / (1000 * 60));
    }

    const dismissalRate = total > 0 ? (byStatus.dismissed / total) * 100 : 0;

    // Daily volume trend (last 7 days relative to most recent alert data)
    const trendMap = new Map<string, { critical: number, warning: number, info: number }>();

    // Use the most recent alert timestamp as reference so the chart always shows data,
    // even when the ingested dataset is historical rather than live.
    const latestAlert = alerts.reduce<typeof alerts[0] | null>((best, a) => {
      return best === null || Number(a.timestamp) > Number(best.timestamp) ? a : best;
    }, null);
    const refTime = latestAlert
      ? DateTime.fromMillis(Number(latestAlert.timestamp)).setZone('UTC')
      : DateTime.now().setZone('UTC');

    for (let i = 6; i >= 0; i--) {
      const dayStr = refTime.minus({ days: i }).toFormat('yyyy-MM-dd');
      trendMap.set(dayStr, { critical: 0, warning: 0, info: 0 });
    }

    for (const a of alerts) {
      const dayStr = DateTime.fromMillis(Number(a.timestamp)).setZone('UTC').toFormat('yyyy-MM-dd');
      if (trendMap.has(dayStr)) {
        const counts = trendMap.get(dayStr)!;
        if (a.severity === 'critical') counts.critical++;
        else if (a.severity === 'warning') counts.warning++;
        else counts.info++;
      }
    }

    const trend = Array.from(trendMap.entries()).map(([day, counts]) => ({
      day,
      ...counts,
    }));

    res.json({
      total,
      mttrMinutes,
      dismissalRate: Math.round(dismissalRate * 10) / 10,
      byStatus,
      bySeverity,
      trend,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to retrieve stats' });
  }
});

// GET /alerts - List alerts with filters
app.get('/alerts', async (req: AuthenticatedRequest, res: Response) => {
  const { severity, status, device_id, assigned_to, q, from, to } = req.query;

  try {
    const whereClause: any = {
      device: { company: req.user!.company },
    };

    // Filter by severity (can be string or array of strings)
    if (severity) {
      if (Array.isArray(severity)) {
        whereClause.severity = { in: severity as string[] };
      } else {
        whereClause.severity = severity as string;
      }
    }

    // Filter by status[]
    if (status) {
      if (Array.isArray(status)) {
        whereClause.status = { in: status as string[] };
      } else {
        whereClause.status = status as string;
      }
    }

    // Filter by device_id
    if (device_id) {
      whereClause.device_id = device_id as string;
    }

    // Filter by assigned_to
    if (assigned_to) {
      if (assigned_to === 'unassigned') {
        whereClause.assigned_to = null;
      } else {
        whereClause.assigned_to = assigned_to as string;
      }
    }

    // Search query q
    if (q) {
      const qStr = q as string;
      whereClause.OR = [
        { alert_type: { contains: qStr } },
        { device: { name: { contains: qStr } } },
        { device: { location: { contains: qStr } } },
      ];
    }

    // Filter by time range from/to
    if (from || to) {
      whereClause.timestamp = {};
      if (from) {
        const fromNum = isNaN(Number(from)) ? Date.parse(from as string) : Number(from);
        if (!isNaN(fromNum)) {
          whereClause.timestamp.gte = fromNum;
        }
      }
      if (to) {
        const toNum = isNaN(Number(to)) ? Date.parse(to as string) : Number(to);
        if (!isNaN(toNum)) {
          whereClause.timestamp.lte = toNum;
        }
      }
    }

    const alerts = await prisma.alert.findMany({
      where: whereClause,
      include: {
        device: true,
        assignee: {
          select: { id: true, name: true, role: true },
        },
      },
      orderBy: { timestamp: 'desc' },
    });

    const formattedAlerts = alerts.map((a: any) => ({
      ...a,
      timestamp: Number(a.timestamp),
      acknowledged_at: a.acknowledged_at ? Number(a.acknowledged_at) : null,
      resolved_at: a.resolved_at ? Number(a.resolved_at) : null,
      device: {
        ...a.device,
        reading_types: JSON.parse(a.device.reading_types),
        alert_thresholds: JSON.parse(a.device.alert_thresholds),
      },
    }));

    res.json(formattedAlerts);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to retrieve alerts' });
  }
});

// GET /alerts/:id - Full alert + timeline details
app.get('/alerts/:id', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;

  try {
    const alert = (await prisma.alert.findUnique({
      where: { id },
      include: {
        device: true,
        assignee: {
          select: { id: true, name: true, role: true },
        },
        timeline: {
          orderBy: { timestamp: 'asc' },
        },
      },
    })) as any;

    if (!alert) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    if (alert.device.company !== req.user!.company) {
      res.status(403).json({ error: 'Forbidden: Alert belongs to another company' });
      return;
    }

    res.json({
      ...alert,
      timestamp: Number(alert.timestamp),
      acknowledged_at: alert.acknowledged_at ? Number(alert.acknowledged_at) : null,
      resolved_at: alert.resolved_at ? Number(alert.resolved_at) : null,
      device: {
        ...alert.device,
        reading_types: JSON.parse(alert.device.reading_types),
        alert_thresholds: JSON.parse(alert.device.alert_thresholds),
      },
      timeline: alert.timeline.map((evt: any) => ({
        ...evt,
        timestamp: Number(evt.timestamp),
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to retrieve alert details' });
  }
});

// POST /alerts/:id/acknowledge
app.post('/alerts/:id/acknowledge', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;

  try {
    const alert = (await prisma.alert.findUnique({
      where: { id },
      include: { device: true },
    })) as any;

    if (!alert) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    if (alert.device.company !== req.user!.company) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    // Status transition validation
    if (alert.status !== 'new') {
      res.status(409).json({ error: `Cannot acknowledge alert. Transition from "${alert.status}" is not allowed.` });
      return;
    }

    const timestamp = Date.now();
    const updatedAlert = (await prisma.alert.update({
      where: { id },
      data: {
        status: 'acknowledged',
        acknowledged_at: timestamp,
        timeline: {
          create: {
            timestamp,
            action: 'acknowledged',
            user_name: req.user!.name,
            details: 'Alert acknowledged',
          },
        },
      },
      include: {
        device: true,
        assignee: { select: { id: true, name: true, role: true } },
        timeline: { orderBy: { timestamp: 'asc' } },
      },
    })) as any;

    res.json({
      ...updatedAlert,
      timestamp: Number(updatedAlert.timestamp),
      acknowledged_at: Number(updatedAlert.acknowledged_at),
      resolved_at: updatedAlert.resolved_at ? Number(updatedAlert.resolved_at) : null,
      device: {
        ...updatedAlert.device,
        reading_types: JSON.parse(updatedAlert.device.reading_types),
        alert_thresholds: JSON.parse(updatedAlert.device.alert_thresholds),
      },
      timeline: updatedAlert.timeline.map((t: any) => ({ ...t, timestamp: Number(t.timestamp) })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to acknowledge alert' });
  }
});

// POST /alerts/:id/assign
app.post('/alerts/:id/assign', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;
  const { assignee_id, note } = req.body;

  if (!assignee_id) {
    res.status(400).json({ error: 'assignee_id is required' });
    return;
  }

  try {
    const alert = (await prisma.alert.findUnique({
      where: { id },
      include: { device: true },
    })) as any;

    if (!alert) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    if (alert.device.company !== req.user!.company) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    // Allowed in non-terminal status
    if (alert.status === 'resolved' || alert.status === 'dismissed') {
      res.status(409).json({ error: `Cannot assign alert. Alert is already in terminal state "${alert.status}".` });
      return;
    }

    // Verify assignee exists in same company
    const assignee = await prisma.user.findUnique({
      where: { id: assignee_id },
    });

    if (!assignee || assignee.company !== req.user!.company) {
      res.status(400).json({ error: 'Assignee not found or belongs to a different company' });
      return;
    }

    const timestamp = Date.now();
    const updatedAlert = (await prisma.alert.update({
      where: { id },
      data: {
        assigned_to: assignee_id,
        timeline: {
          create: {
            timestamp,
            action: 'assigned',
            user_name: req.user!.name,
            details: `Assigned to ${assignee.name} (${assignee.role})`,
            note: note || null,
          },
        },
      },
      include: {
        device: true,
        assignee: { select: { id: true, name: true, role: true } },
        timeline: { orderBy: { timestamp: 'asc' } },
      },
    })) as any;

    res.json({
      ...updatedAlert,
      timestamp: Number(updatedAlert.timestamp),
      acknowledged_at: updatedAlert.acknowledged_at ? Number(updatedAlert.acknowledged_at) : null,
      resolved_at: updatedAlert.resolved_at ? Number(updatedAlert.resolved_at) : null,
      device: {
        ...updatedAlert.device,
        reading_types: JSON.parse(updatedAlert.device.reading_types),
        alert_thresholds: JSON.parse(updatedAlert.device.alert_thresholds),
      },
      timeline: updatedAlert.timeline.map((t: any) => ({ ...t, timestamp: Number(t.timestamp) })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to assign alert' });
  }
});

// POST /alerts/:id/resolve
app.post('/alerts/:id/resolve', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;
  const {
    resolution_type,
    root_cause,
    action_taken,
    preventive_measures,
    time_spent_minutes,
  } = req.body;

  if (!resolution_type || !root_cause || !action_taken) {
    res.status(400).json({ error: 'resolution_type, root_cause, and action_taken are required' });
    return;
  }

  const validTypes = ['fixed', 'false_alarm', 'known_issue', 'deferred', 'cannot_reproduce'];
  if (!validTypes.includes(resolution_type)) {
    res.status(400).json({ error: 'Invalid resolution_type' });
    return;
  }

  try {
    const alert = (await prisma.alert.findUnique({
      where: { id },
      include: { device: true },
    })) as any;

    if (!alert) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    if (alert.device.company !== req.user!.company) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    // Required path: new -> acknowledged -> resolved
    if (alert.status !== 'acknowledged') {
      res.status(409).json({ error: `Cannot resolve alert. Must be acknowledged first (current status: "${alert.status}").` });
      return;
    }

    const timestamp = Date.now();
    const updatedAlert = (await prisma.alert.update({
      where: { id },
      data: {
        status: 'resolved',
        resolved_at: timestamp,
        resolution_type,
        resolution_root_cause: root_cause,
        resolution_action_taken: action_taken,
        resolution_preventive_measures: preventive_measures || null,
        resolution_time_spent_minutes: time_spent_minutes ? parseInt(time_spent_minutes) : null,
        timeline: {
          create: {
            timestamp,
            action: 'resolved',
            user_name: req.user!.name,
            details: `Alert resolved as "${resolution_type}". Root cause: ${root_cause}`,
            note: action_taken,
          },
        },
      },
      include: {
        device: true,
        assignee: { select: { id: true, name: true, role: true } },
        timeline: { orderBy: { timestamp: 'asc' } },
      },
    })) as any;

    res.json({
      ...updatedAlert,
      timestamp: Number(updatedAlert.timestamp),
      acknowledged_at: updatedAlert.acknowledged_at ? Number(updatedAlert.acknowledged_at) : null,
      resolved_at: Number(updatedAlert.resolved_at),
      device: {
        ...updatedAlert.device,
        reading_types: JSON.parse(updatedAlert.device.reading_types),
        alert_thresholds: JSON.parse(updatedAlert.device.alert_thresholds),
      },
      timeline: updatedAlert.timeline.map((t: any) => ({ ...t, timestamp: Number(t.timestamp) })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to resolve alert' });
  }
});

// POST /alerts/:id/dismiss (Bonus mutation)
app.post('/alerts/:id/dismiss', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;

  try {
    const alert = (await prisma.alert.findUnique({
      where: { id },
      include: { device: true },
    })) as any;

    if (!alert) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    if (alert.device.company !== req.user!.company) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    // new | acknowledged -> dismissed
    if (alert.status !== 'new' && alert.status !== 'acknowledged') {
      res.status(409).json({ error: `Cannot dismiss alert. Alert is in terminal state "${alert.status}".` });
      return;
    }

    const timestamp = Date.now();
    const updatedAlert = (await prisma.alert.update({
      where: { id },
      data: {
        status: 'dismissed',
        timeline: {
          create: {
            timestamp,
            action: 'dismissed',
            user_name: req.user!.name,
            details: 'Alert dismissed',
          },
        },
      },
      include: {
        device: true,
        assignee: { select: { id: true, name: true, role: true } },
        timeline: { orderBy: { timestamp: 'asc' } },
      },
    })) as any;

    res.json({
      ...updatedAlert,
      timestamp: Number(updatedAlert.timestamp),
      acknowledged_at: updatedAlert.acknowledged_at ? Number(updatedAlert.acknowledged_at) : null,
      resolved_at: updatedAlert.resolved_at ? Number(updatedAlert.resolved_at) : null,
      device: {
        ...updatedAlert.device,
        reading_types: JSON.parse(updatedAlert.device.reading_types),
        alert_thresholds: JSON.parse(updatedAlert.device.alert_thresholds),
      },
      timeline: updatedAlert.timeline.map((t: any) => ({ ...t, timestamp: Number(t.timestamp) })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to dismiss alert' });
  }
});

// POST /alerts/:id/reopen (Bonus mutation)
app.post('/alerts/:id/reopen', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;

  try {
    const alert = (await prisma.alert.findUnique({
      where: { id },
      include: {
        device: true,
        assignee: { select: { id: true, name: true, role: true } },
      },
    })) as any;

    if (!alert) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    if (alert.device.company !== req.user!.company) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    // resolved | dismissed -> reopened (-> acknowledged)
    if (alert.status !== 'resolved' && alert.status !== 'dismissed') {
      res.status(409).json({ error: `Cannot reopen alert. Alert is currently in active state "${alert.status}".` });
      return;
    }

    const timestamp = Date.now();
    const updatedAlert = (await prisma.alert.update({
      where: { id },
      data: {
        status: 'acknowledged',
        resolved_at: null,
        resolution_type: null,
        resolution_root_cause: null,
        resolution_action_taken: null,
        resolution_preventive_measures: null,
        resolution_time_spent_minutes: null,
        timeline: {
          create: {
            timestamp,
            action: 'reopened',
            user_name: req.user!.name,
            details: `Alert reopened and marked as active (acknowledged)`,
          },
        },
      },
      include: {
        device: true,
        assignee: { select: { id: true, name: true, role: true } },
        timeline: { orderBy: { timestamp: 'asc' } },
      },
    })) as any;

    res.json({
      ...updatedAlert,
      timestamp: Number(updatedAlert.timestamp),
      acknowledged_at: updatedAlert.acknowledged_at ? Number(updatedAlert.acknowledged_at) : null,
      resolved_at: null,
      device: {
        ...updatedAlert.device,
        reading_types: JSON.parse(updatedAlert.device.reading_types),
        alert_thresholds: JSON.parse(updatedAlert.device.alert_thresholds),
      },
      timeline: updatedAlert.timeline.map((t: any) => ({ ...t, timestamp: Number(t.timestamp) })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to reopen alert' });
  }
});

// POST /alerts/:id/notes - Add notes timeline entry
app.post('/alerts/:id/notes', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = req.params.id as string;
  const { note } = req.body;

  if (!note || note.trim() === '') {
    res.status(400).json({ error: 'Note content is required' });
    return;
  }

  try {
    const alert = (await prisma.alert.findUnique({
      where: { id },
      include: { device: true },
    })) as any;

    if (!alert) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }

    if (alert.device.company !== req.user!.company) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const timestamp = Date.now();
    const updatedAlert = (await prisma.alert.update({
      where: { id },
      data: {
        timeline: {
          create: {
            timestamp,
            action: 'note',
            user_name: req.user!.name,
            details: 'Operator note added',
            note: note,
          },
        },
      },
      include: {
        device: true,
        assignee: { select: { id: true, name: true, role: true } },
        timeline: { orderBy: { timestamp: 'asc' } },
      },
    })) as any;

    res.json({
      ...updatedAlert,
      timestamp: Number(updatedAlert.timestamp),
      acknowledged_at: updatedAlert.acknowledged_at ? Number(updatedAlert.acknowledged_at) : null,
      resolved_at: updatedAlert.resolved_at ? Number(updatedAlert.resolved_at) : null,
      device: {
        ...updatedAlert.device,
        reading_types: JSON.parse(updatedAlert.device.reading_types),
        alert_thresholds: JSON.parse(updatedAlert.device.alert_thresholds),
      },
      timeline: updatedAlert.timeline.map((t: any) => ({ ...t, timestamp: Number(t.timestamp) })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to add note to alert' });
  }
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Knaq API server is running on http://localhost:${PORT}`);
  });
}
export default app;
