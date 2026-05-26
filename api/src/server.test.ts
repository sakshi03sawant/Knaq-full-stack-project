import request from 'supertest';
import app from './server';
import prisma from './db';

describe('Knaq IoT API Integration Tests', () => {
  let testUserBrookfield: any;
  let testUserHines: any;
  let testAlert: any;
  let testDevice: any;

  beforeAll(async () => {
    // Retrieve seed data from DB (which was populated during npm run ingest)
    testUserBrookfield = await prisma.user.findUnique({ where: { token: 'token-alice' } });
    testUserHines = await prisma.user.findUnique({ where: { token: 'token-david' } });
    
    // Find a Brookfield device
    testDevice = await prisma.device.findFirst({
      where: { company: 'Brookfield Properties' }
    });

    if (!testDevice) {
      throw new Error("Seeded devices not found! Please run npm run ingest first.");
    }
  });

  afterAll(async () => {
    // Clean up any test specific records if we created them
    if (testAlert) {
      await prisma.timelineEvent.deleteMany({ where: { alert_id: testAlert.id } });
      await prisma.alert.delete({ where: { id: testAlert.id } });
    }
    await prisma.$disconnect();
  });

  describe('Authentication & Multi-Tenancy', () => {
    it('should return 401 if authorization header is missing', async () => {
      const res = await request(app).get('/users');
      expect(res.status).toBe(401);
      expect(res.body.error).toContain('token is required');
    });

    it('should return 401 if token is invalid', async () => {
      const res = await request(app)
        .get('/users')
        .set('Authorization', 'Bearer invalid-token');
      expect(res.status).toBe(401);
      expect(res.body.error).toContain('Invalid token');
    });

    it('should return 200 and return only same company users for a valid token', async () => {
      const res = await request(app)
        .get('/users')
        .set('Authorization', `Bearer ${testUserBrookfield.token}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);
      
      // All returned users must belong to Brookfield Properties
      res.body.forEach((u: any) => {
        expect(u.company).toBe('Brookfield Properties');
      });
    });

    it('should filter devices by user company', async () => {
      const res = await request(app)
        .get('/devices')
        .set('Authorization', `Bearer ${testUserHines.token}`);
      expect(res.status).toBe(200);
      res.body.forEach((dev: any) => {
        expect(dev.company).toBe('Hines');
      });
    });
  });

  describe('Alert Lifecycle & Status Transition Enforcement', () => {
    beforeEach(async () => {
      // Create a fresh test alert in 'new' status
      const alertId = `TEST-ALT-${Date.now()}`;
      testAlert = await prisma.alert.create({
        data: {
          id: alertId,
          device_id: testDevice.device_id,
          timestamp: Date.now(),
          alert_type: 'vibration_anomaly',
          severity: 'critical',
          status: 'new',
          timeline: {
            create: {
              timestamp: Date.now(),
              action: 'created',
              user_name: 'System',
              details: 'Test alert created'
            }
          }
        }
      });
    });

    afterEach(async () => {
      if (testAlert) {
        await prisma.timelineEvent.deleteMany({ where: { alert_id: testAlert.id } });
        await prisma.alert.delete({ where: { id: testAlert.id } });
        testAlert = null;
      }
    });

    it('should fail to resolve a new alert directly (409 Conflict)', async () => {
      const res = await request(app)
        .post(`/alerts/${testAlert.id}/resolve`)
        .set('Authorization', `Bearer ${testUserBrookfield.token}`)
        .send({
          resolution_type: 'fixed',
          root_cause: 'Testing direct transition failure',
          action_taken: 'None'
        });

      expect(res.status).toBe(409);
      expect(res.body.error).toContain('Must be acknowledged first');
    });

    it('should successfully transition from new -> acknowledged -> resolved', async () => {
      // 1. Acknowledge the alert
      const ackRes = await request(app)
        .post(`/alerts/${testAlert.id}/acknowledge`)
        .set('Authorization', `Bearer ${testUserBrookfield.token}`);
      
      expect(ackRes.status).toBe(200);
      expect(ackRes.body.status).toBe('acknowledged');
      expect(ackRes.body.acknowledged_at).not.toBeNull();
      expect(ackRes.body.timeline.length).toBe(2); // created + acknowledged

      // 2. Resolve the alert
      const resolveRes = await request(app)
        .post(`/alerts/${testAlert.id}/resolve`)
        .set('Authorization', `Bearer ${testUserBrookfield.token}`)
        .send({
          resolution_type: 'fixed',
          root_cause: 'Faulty sensor recalibrated',
          action_taken: 'Replaced sensor battery and ran diagnostics test',
          preventive_measures: 'Schedule checkups',
          time_spent_minutes: 15
        });

      expect(resolveRes.status).toBe(200);
      expect(resolveRes.body.status).toBe('resolved');
      expect(resolveRes.body.resolution_type).toBe('fixed');
      expect(resolveRes.body.resolution_root_cause).toBe('Faulty sensor recalibrated');
      expect(resolveRes.body.resolution_action_taken).toBe('Replaced sensor battery and ran diagnostics test');
      expect(resolveRes.body.resolution_time_spent_minutes).toBe(15);
      expect(resolveRes.body.timeline.length).toBe(3); // created + acknowledged + resolved
    });

    it('should fail to assign an assignee belonging to another company', async () => {
      // Attempt to assign the Brookfield alert to Eva Green (Hines technician)
      const res = await request(app)
        .post(`/alerts/${testAlert.id}/assign`)
        .set('Authorization', `Bearer ${testUserBrookfield.token}`)
        .send({
          assignee_id: 'USR-005', // Eva Green
          note: 'Try to assign cross-company'
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Assignee not found or belongs to a different company');
    });
  });
});
