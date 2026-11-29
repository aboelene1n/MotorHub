const { governorates } = require('../lib/locations');
const ref = (name) => ({ $ref: '#/components/schemas/' + name });
const object = (properties) => ({ type: 'object', properties });
const string = { type: 'string' },
  dateTime = { type: 'string', format: 'date-time' },
  id = { type: 'string', pattern: '^[a-fA-F0-9]{24}$' };
const required = (properties, keys) => ({ ...object(properties), required: keys });
const enumString = (values) => ({ type: 'string', enum: values });
const json = (schema) => ({ 'application/json': { schema } });
const response = (description, schema) => ({
  description,
  ...(schema ? { content: json(schema) } : {}),
});
const body = (schema) => ({ required: true, content: json(schema) });
const paging = [
  {
    name: 'page',
    in: 'query',
    schema: { type: 'integer', minimum: 1, maximum: 100000, default: 1 },
  },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 20 } },
];
const statusParam = (values) => ({ name: 'status', in: 'query', schema: enumString(values) });
const paths = {};
let sequence = 0;
function add(
  path,
  method,
  summary,
  tag,
  { schema, publicRoute = false, parameters = [], result, success = 200, description } = {},
) {
  const params = [...parameters];
  for (const match of path.matchAll(/\{([^}]+)\}/g))
    params.push({
      name: match[1],
      in: 'path',
      required: true,
      schema:
        match[1] === 'filename' ? { type: 'string', pattern: '^[a-f0-9-]+\\.(png|jpg|webp)$' } : id,
    });
  const operation = {
    summary,
    tags: [tag],
    operationId: `operation${++sequence}`,
    responses: {
      [success]: response('Success', result || { type: 'object', additionalProperties: true }),
      400: response('Validation error', ref('Error')),
      401: response('Sign in required or session expired', ref('Error')),
      403: response('Not authorized or untrusted write origin', ref('Error')),
      404: response('Resource not found', ref('Error')),
      409: response('Conflict with current record state', ref('Error')),
      429: response('Rate limit exceeded', ref('Error')),
    },
  };
  if (description) operation.description = description;
  if (publicRoute) operation.security = [];
  if (schema) operation.requestBody = body(schema);
  if (params.length) operation.parameters = params;
  (paths[path] ||= {})[method] = operation;
}
const credentials = required(
  {
    email: { type: 'string', format: 'email' },
    password: { type: 'string', minLength: 8, maxLength: 72 },
  },
  ['email', 'password'],
);
const vehicle = required(
  {
    title: string,
    brand: string,
    model: string,
    year: { type: 'integer', minimum: 1900 },
    price: { type: 'number', minimum: 0 },
    description: string,
    mileage: { type: 'number', minimum: 0 },
    transmission: enumString(['Automatic', 'Manual']),
    fuelType: enumString(['Petrol', 'Diesel', 'Electric', 'Hybrid']),
    condition: enumString(['New', 'Used']),
    listingType: enumString(['Sale', 'Rent']),
    location: enumString(governorates),
    bodyType: string,
    images: { type: 'array', maxItems: 8, items: { type: 'string' } },
    status: enumString(['Available', 'Sold', 'Rented']),
  },
  [
    'title',
    'brand',
    'model',
    'year',
    'price',
    'description',
    'transmission',
    'fuelType',
    'listingType',
    'location',
  ],
);
const range = required({ startDate: dateTime, endDate: dateTime }, ['startDate', 'endDate']);
const adminList = (extra) => [
  ...paging,
  { name: 'q', in: 'query', schema: { type: 'string', maxLength: 200 } },
  ...(extra ? [statusParam(extra)] : []),
];
add('/health', 'get', 'API and database status', 'System', {
  publicRoute: true,
  result: object({ status: string, database: string }),
});
add('/auth/register', 'post', 'Request account creation', 'Accounts', {
  publicRoute: true,
  success: 202,
  schema: required(
    {
      ...credentials.properties,
      name: { type: 'string', maxLength: 100 },
      phone: {
        type: 'string',
        description: 'Optional + and 10–15 digits; spaces, parentheses and hyphens accepted.',
      },
    },
    ['name', 'email', 'password'],
  ),
  description:
    'Always returns the same acknowledgement for new and existing email addresses. Sign in explicitly afterward. Does not accept admin roles.',
});
add('/auth/login', 'post', 'Sign in', 'Accounts', {
  publicRoute: true,
  schema: {
    ...credentials,
    properties: {
      ...credentials.properties,
      password: {
        type: 'string',
        description: 'Existing shorter passwords still work; new passwords require 8 characters.',
      },
    },
  },
  result: object({ token: string, user: ref('User') }),
  description:
    'Sets an httpOnly SameSite=Lax cookie. The token is also returned for API clients; the browser app does not persist it in localStorage.',
});
add('/auth/logout', 'post', 'Clear the browser session cookie', 'Accounts', { publicRoute: true });
add('/auth/profile', 'get', 'Read your profile', 'Accounts', { result: ref('User') });
add('/auth/profile', 'patch', 'Update your name and phone', 'Accounts', {
  schema: required({ name: { type: 'string', maxLength: 100 }, phone: string }, ['name']),
  result: object({ user: ref('User') }),
});
add('/auth/password', 'patch', 'Change your known password', 'Accounts', {
  schema: required({ currentPassword: string, newPassword: { type: 'string', minLength: 8 } }, [
    'currentPassword',
    'newPassword',
  ]),
  description: 'Invalidates older sessions and issues a fresh browser session.',
});
add('/auth/recovery-options', 'get', 'Inspect reset-mail delivery mode', 'Accounts', {
  publicRoute: true,
  result: object({ deliveryMode: enumString(['demo', 'email']) }),
});
add('/auth/forgot-password', 'post', 'Request a password-reset link', 'Accounts', {
  publicRoute: true,
  success: 202,
  schema: required({ email: { type: 'string', format: 'email' } }, ['email']),
  description:
    'Demo mode writes to the private admin inbox; it sends no external email. Existing/unknown accounts receive the same acknowledgement.',
});
add('/auth/reset-password', 'post', 'Use a single-use reset link', 'Accounts', {
  publicRoute: true,
  schema: required(
    {
      token: { type: 'string', pattern: '^[a-f0-9]{64}$' },
      newPassword: { type: 'string', minLength: 8 },
    },
    ['token', 'newPassword'],
  ),
  description: 'Reset links expire after 30 minutes. Successful reset revokes existing sessions.',
});
const collectionParameters = [
  ...paging.filter((x) => x.name !== 'limit'),
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 48, default: 12 } },
  ...['search', 'brand', 'model', 'bodyType'].map((name) => ({
    name,
    in: 'query',
    schema: string,
  })),
  { name: 'location', in: 'query', schema: enumString(governorates) },
  { name: 'listingType', in: 'query', schema: enumString(['Sale', 'Rent']) },
  { name: 'transmission', in: 'query', schema: vehicle.properties.transmission },
  { name: 'fuelType', in: 'query', schema: vehicle.properties.fuelType },
  ...['minYear', 'maxYear'].map((name) => ({
    name,
    in: 'query',
    schema: { type: 'integer', minimum: 1980, maximum: 2027 },
  })),
  ...['minPrice', 'maxPrice'].map((name) => ({
    name,
    in: 'query',
    schema: { type: 'number', minimum: 0 },
  })),
  {
    name: 'sort',
    in: 'query',
    schema: enumString(['newest', 'oldest', 'price_asc', 'price_desc', 'year_desc', 'mileage_asc']),
  },
];
add('/vehicles', 'get', 'Search, filter, sort and paginate vehicles', 'Vehicles', {
  publicRoute: true,
  parameters: collectionParameters,
  result: ref('VehiclePage'),
  description:
    'Anonymous responses expose seller names without email or phone. Known legacy city names map to governorates.',
});
add('/vehicles', 'post', 'Create your vehicle listing', 'Vehicles', {
  schema: ref('VehicleInput'),
  success: 201,
  result: object({ vehicle: ref('Vehicle') }),
});
add('/vehicles/my-listings', 'get', 'List your vehicles', 'Vehicles', {
  result: { type: 'array', items: ref('Vehicle') },
});
add('/vehicles/{id}', 'get', 'Read a vehicle', 'Vehicles', {
  publicRoute: true,
  result: ref('Vehicle'),
  description:
    'Signed-in visitors may see seller contact details. Hidden listings are restricted to authorized participants/owners/admins.',
});
add('/vehicles/{id}', 'put', 'Update a listing you manage', 'Vehicles', {
  schema: { ...vehicle, required: [] },
  result: object({ vehicle: ref('Vehicle') }),
  description:
    'Active rentals must be resolved first. Removed upload photos are deleted when no listing references them.',
});
add('/vehicles/{id}', 'delete', 'Delete a listing you manage', 'Vehicles', {
  description:
    'Active rentals must be resolved first. Unreferenced uploaded photographs are cleaned up.',
});
add('/vehicles/{id}/availability', 'get', 'Inspect reserved rental intervals', 'Rentals', {
  publicRoute: true,
  parameters: [
    ...['from', 'to'].map((name) => ({ name, in: 'query', schema: dateTime })),
    {
      name: 'exclude',
      in: 'query',
      schema: id,
      description: 'Only a participant can exclude their matching booking.',
    },
  ],
  result: object({
    intervals: {
      type: 'array',
      items: object({
        startDate: dateTime,
        endDate: dateTime,
        status: enumString(['Pending', 'Confirmed']),
      }),
    },
  }),
});
add('/bookings', 'post', 'Request a rental', 'Rentals', {
  schema: required({ ...range.properties, vehicleId: id }, ['vehicleId', 'startDate', 'endDate']),
  success: 201,
  result: object({ booking: ref('Booking') }),
  description:
    'Server-calculated total. Pending holds expire after 24 hours or at pickup. Overlapping active holds are rejected.',
});
for (const [path, title] of [
  ['my-bookings', 'Rentals you requested'],
  ['received', 'Requests for your vehicles'],
])
  add('/bookings/' + path, 'get', title, 'Rentals', {
    result: { type: 'array', items: ref('Booking') },
  });
