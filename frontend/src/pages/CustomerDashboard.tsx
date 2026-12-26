import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { useAuth } from '../features/auth/useAuth';
import { getSessionGeneration, isCurrentAuthSession } from '../features/auth/session';
import {
  getAvailableVehicles,
  getCustomerBookings,
  getCustomerPayments,
  getCustomerRentals,
  getRentalFinancialSummary,
} from '../features/customerDashboard/service';
import type {
  Booking,
  DashboardData,
  DashboardSection,
  FinancialSummary,
  Payment,
  Rental,
  Vehicle,
} from '../features/customerDashboard/types';

const emptySection = <T,>(): DashboardSection<T> => ({ data: null, error: null, loading: true });
const initialData = (): DashboardData => ({
  bookings: emptySection<Booking[]>(),
  rentals: emptySection<Rental[]>(),
  vehicles: emptySection<Vehicle[]>(),
  payments: emptySection<{ payments: Payment[]; summaries: FinancialSummary[] }>(),
});

function messageFor(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function asMoney(value: string | number, currency = 'MWK') {
  return new Intl.NumberFormat('en-MW', {
    style: 'currency', currency, maximumFractionDigits: 2,
  }).format(Number(value));
}

function asDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat('en-MW', {
    day: 'numeric', month: 'short', year: 'numeric',
  }).format(date);
}

