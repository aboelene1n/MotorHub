// Fixed seed ownership keys. No model, route or frontend changes are required.
const crypto = require('crypto');
const mongoose = require('mongoose');
const inventory = require('./demoMarketplace.json');
const photos = require('./demoPhotos.json');
const PREFIX = 'motorhub-instructor-v1/';
const DAY = 86400000;
const personas = [
  [
    'seller-a',
    'Ahmed Hassan',
    'ahmed.hassan@motorhub.example',
    'user',
    'Listings, booking approvals, enquiries',
  ],
  [
    'seller-b',
    'Mohamed Adel',
    'mohamed.adel@motorhub.example',
    'user',
    'Second owner and rental history',
  ],
  [
    'renter',
    'Omar Mahmoud',
    'omar.mahmoud@motorhub.example',
    'user',
    'Rentals, receipts, favorites, notifications',
  ],
  [
    'buyer',
    'Youssef Khaled',
    'youssef.khaled@motorhub.example',
    'user',
    'Questions, test drives, support and recovery',
  ],
  [
    'suspended',
    'Mostafa Ibrahim',
    'mostafa.ibrahim@motorhub.example',
    'user',
    'Suspended sign-in and admin restoration',
  ],
  [
    'empty',
    'Sara Mahmoud',
    'sara.mahmoud@motorhub.example',
    'user',
    'Empty states and account editing',
  ],
];
const keyFor = (model, key) => `${PREFIX}${model}/${key}`;
const idFor = (model, key) =>
  new mongoose.Types.ObjectId(
    crypto.createHash('sha256').update(keyFor(model, key)).digest('hex').slice(0, 24),
  );

