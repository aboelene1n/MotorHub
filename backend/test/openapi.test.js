const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  parser = require('@apidevtools/swagger-parser'),
  spec = require('../docs/openapi');
test('OpenAPI document validates and describes all feature groups', async () => {
  await parser.validate(JSON.parse(JSON.stringify(spec)));
  for (const path of [
    '/vehicles',
    '/vehicles/{id}/availability',
    '/bookings/{id}/reschedule',
    '/inquiries',
    '/admin/bookings',
    '/admin/mailbox',
    '/uploads',
    '/auth/forgot-password',
  ])
    assert.ok(spec.paths[path], path);
  assert.equal(spec.paths['/vehicles'].get.security.length, 0);
  assert.equal(spec.paths['/auth/register'].post.responses[202].description, 'Success');
  assert.equal(spec.components.schemas.VehicleInput.properties.location.enum.length, 27);
  const ids = Object.values(spec.paths).flatMap((p) => Object.values(p).map((o) => o.operationId));
  assert.equal(new Set(ids).size, ids.length);
});