function statusLabel(status: string) {
  return status.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function SectionState({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry: () => void }) {
  if (loading) return <p className="customer-state" role="status">Loading…</p>;
  if (error) return <div className="customer-state customer-state--error" role="alert"><p>{error}</p><button className="text-button" onClick={onRetry}>Try again</button></div>;
  return null;
}

function BookingList({ bookings }: { bookings: Booking[] }) {
  if (bookings.length === 0) return <div className="customer-empty"><p>You haven’t made any bookings yet.</p><Link className="button" to="/dashboard/vehicles">Browse available vehicles</Link></div>;
  return <div className="booking-list">{bookings.map((booking) => (
    <article className="booking-row" key={booking.id}>
      <div><strong>{booking.vehicle_make} {booking.vehicle_model}</strong><span>{asDate(booking.pickup_date)} – {asDate(booking.return_date)}</span><small><span className="booking-row__reference">{booking.booking_reference}</span> · Requested {asDate(booking.created_at)}</small></div>
      <span className={`status-pill status-pill--${booking.status.toLowerCase()}`}>{statusLabel(booking.status)}</span>
      <Link className="booking-row__link" to={`/dashboard/bookings/${booking.id}`}>View details</Link>
    </article>
  ))}</div>;
}

function VehicleCard({ vehicle }: { vehicle: Vehicle }) {
  return <article className="vehicle-card">
    <div className="vehicle-card__art" aria-hidden="true"><span>{vehicle.make.slice(0, 1)}{vehicle.model.slice(0, 1)}</span></div>
    <div className="vehicle-card__content"><h3>{vehicle.make} {vehicle.model}</h3>
      <p>{vehicle.registration_number} · {vehicle.year_of_manufacture} · {statusLabel(vehicle.transmission)} · {vehicle.seating_capacity} seats</p>
      <div className="vehicle-card__bottom"><strong>{asMoney(vehicle.daily_rental_rate, vehicle.currency)}<small> / day</small></strong><span className="availability"><i /> Available</span></div>
      <div className="vehicle-card__actions"><Link to={`/dashboard/vehicles/${vehicle.id}`}>View details</Link><Link to={`/dashboard/bookings/new?vehicle=${vehicle.id}`}>Request booking</Link></div>
    </div>
  </article>;
}

export type CustomerDashboardView = 'overview' | 'vehicles' | 'bookings' | 'rentals' | 'payments';

export function CustomerDashboard({ view = 'overview' }: { view?: CustomerDashboardView }) {
  const { currentUser } = useAuth();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState<DashboardData>(initialData);
  const [showAllBookings, setShowAllBookings] = useState(false);
  const [showAllVehicles, setShowAllVehicles] = useState(false);
  const [showAllPayments, setShowAllPayments] = useState(false);
  const requestNumber = useRef(0);
  const displayName = [currentUser?.first_name, currentUser?.last_name].filter(Boolean).join(' ')
    || currentUser?.username || 'there';
  const pageHeading = view === 'overview' ? `Welcome back, ${displayName}` : {
    vehicles: 'Browse available vehicles',
    bookings: 'My bookings',
    rentals: 'My rentals',
    payments: 'Payments',
  }[view];

  const load = useCallback(() => {
    const requestId = ++requestNumber.current;
    const session = getSessionGeneration();
    const current = () => requestId === requestNumber.current && isCurrentAuthSession(session);
    setData(initialData());

    const setSection = <K extends keyof DashboardData>(key: K, section: DashboardData[K]) => {
      if (current()) setData((previous) => ({ ...previous, [key]: section }));
    };
    const run = async <T,>(key: 'bookings' | 'rentals' | 'vehicles', request: Promise<T>) => {
      try { setSection(key, { data: await request, error: null, loading: false } as DashboardData[typeof key]); }
      catch (error) { setSection(key, { data: null, error: messageFor(error), loading: false } as DashboardData[typeof key]); }
    };

    const rentalsRequest = getCustomerRentals();
    void run('bookings', getCustomerBookings());
    void run('rentals', rentalsRequest);
    void run('vehicles', getAvailableVehicles());
    void (async () => {
      try {
        const [payments, rentals] = await Promise.all([getCustomerPayments(), rentalsRequest]);
        const summaries = await Promise.all(rentals.map((rental) => getRentalFinancialSummary(rental.id)));
        setSection('payments', { data: { payments, summaries }, error: null, loading: false });
      } catch (error) {
        setSection('payments', { data: null, error: messageFor(error), loading: false });
      }
    })();
  }, []);

  useEffect(() => {
    load();
    return () => { requestNumber.current += 1; };
  }, [currentUser?.username, currentUser?.first_name, currentUser?.last_name, load]);

  const pendingCount = data.bookings.data?.filter((booking) => booking.status === 'PENDING').length;
  const approvedCount = data.bookings.data?.filter((booking) => booking.status === 'APPROVED').length;
  const activeCount = data.rentals.data?.filter((rental) => rental.status === 'ACTIVE').length;
  const activeRental = data.rentals.data?.find((rental) => rental.status === 'ACTIVE');
  const completedPayments = data.payments.data?.payments.filter((payment) => payment.status === 'COMPLETED') ?? [];
  const financialSummaries = data.payments.data?.summaries ?? [];
  const totalPaid = financialSummaries.reduce(
    (total, summary) => total + Number(summary.total_completed_payments), 0,
  );
  const hasCompleteBalance = financialSummaries.length > 0
    && financialSummaries.every((summary) => summary.outstanding_balance !== null);
  const outstanding = hasCompleteBalance
    ? financialSummaries.reduce((total, summary) => total + Number(summary.outstanding_balance), 0)
    : null;
  const paymentCurrency = financialSummaries[0]?.currency ?? completedPayments[0]?.currency ?? 'MWK';

  return <div className="customer-dashboard">
    <section className="customer-welcome"><div><p className="eyebrow">Customer dashboard</p><h2>{pageHeading}</h2><p>{view === 'overview' ? 'Manage your bookings and find your next rental vehicle.' : 'Manage your rental activity and account information.'}</p></div>{view !== 'vehicles' && <a className="button" href="/dashboard/vehicles">Browse vehicles</a>}</section>

    {view === 'overview' && <section className="summary-grid" aria-label="Booking summary">
      {[['Pending bookings', pendingCount, 'bookings'], ['Approved bookings', approvedCount, 'bookings'], ['Active rentals', activeCount, 'rentals']].map(([label, count, key]) => {
        const section = data[key as 'bookings' | 'rentals'];
        return <article className="summary-card" key={String(label)}><span>{label}</span>
          {section.loading ? <b className="summary-card__loading" role="status">Loading</b> : section.error ? <b aria-label="Unavailable">—</b> : <b>{count}</b>}
        </article>;
      })}
    </section>}

    {view === 'bookings' && searchParams.has('created') && <p className="form-success" role="status">Booking request submitted. Your new booking appears below.</p>}

    <div className={`customer-content-grid${view === 'overview' ? '' : ' customer-content-grid--single'}`}>
      {(view === 'overview' || view === 'bookings') && <>
      <section className="customer-panel customer-panel--wide" id="bookings">
        <div className="panel-heading"><div><p className="eyebrow">Your activity</p><h2>{view === 'bookings' || showAllBookings ? 'All bookings' : 'Recent bookings'}</h2></div>{view === 'bookings' ? <button className="text-button" onClick={load} disabled={data.bookings.loading}>Refresh booking status</button> : view === 'overview' && (data.bookings.data?.length ?? 0) > 5 && <button className="text-button" onClick={() => setShowAllBookings((visible) => !visible)}>{showAllBookings ? 'Show recent' : 'View all'}</button>}</div>
        <SectionState loading={data.bookings.loading} error={data.bookings.error} onRetry={load} />
        {!data.bookings.loading && !data.bookings.error && <BookingList bookings={view === 'bookings' || showAllBookings ? data.bookings.data ?? [] : (data.bookings.data ?? []).slice(0, 5)} />}
      </section>
      </>}

      {(view === 'overview' || view === 'rentals') && <>
      <section className="customer-panel" id="rentals">
        <div className="panel-heading"><div><p className="eyebrow">On the road</p><h2>{view === 'rentals' ? 'Rental activity' : 'Current rental'}</h2></div></div>
        <SectionState loading={data.rentals.loading} error={data.rentals.error} onRetry={load} />
        {!data.rentals.loading && !data.rentals.error && <>
          {activeRental ? <div className="rental-summary"><span className="rental-icon" aria-hidden="true">↗</span><h3>{activeRental.vehicle_make} {activeRental.vehicle_model}</h3><p>{asDate(activeRental.expected_collection_at)} – {asDate(activeRental.expected_return_at)}</p><span className="status-pill status-pill--active">Active</span>{view === 'overview' && <a className="text-link" href="/dashboard/payments">View payment details</a>}</div> : view === 'overview' && <div className="customer-empty customer-empty--small"><p>You don’t have an active rental right now.</p><a href="/dashboard/vehicles">Find a vehicle</a></div>}
          {view === 'rentals' && (data.rentals.data?.length ?? 0) === 0 && <div className="customer-empty customer-empty--small"><p>You don’t have any rentals yet.</p><a href="/dashboard/vehicles">Browse available vehicles</a></div>}
          {(view === 'rentals' ? data.rentals.data ?? [] : []).filter((rental) => rental.id !== activeRental?.id).map((rental) => <article className="rental-history-row" key={rental.id}><div><strong>{rental.vehicle_make} {rental.vehicle_model}</strong><span>{asDate(rental.expected_collection_at)} – {asDate(rental.expected_return_at)}</span></div><span className={`status-pill status-pill--${rental.status.toLowerCase()}`}>{statusLabel(rental.status)}</span></article>)}
        </>}
      </section>
      </>}

      {(view === 'overview' || view === 'vehicles') && <>
      <section className="customer-panel customer-panel--wide" id="vehicles">
        <div className="panel-heading"><div><p className="eyebrow">Ready when you are</p><h2>Available vehicles</h2></div><div className="panel-heading__actions">{view === 'overview' && (data.vehicles.data?.length ?? 0) > 3 && <button className="text-button" onClick={() => setShowAllVehicles((visible) => !visible)}>{showAllVehicles ? 'Show fewer' : 'View all'}</button>}<span className="panel-note">Availability can change</span></div></div>
        <SectionState loading={data.vehicles.loading} error={data.vehicles.error} onRetry={load} />
        {!data.vehicles.loading && !data.vehicles.error && (data.vehicles.data?.length ? <div className="vehicle-grid">{(view === 'vehicles' || showAllVehicles ? data.vehicles.data : data.vehicles.data.slice(0, 3)).map((vehicle) => <VehicleCard key={vehicle.id} vehicle={vehicle} />)}</div> : <div className="customer-empty"><p>No vehicles are currently available. Please check back soon.</p></div>)}
      </section>
      </>}

      {(view === 'overview' || view === 'payments') && <>
      <section className="customer-panel" id="payments">
        <div className="panel-heading"><div><p className="eyebrow">Your account</p><h2>Payments</h2></div>{(data.payments.data?.payments.length ?? 0) > 3 && <button className="text-button" onClick={() => setShowAllPayments((visible) => !visible)}>{showAllPayments ? 'Show recent' : 'View all'}</button>}</div>
        <SectionState loading={data.payments.loading} error={data.payments.error} onRetry={load} />
        {!data.payments.loading && !data.payments.error && <div className="payment-overview">
          <div><span>Total paid</span><strong>{financialSummaries.length ? asMoney(totalPaid, paymentCurrency) : 'Not available yet'}</strong></div>
          <div><span>Outstanding balance</span><strong>{outstanding === null ? 'Not available yet' : asMoney(outstanding, paymentCurrency)}</strong></div>
          <h3>{showAllPayments ? 'All payments' : 'Recent payments'}</h3>
          {(data.payments.data?.payments.length ?? 0) === 0
            ? <p className="payment-empty">No payments recorded yet.</p>
            : (view === 'payments' || showAllPayments ? data.payments.data?.payments ?? [] : (data.payments.data?.payments ?? []).slice(0, 3)).map((payment) => <div className="payment-row" key={payment.id}><span>{asDate(payment.payment_date)} · {statusLabel(payment.status)}</span><strong>{asMoney(payment.amount, payment.currency)}</strong></div>)}
        </div>}
      </section>
      </>}
    </div>
    <p className="customer-footnote">Vehicle availability is subject to confirmation for your selected dates.</p>
    <span className="sr-only" aria-live="polite">{data.bookings.loading || data.rentals.loading || data.vehicles.loading || data.payments.loading ? 'Dashboard information is loading' : 'Dashboard information loaded'}</span>
  </div>;
}
