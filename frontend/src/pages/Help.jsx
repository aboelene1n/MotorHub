import { CarFront, CalendarDays, UserRound, LifeBuoy, ArrowRight } from 'lucide-react';
import SmoothLink from '../components/SmoothLink';
const groups = [
  {
    title: 'Buying a car',
    Icon: CarFront,
    items: [
      [
        'How do I find a car?',
        'Browse Buy a Car, search by brand or model, and open Filters for optional price, location, transmission and fuel preferences. Sort results or move between pages to explore more.',
      ],
      [
        'How do I contact the seller?',
        'Open a sale listing and choose Ask the seller or Request a test drive. Sign in to send an enquiry. Replies and decisions appear in Buyer enquiries and Notifications.',
      ],
      [
        'What should I check before buying?',
        'Confirm the vehicle condition, service history and ownership documents with the seller. Arrange a viewing and ask any questions through Buyer enquiries before agreeing to a purchase.',
      ],
    ],
  },
  {
    title: 'Selling and listings',
    Icon: CarFront,
    items: [
      [
        'How do I list a vehicle?',
        'Sign in, choose List a Vehicle, enter its details and upload up to eight JPG, PNG or WebP photos (5 MB each). Choose Sale or Rent. The price on a rental listing is its daily rate.',
      ],
      [
        'Can I edit or delete my listing?',
        'Use My listings. Listings with future active rentals must have those rentals resolved first. Administrators may hide listings and explain why in a notification. Owners cannot republish a listing hidden by an administrator.',
      ],
    ],
  },
  {
    title: 'Rentals and dates',
    Icon: CalendarDays,
    items: [
      [
        'How does availability work?',
        'Open the calendar on a rental page. Reserved times are indicated; fully reserved days cannot be selected. The complete date/time range is checked again before the booking is saved. Consecutive rentals may meet at the same time.',
      ],
      [
        'How long does approval take?',
        'Owners have up to 24 hours, or until pickup if sooner, to approve a pending request. An expired request releases its dates. You can follow the request status in My bookings.',
      ],
      [
        'Can I cancel or change my rental?',
        'Before pickup, renters can cancel pending or confirmed bookings, and owners can cancel confirmed bookings. A renter may propose new dates for a confirmed future booking; the owner must approve. The original dates stay reserved until approval. Proposed dates are not guaranteed until approved.',
      ],
      [
        'What happens to a payment after cancellation?',
        'Cancelling a paid rental reverses the simulated payment. If an approved date change alters the total, the previous payment is reversed and a new checkout is needed. No real money moves.',
      ],
      [
        'How is the rental price calculated?',
        'Each started 24-hour period counts as one rental day. The backend calculates the total from the saved daily rate. Rentals can last up to 365 days.',
      ],
    ],
  },
  {
    title: 'Your account',
    Icon: UserRound,
    items: [
      [
        'I forgot my password. What do I do?',
        'Use Forgot password on the sign-in page. Reset links expire after 30 minutes and can be used once. With local recovery delivery, the message appears in the administrator’s private Recovery inbox. With email delivery configured, it is sent to your email.',
      ],
      [
        'Where are my updates?',
        'The bell in the header shows unread notifications. Open it for booking decisions, messages and account activity. Notifications refresh while the app is open.',
      ],
      [
        'How do I report a problem?',
        'Use Report listing on a vehicle page, or Contact support for account and platform questions. Signed-in support requests and replies can be tracked on the Contact page.',
      ],
    ],
  },
];
export default function Help({ about = false }) {
  return (
    <main className="container workspace help-page">
      <header className="section-heading">
        <div>
          <span className="eyebrow red">{about ? 'MEET MOTORHUB' : 'A LITTLE GUIDANCE'}</span>
          <h1>{about ? 'Your next drive starts here.' : 'How can we help?'}</h1>
          <p>
            {about
              ? 'A simpler way to buy, sell and rent cars in Egypt.'
              : 'Straightforward answers for buying, selling and renting.'}
          </p>
        </div>
        <SmoothLink className="btn btn-secondary" to="/contact">
          <LifeBuoy size={17} />
          Contact support
        </SmoothLink>
      </header>
      {about ? (
        <>
          <section className="panel">
            <h2>Find. List. Rent.</h2>
            <p>
              MotorHub brings sale listings, rental requests, buyer conversations and account tools
              together. Explore the collection, build a shortlist, contact a seller or request
              rental dates.
            </p>
            <p>
              From your first shortlist to your next rental, keep your conversations, bookings and
              updates in one place. Owners can manage their listings and respond to requests
              directly from their account.
            </p>
            <div className="row-actions">
              <SmoothLink className="btn btn-primary" to="/cars">
                Explore cars
                <ArrowRight size={16} />
              </SmoothLink>
              <SmoothLink className="btn btn-secondary" to="/help">
                Read the guide
              </SmoothLink>
            </div>
          </section>
        </>
      ) : (
        <>
          <nav className="help-topics" aria-label="Help topics">
            {groups.map(({ title, Icon }, i) => (
              <a key={title} href={'#help-' + i}>
                <Icon size={20} />
                {title}
              </a>
            ))}
          </nav>
          {groups.map(({ title, Icon, items }, i) => (
            <section id={'help-' + i} className="panel faq-group" key={title}>
              <h2>
                <Icon size={21} />
                {title}
              </h2>
              {items.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </section>
          ))}
        </>
      )}
    </main>
  );
}
