import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { getSessionGeneration, isCurrentAuthSession } from '../features/auth/session';
import {
  approveBooking,
  getStaffBooking,
  getStaffBookings,
  rejectBooking,
} from '../features/customerDashboard/service';
import type { Booking } from '../features/customerDashboard/types';
import { ApiRequestError } from '../types/api';

type BookingStatusFilter = 'ALL' | Booking['status'];

function dateLabel(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat('en-MW', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function statusText(status: Booking['status']) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function statusClass(status: string) {
  return `status-pill status-pill--${status.toLowerCase()}`;
}

function errorText(error: unknown, fallback: string) {
  if (error instanceof ApiRequestError) {
    const messages = Object.values(error.fieldErrors ?? {}).flatMap((value) =>
      Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string')
        : typeof value === 'string' ? [value] : [],
    );
    if (messages.length) return messages.join(' ');
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function EmployeeBookingsPage() {
  const [filter, setFilter] = useState<BookingStatusFilter>('ALL');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const generation = getSessionGeneration();
    setLoading(true);
    setError(null);
    getStaffBookings(filter === 'ALL' ? undefined : filter).then((result) => {
      if (active && isCurrentAuthSession(generation)) setBookings(result);
    }).catch((requestError: unknown) => {
      if (active && isCurrentAuthSession(generation)) {
        setError(errorText(requestError, 'Unable to load booking requests.'));
      }
    }).finally(() => {
      if (active && isCurrentAuthSession(generation)) setLoading(false);
    });
    return () => { active = false; };
  }, [filter, attempt]);

  const pendingCount = bookings.filter((booking) => booking.status === 'PENDING').length;

  return <section className="employee-bookings">
    <div className="employee-bookings__heading">
      <div><p className="eyebrow">Operations</p><h2>Booking requests</h2><p>Review customer requests and keep a clear record of every decision.</p></div>
      {filter === 'ALL' && <strong className="employee-bookings__count">{pendingCount} pending</strong>}
    </div>
    <div className="employee-filter" role="group" aria-label="Filter booking requests">
      {(['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as BookingStatusFilter[]).map((status) => (
        <button
          className={filter === status ? 'employee-filter__button employee-filter__button--active' : 'employee-filter__button'}
          key={status}
          type="button"
          onClick={() => setFilter(status)}
        >
          {status === 'ALL' ? 'All' : statusText(status)}
        </button>
      ))}
    </div>
    {loading && <p className="customer-state" role="status">Loading booking requests...</p>}
    {error && <div className="customer-state customer-state--error" role="alert"><p>{error}</p><button className="text-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>}
    {!loading && !error && bookings.length === 0 && <div className="customer-panel employee-empty"><p>No booking requests match this filter.</p></div>}
    {!loading && !error && bookings.length > 0 && <div className="employee-booking-list">
      {bookings.map((booking) => <article className="employee-booking-row" key={booking.id}>
        <div className="employee-booking-row__main">
          <span className="booking-reference">{booking.booking_reference}</span>
          <strong>{booking.vehicle_make} {booking.vehicle_model}</strong>
          <p>{booking.customer_username} · {booking.vehicle_registration_number}</p>
        </div>
        <div className="employee-booking-row__dates">
          <span>{dateLabel(booking.pickup_date)} – {dateLabel(booking.return_date)}</span>
        </div>
        <span className={statusClass(booking.status)}>{statusText(booking.status)}</span>
        <Link className="booking-row__link" to={`/dashboard/bookings/manage/${booking.id}`}>Review details</Link>
      </article>)}
    </div>}
  </section>;
}

export function EmployeeBookingDetailsPage() {
  const { bookingId = '' } = useParams();
  const id = Number(bookingId);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const generation = getSessionGeneration();
    setLoading(true);
    setError(null);
    setBooking(null);
    if (!Number.isInteger(id) || id < 1) {
      setError('This booking could not be found.');
      setLoading(false);
      return () => { active = false; };
    }
    getStaffBooking(id).then((result) => {
      if (active && isCurrentAuthSession(generation)) {
        setBooking(result);
      }
    }).catch((requestError: unknown) => {
      if (active && isCurrentAuthSession(generation)) {
        setError(errorText(requestError, 'Unable to load this booking.'));
      }
    }).finally(() => {
      if (active && isCurrentAuthSession(generation)) setLoading(false);
    });
    return () => { active = false; };
  }, [id, attempt]);

  async function review(action: 'approve' | 'reject') {
    if (!booking || booking.status !== 'PENDING' || acting) return;
    setActing(true);
    setActionError(null);
    setMessage(null);
    const generation = getSessionGeneration();
    try {
      const result = action === 'approve'
        ? await approveBooking(booking.id, reviewNotes)
        : await rejectBooking(booking.id, reviewNotes);
      if (!isCurrentAuthSession(generation)) return;
      setBooking(result);
      setMessage(action === 'approve'
        ? 'Booking approved. The customer will see its new status.'
        : 'Booking rejected. The customer will see its new status.');
    } catch (requestError) {
      if (isCurrentAuthSession(generation)) {
        setActionError(errorText(requestError, 'The booking could not be updated.'));
      }
    } finally {
      if (isCurrentAuthSession(generation)) setActing(false);
    }
  }

  return <section className="customer-panel booking-page" aria-labelledby="employee-booking-title">
    <Link className="back-link" to="/dashboard/bookings">Back to booking requests</Link>
    {loading && <p className="customer-state" role="status">Loading booking details...</p>}
    {error && <div className="customer-state customer-state--error" role="alert"><p>{error}</p><button className="text-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>}
    {message && <p className="form-success" role="status">{message}</p>}
    {booking && !loading && <>
      <p className="eyebrow">Booking request</p>
      <h2 id="employee-booking-title">{booking.vehicle_make} {booking.vehicle_model}</h2>
      <p className="booking-reference">Reference: {booking.booking_reference}</p>
      <span className={statusClass(booking.status)}>{statusText(booking.status)}</span>
      <dl className="vehicle-detail-grid">
        <div><dt>Customer</dt><dd>{booking.customer_username}</dd></div>
        <div><dt>Vehicle registration</dt><dd>{booking.vehicle_registration_number}</dd></div>
        <div><dt>Rental start</dt><dd>{dateLabel(booking.pickup_date)}</dd></div>
        <div><dt>Rental end</dt><dd>{dateLabel(booking.return_date)}</dd></div>
        {booking.pickup_location && <div><dt>Pickup location</dt><dd>{booking.pickup_location}</dd></div>}
        {booking.return_location && <div><dt>Return location</dt><dd>{booking.return_location}</dd></div>}
        {booking.customer_notes && <div className="booking-detail-grid__wide"><dt>Customer notes</dt><dd>{booking.customer_notes}</dd></div>}
        {booking.reviewer_username && <div><dt>Reviewed by</dt><dd>{booking.reviewer_username}</dd></div>}
        {booking.review_notes && <div><dt>Review notes</dt><dd>{booking.review_notes}</dd></div>}
      </dl>
      {booking.status === 'PENDING' && <form className="booking-form">
        <label htmlFor="review-notes">Review notes</label>
        <textarea id="review-notes" value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} rows={4} />
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
        <div className="booking-form__actions">
          <button className="button" type="button" disabled={acting} onClick={() => void review('approve')}>{acting ? 'Saving...' : 'Approve booking'}</button>
          <button className="button button--danger" type="button" disabled={acting} onClick={() => void review('reject')}>{acting ? 'Saving...' : 'Reject booking'}</button>
        </div>
      </form>}
    </>}
  </section>;
}
