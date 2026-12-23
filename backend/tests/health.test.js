import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

let app;

before(async () => {
  process.env.NODE_ENV = 'test';
  const { createApp } = await import('../src/app.js');
  app = createApp();
});

describe('API Foundation', () => {
  it('GET /api/v1/health returns a healthy status envelope with security headers', async () => {
    const response = await request(app).get('/api/v1/health');

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.service, 'inningsdesk-backend');
    assert.equal(response.body.data.status, 'ok');
    assert.equal(response.body.data.database, 'disconnected');
    assert.ok(typeof response.body.data.uptimeSeconds === 'number');
    assert.ok(typeof response.body.data.timestamp === 'string');

    // Helmet headers
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
    assert.equal(response.headers['x-powered-by'], undefined);
  });

  it('returns consistent 404 JSON envelope for unknown routes', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.equal(response.body.error.code, 'ROUTE_NOT_FOUND');
    assert.match(response.body.message, /Route not found/);
  });

  it('rejects disallowed CORS origins', async () => {
    const response = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://untrusted.example.com');

    assert.equal(response.status, 403);
    assert.equal(response.body.success, false);
    assert.equal(response.body.error.code, 'CORS_FORBIDDEN');
  });

  it('allows configured CORS origin', async () => {
    const response = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');

    assert.equal(response.status, 200);
    assert.equal(response.headers['access-control-allow-origin'], 'http://localhost:5173');
    assert.equal(response.headers['access-control-allow-credentials'], 'true');
  });
});