add('/bookings/{id}/status', 'patch', 'Owner approval, rejection or completion', 'Rentals', {
  schema: required({ status: enumString(['Confirmed', 'Rejected', 'Completed']) }, ['status']),
});
add('/bookings/{id}/cancel', 'patch', 'Cancel an upcoming rental', 'Rentals', {
  description:
    'Renters may cancel pending/confirmed bookings; owners may cancel confirmed bookings. Paid demo receipts are reversed.',
});
add('/bookings/{id}/reschedule', 'post', 'Propose new dates', 'Rentals', {
  schema: range,
  description:
    'Renter-only, upcoming confirmed rentals. Original dates remain reserved pending owner approval.',
});
add('/bookings/{id}/reschedule', 'patch', 'Review a date-change proposal', 'Rentals', {
  schema: required({ decision: enumString(['Approve', 'Reject']) }, ['decision']),
  description:
    'Owner-only. Conflicts are checked again. A changed total reverses the old demo receipt and requires new demo checkout.',
});
add('/bookings/{id}/checkout', 'get', 'Read renter-only demo checkout', 'Demo payments', {
  result: object({ booking: ref('Booking'), demo: { type: 'boolean', enum: [true] } }),
});
add('/bookings/{id}/demo-payment', 'post', 'Record a simulated payment', 'Demo payments', {
  schema: required({ confirmDemo: { type: 'boolean', enum: [true] } }, ['confirmDemo']),
  description:
    'No real payment occurs. Uses the stored booking amount. Repeated confirmations return the same receipt.',
});
add('/favorites', 'get', 'Read saved vehicles', 'Favorites', {
  result: { type: 'array', items: object({ vehicle: ref('Vehicle') }) },
});
add('/favorites', 'post', 'Save a vehicle', 'Favorites', {
  schema: required({ vehicleId: id }, ['vehicleId']),
  success: 201,
});
add('/favorites/{id}', 'delete', 'Remove a saved vehicle', 'Favorites');
add('/dashboard', 'get', 'Member dashboard summary', 'Accounts');
add('/notifications', 'get', 'Read your notifications', 'Notifications', {
  parameters: paging,
  result: ref('RecordPage'),
});
add('/notifications/read-all', 'patch', 'Mark every notification as read', 'Notifications');
add('/notifications/{id}/read', 'patch', 'Mark one notification as read', 'Notifications');
add('/inquiries', 'post', 'Send a question or test-drive request', 'Enquiries', {
  schema: required(
    {
      vehicleId: id,
      type: enumString(['Question', 'TestDrive']),
      message: { type: 'string', maxLength: 2000 },
      preferredDate: dateTime,
    },
    ['vehicleId', 'type', 'message'],
  ),
  success: 201,
  description: 'Sale listings only. A TestDrive requires a future preferredDate.',
});
add('/inquiries', 'get', 'Read your enquiry threads', 'Enquiries', {
  parameters: [...paging, { name: 'view', in: 'query', schema: enumString(['sent', 'received']) }],
  result: ref('RecordPage'),
});
add('/inquiries/{id}', 'get', 'Read a participant-only thread', 'Enquiries');
add('/inquiries/{id}/messages', 'post', 'Reply to an open enquiry', 'Enquiries', {
  schema: required({ message: { type: 'string', maxLength: 2000 } }, ['message']),
});
add(
  '/inquiries/{id}/status',
  'patch',
  'Accept/decline a test drive or close a thread',
  'Enquiries',
  { schema: required({ status: enumString(['Accepted', 'Declined', 'Closed']) }, ['status']) },
);
add('/reports', 'post', 'Report a listing', 'Reports and support', {
  schema: required({ vehicleId: id, reason: { type: 'string', maxLength: 2000 } }, [
    'vehicleId',
    'reason',
  ]),
  success: 201,
});
add('/support', 'post', 'Create a support request', 'Reports and support', {
  publicRoute: true,
  schema: required(
    {
      name: string,
      email: { type: 'string', format: 'email' },
      topic: enumString(['Account', 'Buying', 'Selling', 'Rentals', 'Other']),
      message: { type: 'string', maxLength: 4000 },
    },
    ['name', 'email', 'topic', 'message'],
  ),
  success: 201,
  description: 'Signed-in requests can track replies. Guests must be contacted separately.',
});
add('/support/mine', 'get', 'Track your support requests', 'Reports and support', {
  result: { type: 'array', items: { type: 'object' } },
});
add('/uploads', 'post', 'Upload a validated image', 'Uploads', {
  schema: required(
    {
      data: {
        type: 'string',
        description: 'PNG/JPEG/WebP base64 data URL; maximum decoded size 5 MB.',
      },
    },
    ['data'],
  ),
  success: 201,
  result: object({ url: string }),
  description:
    '20 attempts per 15 minutes. Per-user quota: 40 files / 100 MB. Listing limit: eight photographs.',
});
add('/uploads/{filename}', 'delete', 'Delete your unattached upload', 'Uploads', {
  description: 'A photo referenced by a listing cannot be deleted directly.',
});
add('/admin/summary', 'get', 'Platform overview and 7-day activity', 'Administration', {
  description: 'Administrator role required for every /admin endpoint.',
});
for (const [name, values] of [
  ['vehicles', ['Published', 'Hidden']],
  ['users', ['Active', 'Suspended', 'Removed']],
  ['bookings', ['Pending', 'Confirmed', 'Completed', 'Cancelled', 'Rejected', 'Expired']],
  ['reports', ['Open', 'Resolved', 'Dismissed']],
  ['support', ['Open', 'Resolved']],
])
  add('/admin/' + name, 'get', 'Search platform ' + name, 'Administration', {
    parameters: adminList(values),
    result: ref('RecordPage'),
  });