function buildScenario({ now = new Date(), hashes = {}, versions = {}, adminId } = {}) {
  const records = [];
  const at = (days, hours = 0) => new Date(+now + days * DAY + hours * 3600000);
  const user = (key) => (key === 'admin' ? adminId : idFor('User', key));
  const vehicle = (key) => idFor('Vehicle', key);
  function add(model, key, fields, state, actors, feature, age = 0) {
    const record = {
      model,
      key,
      demoKey: keyFor(model, key),
      id: idFor(model, key),
      fields: { ...fields, createdAt: at(-age), updatedAt: at(-age) },
      state,
      actors,
      feature,
    };
    records.push(record);
    return record;
  }
  personas.forEach(([key, name, email, role, purpose], i) =>
    add(
      'User',
      key,
      {
        name,
        email,
        role,
        password: hashes[key],
        phone: `+20100000100${i}`,
        isSuspended: key === 'suspended',
        tokenVersion: versions[key] || 0,
      },
      key === 'suspended' ? 'Suspended' : key === 'empty' ? 'Empty account' : 'Active',
      key,
      purpose,
      Math.max(0, 6 - i),
    ),
  );

  inventory.forEach(({ key, asset, owner, feature, ...fields }, i) => {
    add(
      'Vehicle',
      key,
      { ...fields, images: photos[asset], seller: user(owner) },
      fields.moderationStatus === 'Hidden' ? 'Hidden / Available' : fields.status,
      owner,
      feature,
      6 - (i % 7),
    );
  });
  const price = (key) => records.find((r) => r.model === 'Vehicle' && r.key === key).fields.price;
  function booking(key, listing, owner, status, start, end, paymentState, age) {
    const totalDays = end - start,
      totalPrice = totalDays * price(listing);
    return add(
      'Booking',
      key,
      {
        vehicle: vehicle(listing),
        owner: user(owner),
        renter: user('renter'),
        status,
        startDate: at(start),
        endDate: at(end),
        totalDays,
        totalPrice,
        dailyRate: price(listing),
        payment: {
          status: paymentState || 'Unpaid',
          mode: 'Demo',
          currency: 'EGP',
          amount: paymentState ? totalPrice : 0,
          reference: paymentState ? `DEMO-SCENARIO-${key.toUpperCase()}` : '',
          ...(paymentState ? { paidAt: at(-Math.max(0.1, age - 1)) } : {}),
          ...(paymentState === 'Refunded' ? { refundedAt: at(-0.25) } : {}),
        },
      },
      `${status}${paymentState ? ' / ' + paymentState : ' / Unpaid'}`,
      `renter → ${owner}`,
      key,
      age,
    );
  }
  const pending = booking('pending', 'rental-calendar', 'seller-a', 'Pending', 2, 4, null, 1 / 24);
  pending.fields.expiresAt = at(0, 23);
  pending.feature = 'Owner can approve/reject now; pending dates are reserved';
  booking('checkout', 'rental-calendar', 'seller-a', 'Confirmed', 6, 8, null, 6).feature =
    'Renter can open checkout and make a demo payment now';
  booking('paid', 'rental-calendar', 'seller-a', 'Confirmed', 10, 12, 'Paid', 5).feature =
    'Persistent paid demo receipt and upcoming cancellation';
  const change = booking(
    'reschedule',
    'rental-calendar',
    'seller-a',
    'Confirmed',
    14,
    16,
    'Paid',
    2,
  );
  change.fields.changeRequest = {
    startDate: at(18),
    endDate: at(21),
    totalDays: 3,
    totalPrice: price('rental-calendar') * 3,
    requestedAt: at(0, -0.25),
    expiresAt: at(0, 23),
    status: 'Pending',
  };
  change.state = 'Confirmed / Paid / Pending reschedule';
  change.feature =
    'Owner can approve/reject; approving changes total and reverses old demo receipt';
  booking('completed', 'rental-seller-b', 'seller-b', 'Completed', -4, -2, 'Paid', 6).feature =
    'Finished rental and receipt history';
  booking(
    'cancelled-refunded',
    'rental-seller-b',
    'seller-b',
    'Cancelled',
    12,
    14,
    'Refunded',
    5,
  ).feature = 'Cancelled rental and reversed demo receipt';
  booking('rejected', 'rental-history', 'seller-a', 'Rejected', 4, 6, null, 3).feature =
    'Rejected request history; dates are free';
  const expired = booking('expired', 'rental-history', 'seller-a', 'Expired', 7, 9, null, 25 / 24);
  expired.fields.expiresAt = at(0, -1);
  expired.feature = 'Expired request history; dates are free';

  const favorites = [
    ['renter-calendar', 'renter', 'rental-calendar'],
    ['renter-mercedes', 'renter', 'rental-seller-b'],
    ['renter-live', 'renter', 'rental-live'],
    ['buyer-gallery', 'buyer', 'sale-gallery'],
    ['buyer-mercedes', 'buyer', 'sale-seller-b'],
    ['buyer-new', 'buyer', 'sale-new-01'],
  ];
  favorites.forEach(([key, who, listing], i) =>
    add(
      'Favorite',
      key,
      { user: user(who), vehicle: vehicle(listing) },
      'Saved',
      who,
      'Saved vehicles; remove/re-add through the UI',
      i % 3,
    ),
  );
  function enquiry(key, buyer, listing, owner, type, status, messages, preferredDay, age) {
    return add(
      'Inquiry',
      key,
      {
        vehicle: vehicle(listing),
        buyer: user(buyer),
        seller: user(owner),
        type,
        status,
        ...(preferredDay === undefined ? {} : { preferredDate: at(preferredDay) }),
        messages: messages.map(([author, text], i) => ({
          author: user(author),
          text,
          sentAt: at(-age, i / 12),
        })),
      },
      `${type} / ${status}`,
      `${buyer} ↔ ${owner}`,
      'Tracked conversation and status history',
      age,
    );
  }
  enquiry(
    'question-open',
    'buyer',
    'sale-gallery',
    'seller-a',
    'Question',
    'Open',
    [
      ['buyer', 'Does the car have a service history?'],
      [
        'seller-a',
        'Yes, the service records are available. You can review them when you view the car.',
      ],
      ['buyer', 'Thank you. Can we arrange a viewing?'],
    ],
    undefined,
    2,
  ).feature = 'Open three-message conversation; either participant can reply now';
  enquiry(
    'test-drive-open',
    'buyer',
    'sale-gallery',
    'seller-a',
    'TestDrive',
    'Open',
    [['buyer', 'Please confirm this future test-drive request.']],
    3,
    0.25,
  ).feature = 'Seller can accept or decline now';
  enquiry(
    'test-drive-accepted',
    'buyer',
    'sale-seller-b',
    'seller-b',
    'TestDrive',
    'Accepted',
    [
      ['buyer', 'Could I book a viewing?'],
      [
        'seller-b',
        'Your test drive is confirmed. I will send you the meeting point before your visit.',
      ],
    ],
    5,
    3,
  ).feature = 'Accepted test-drive history; conversation remains open';
  enquiry(
    'test-drive-declined',
    'buyer',
    'sale-live',
    'seller-a',
    'TestDrive',
    'Declined',
    [
      ['buyer', 'Could I visit at the requested time?'],
      [
        'seller-a',
        'Sorry, that time is unavailable. Please send another request for a different day.',
      ],
    ],
    -1,
    4,
  ).feature = 'Declined test drive; no more replies';
  enquiry(
    'question-closed',
    'buyer',
    'sale-sold',
    'seller-a',
    'Question',
    'Closed',
    [
      ['buyer', 'Is the car still available?'],
      ['seller-a', 'The car has been sold. Thank you for your interest.'],
    ],
    undefined,
    5,
  ).feature = 'Closed conversation and sold-listing history';
  enquiry(
    'renter-question',
    'renter',
    'sale-seller-b',
    'seller-b',
    'Question',
    'Open',
    [
      ['renter', 'Can you share more information about this sale listing?'],
      [
        'seller-b',
        'Of course. The car is available to view this week. Which details would you like to know?',
      ],
    ],
    undefined,
    1,
  ).feature = 'Renter has an enquiry and an unread reply';

  const notices = [
    [
      'renter-request',
      'renter',
      'Rental request sent',
      'Your Toyota Corolla request is waiting for the owner.',
      '/bookings',
      false,
      0,
    ],
    [
      'renter-paid',
      'renter',
      'Payment recorded',
      'A simulated payment was recorded. No real money was charged.',
      '/bookings',
      true,
      3,
    ],
    [
      'renter-refund',
      'renter',
      'Rental cancelled',
      'Your cancelled rental payment has been reversed. The updated receipt is in your bookings.',
      '/bookings',
      true,
      1,
    ],
    [
      'renter-reply',
      'renter',
      'New enquiry reply',
      'Mohamed Adel replied to your vehicle question.',
      `/enquiries/${idFor('Inquiry', 'renter-question')}`,
      false,
      0.5,
    ],
    [
      'seller-request',
      'seller-a',
      'New rental request',
      'Omar Mahmoud requested the Toyota Corolla. Review the pending request.',
      '/bookings?view=received',
      false,
      0,
    ],
    [
      'seller-reschedule',
      'seller-a',
      'Date change requested',
      'Review the proposed dates; original dates remain reserved.',
      '/bookings?view=received',
      false,
      0,
    ],
    [
      'seller-hidden',
      'seller-a',
      'Listing hidden',
      'The Porsche was hidden with a reason. Review My listings.',
      '/my-listings',
      true,
      2,
    ],
    [
      'seller-enquiry',
      'seller-a',
      'Test-drive request',
      'Youssef Khaled requested a future test drive.',
      '/enquiries?view=received',
      false,
      0.25,
    ],
    [
      'buyer-accepted',
      'buyer',
      'Enquiry accepted',
      'Mohamed Adel accepted your test-drive request.',
      `/enquiries/${idFor('Inquiry', 'test-drive-accepted')}`,
      true,
      2,
    ],
    [
      'buyer-declined',
      'buyer',
      'Enquiry declined',
      'Ahmed Hassan declined the earlier test-drive request.',
      `/enquiries/${idFor('Inquiry', 'test-drive-declined')}`,
      true,
      1,
    ],
    [
      'buyer-report',
      'buyer',
      'Report reviewed',
      'Your listing report was resolved after moderation review.',
      '/cars',
      false,
      1,
    ],
    [
      'buyer-reply',
      'buyer',
      'New enquiry reply',
      'Ahmed Hassan replied to your enquiry.',
      `/enquiries/${idFor('Inquiry', 'question-open')}`,
      false,
      0.5,
    ],
  ];
  notices.forEach(([key, who, title, message, href, read, age]) =>
    add(
      'Notification',
      key,
      { user: user(who), title, message, href, readAt: read ? at(-age, 0.25) : null },
      read ? 'Read' : 'Unread',
      who,
      title,
      age,
    ),
  );
  add(
    'Report',
    'open',
    {
      vehicle: vehicle('sale-seller-b'),
      reporter: user('buyer'),
      reason: 'The description does not match the listed equipment. Could you review it?',
      status: 'Open',
    },
    'Open',
    'buyer → admin / seller-b',
    'Admin Resolve or Dismiss action',
    1,
  );
  add(
    'Report',
    'resolved',
    {
      vehicle: vehicle('sale-hidden'),
      reporter: user('buyer'),
      reason: 'The mileage shown in the description differs from the listing details.',
      status: 'Resolved',
      reviewedBy: user('admin'),
      adminNote: 'Reviewed. Listing hidden until its owner confirms the mileage.',
    },
    'Resolved',
    'buyer → admin / seller-a',
    'Finished moderation decision and hidden listing',
    3,
  );
  add(
    'Report',
    'dismissed',
    {
      vehicle: vehicle('sale-gallery'),
      reporter: user('renter'),
      reason: 'I think this listing may have been posted twice. Can you check?',
      status: 'Dismissed',
      reviewedBy: user('admin'),
      adminNote:
        'Reviewed the listing and seller information. No duplicate active listing was found.',
    },
    'Dismissed',
    'renter → admin / seller-a',
    'Dismissed report history',
    4,
  );
  add(
    'SupportTicket',
    'open-user',
    {
      user: user('renter'),
      name: 'Omar Mahmoud',
      email: personas.find((p) => p[0] === 'renter')[2],
      topic: 'Rentals',
      message: 'Where can I review my pickup details?',
      status: 'Open',
    },
    'Open / signed in',
    'renter → admin',
    'Admin reply; renter sees tracked response',
    0.5,
  );
  add(
    'SupportTicket',
    'open-guest',
    {
      name: 'Nour Ahmed',
      email: 'nour.ahmed@motorhub.example',
      topic: 'Buying',
      message: 'How do I arrange a viewing before buying a car?',
      status: 'Open',
    },
    'Open / guest',
    'guest → admin',
    'Guest handling and separate-delivery notice',
    1.5,
  );
  add(
    'SupportTicket',
    'resolved',
    {
      user: user('buyer'),
      name: 'Youssef Khaled',
      email: personas.find((p) => p[0] === 'buyer')[2],
      topic: 'Account',
      message: 'Where do I find my seller conversations?',
      status: 'Resolved',
      adminNote:
        'Open your account menu and choose Buyer enquiries. Your conversations are saved there.',
    },
    'Resolved / replied',
    'buyer ↔ admin',
    'Tracked support history with administrator reply',
    3,
  );
  return records;
}
module.exports = { PREFIX, DAY, personas, keyFor, idFor, buildScenario };