add('/admin/users/{id}', 'patch', 'Suspend or restore a member', 'Administration', {
  schema: required({ isSuspended: { type: 'boolean' } }, ['isSuspended']),
  description: 'Cannot suspend administrator accounts. Revokes older sessions.',
});
add('/admin/users/{id}/profile', 'patch', 'Edit member contact details', 'Administration', {
  schema: object({
    name: { type: 'string', maxLength: 100 },
    email: { type: 'string', format: 'email' },
    phone: string,
  }),
  description:
    'Edits name, email and phone only. Administrator and removed accounts are protected. Email changes revoke existing sessions and reset links.',
});
add('/admin/users/{id}/archive', 'patch', 'Remove or restore a member account', 'Administration', {
  schema: required({ archived: { type: 'boolean' } }, ['archived']),
  description:
    'Reversible removal disables sign-in and hides published listings while retaining history. Active rentals must be resolved first. Separately moderated listings remain hidden after restoration.',
});
add('/admin/vehicles/{id}', 'patch', 'Hide or publish a vehicle', 'Administration', {
  schema: required(
    {
      moderationStatus: enumString(['Published', 'Hidden']),
      reason: { type: 'string', maxLength: 2000 },
    },
    ['moderationStatus'],
  ),
  description: 'A reason is required when hiding a listing.',
});
add('/admin/reports/{id}', 'patch', 'Record a report decision', 'Administration', {
  schema: required(
    { status: enumString(['Resolved', 'Dismissed']), note: { type: 'string', maxLength: 2000 } },
    ['status', 'note'],
  ),
});
add('/admin/support/{id}', 'patch', 'Reply and resolve a support request', 'Administration', {
  schema: required({ note: { type: 'string', maxLength: 2000 } }, ['note']),
});
add('/admin/mailbox', 'get', 'Read private local demo reset messages', 'Administration', {
  description:
    'Administrator-only and available only when MAIL_MODE=demo. Never included in distributed source archives.',
});
module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'MotorHub API',
    version: '1.0.0',
    description:
      'Vehicle marketplace and rental demonstration. Payments are simulated. Sign in for cookie authentication or use Authorize with an API bearer token. Protected writes require a trusted Origin for cookie sessions. Admin routes require an administrator role.',
  },
  servers: [{ url: '/api', description: 'API on this host' }],
  tags: [
    'System',
    'Accounts',
    'Vehicles',
    'Rentals',
    'Demo payments',
    'Favorites',
    'Notifications',
    'Enquiries',
    'Reports and support',
    'Uploads',
    'Administration',
  ].map((name) => ({ name })),
  security: [{ CookieAuth: [] }, { BearerAuth: [] }],
  paths,
  components: {
    securitySchemes: {
      CookieAuth: { type: 'apiKey', in: 'cookie', name: 'motorhub_session' },
      BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Message: object({ message: string }),
      Error: required({ message: string }, ['message']),
      User: object({
        id,
        name: string,
        email: { type: 'string', format: 'email' },
        phone: string,
        role: enumString(['user', 'admin']),
      }),
      VehicleInput: vehicle,
      Vehicle: {
        ...vehicle,
        required: [],
        properties: {
          ...vehicle.properties,
          _id: id,
          governorate: enumString(governorates),
          seller: object({
            _id: id,
            name: string,
            email: { type: 'string', description: 'Included only on authenticated detail reads.' },
            phone: string,
          }),
          moderationStatus: enumString(['Published', 'Hidden']),
          createdAt: dateTime,
        },
      },
      VehiclePage: object({
        count: { type: 'integer' },
        page: { type: 'integer' },
        limit: { type: 'integer' },
        totalPages: { type: 'integer' },
        vehicles: { type: 'array', items: ref('Vehicle') },
      }),
      RecordPage: object({
        count: { type: 'integer' },
        page: { type: 'integer' },
        totalPages: { type: 'integer' },
        items: { type: 'array', items: { type: 'object' } },
      }),
      Booking: object({
        _id: id,
        vehicle: { oneOf: [id, ref('Vehicle')] },
        startDate: dateTime,
        endDate: dateTime,
        totalDays: { type: 'integer' },
        totalPrice: { type: 'number' },
        status: enumString([
          'Pending',
          'Confirmed',
          'Rejected',
          'Cancelled',
          'Completed',
          'Expired',
        ]),
        payment: object({
          status: enumString(['Unpaid', 'Paid', 'Refunded']),
          mode: enumString(['Demo']),
          amount: { type: 'number' },
          reference: string,
        }),
      }),
    },
  },
};

// Empty required arrays are invalid in OpenAPI 3.0; omit them for partial updates/read models.
function cleanSchema(value) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach(cleanSchema);
    return;
  }
  if (Array.isArray(value.required) && value.required.length === 0) delete value.required;
  Object.values(value).forEach(cleanSchema);
}
cleanSchema(module.exports);
