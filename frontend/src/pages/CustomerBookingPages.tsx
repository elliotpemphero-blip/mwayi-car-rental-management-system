import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { getFieldError } from '../features/auth/errorMessage';
import { getSessionGeneration, isCurrentAuthSession } from '../features/auth/session';
import {
  cancelCustomerBooking,
  createCustomerBooking,
  getAvailableVehicle,
  getAvailableVehicles,
  getCustomerBooking,
  getCustomerBookings,
} from '../features/customerDashboard/service';
import type { Booking, Vehicle } from '../features/customerDashboard/types';
import { ApiRequestError } from '../types/api';

function money(value: string, currency: string) {
  return new Intl.NumberFormat('en-MW', { style: 'currency', currency }).format(Number(value));
}

function dateLabel(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.valueOf())) return value;
  return new Intl.DateTimeFormat('en-MW', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

function statusText(status: Booking['status']) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function localToday() {
  return new Date().toISOString().slice(0, 10);
}

function errorText(error: unknown, fallback: string) {
  if (error instanceof Error && error.message && error.message !== 'Bad Request') return error.message;
  if (error instanceof ApiRequestError) {
    const messages = Object.values(error.fieldErrors ?? {}).flatMap((value) =>
      Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string')
        : typeof value === 'string' ? [value] : [],
    );
    if (messages.length) return messages.join(' ');
  }
  return fallback;
}

function statusClass(status: string) {
  return `status-pill status-pill--${status.toLowerCase()}`;
}

export function CustomerVehicleDetailsPage() {
  const { vehicleId = '' } = useParams();
  const id = Number(vehicleId);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const generation = getSessionGeneration();
    setLoading(true);
    setError(null);
    setVehicle(null);
    if (!Number.isInteger(id) || id < 1) {
      setError('This vehicle could not be found.');
      setLoading(false);
      return () => { active = false; };
    }
    getAvailableVehicle(id).then((result) => {
      if (active && isCurrentAuthSession(generation)) setVehicle(result);
    }).catch((requestError: unknown) => {
      if (active && isCurrentAuthSession(generation)) {
        setError(requestError instanceof ApiRequestError && requestError.status === 404
          ? 'This vehicle is no longer available.'
          : errorText(requestError, 'Unable to load this vehicle.'));
      }
    }).finally(() => {
      if (active && isCurrentAuthSession(generation)) setLoading(false);
    });
    return () => { active = false; };
  }, [id, attempt]);

  return <section className="customer-panel booking-page" aria-labelledby="vehicle-detail-title">
    <Link className="back-link" to="/dashboard/vehicles">Back to available vehicles</Link>
    {loading && <p className="customer-state" role="status">Loading vehicle details...</p>}
    {error && <div className="customer-state customer-state--error" role="alert"><p>{error}</p><button className="text-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>}
    {vehicle && !error && <>
      <p className="eyebrow">Available vehicle</p>
      <h2 id="vehicle-detail-title">{vehicle.make} {vehicle.model}</h2>
      <p className="vehicle-detail-lede">{vehicle.description || 'Vehicle details are listed below.'}</p>
      <dl className="vehicle-detail-grid">
        <div><dt>Registration</dt><dd>{vehicle.registration_number}</dd></div>
        <div><dt>Daily rental rate</dt><dd>{money(vehicle.daily_rental_rate, vehicle.currency)}</dd></div>
        <div><dt>Seats</dt><dd>{vehicle.seating_capacity}</dd></div>
        <div><dt>Transmission</dt><dd>{vehicle.transmission.charAt(0) + vehicle.transmission.slice(1).toLowerCase()}</dd></div>
        <div><dt>Fuel type</dt><dd>{vehicle.fuel_type.charAt(0) + vehicle.fuel_type.slice(1).toLowerCase()}</dd></div>
        <div><dt>Year</dt><dd>{vehicle.year_of_manufacture}</dd></div>
        {vehicle.colour && <div><dt>Colour</dt><dd>{vehicle.colour}</dd></div>}
      </dl>
      <Link className="button" to={`/dashboard/bookings/new?vehicle=${vehicle.id}`}>Request this vehicle</Link>
    </>}
  </section>;
}

export function CustomerBookingFormPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialVehicle = searchParams.get('vehicle') ?? '';
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [vehicleId, setVehicleId] = useState(initialVehicle);
  const [pickupDate, setPickupDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const generation = getSessionGeneration();
    setLoading(true);
    setLoadError(null);
    Promise.all([getAvailableVehicles(), getCustomerBookings()]).then(([available, customerBookings]) => {
      if (!active || !isCurrentAuthSession(generation)) return;
      setVehicles(available);
      setBookings(customerBookings);
      if (initialVehicle && !available.some((vehicle) => String(vehicle.id) === initialVehicle)) {
        setLoadError('That vehicle is no longer available. Choose another available vehicle to continue.');
      }
    }).catch((error: unknown) => {
      if (active && isCurrentAuthSession(generation)) {
        setLoadError(errorText(error, 'Unable to load booking information. Try again.'));
      }
    }).finally(() => {
      if (active && isCurrentAuthSession(generation)) setLoading(false);
    });
    return () => { active = false; };
  }, [attempt, initialVehicle]);

  const selectedVehicle = vehicles.find((vehicle) => String(vehicle.id) === vehicleId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);
    if (!vehicleId || !pickupDate || !returnDate) {
      setFieldErrors({ vehicle: vehicleId ? '' : 'Select a vehicle.', pickup_date: pickupDate ? '' : 'Choose a start date.', return_date: returnDate ? '' : 'Choose an end date.' });
      return;
    }
    if (pickupDate < localToday()) {
      setFieldErrors({ pickup_date: 'The start date cannot be in the past.' });
      return;
    }
    if (returnDate <= pickupDate) {
      setFieldErrors({ return_date: 'The end date must be after the start date.' });
      return;
    }
    if (!selectedVehicle) {
      setSubmitError('Select a vehicle that is currently available.');
      return;
    }
    if (bookings === null) {
      setSubmitError('Existing bookings could not be checked. Reload the form before submitting.');
      return;
    }
    const duplicate = bookings.find((booking) => booking.vehicle === selectedVehicle.id
      && booking.pickup_date === pickupDate && booking.return_date === returnDate
      && (booking.status === 'PENDING' || booking.status === 'APPROVED'));
    if (duplicate) {
      setSubmitError('You already have a pending or approved booking for this vehicle and date range.');
      return;
    }

    const generation = getSessionGeneration();
    setSubmitting(true);
    try {
      const booking = await createCustomerBooking({
        vehicle: selectedVehicle.id,
        pickup_date: pickupDate,
        return_date: returnDate,
      });
      if (!isCurrentAuthSession(generation)) return;
      navigate(`/dashboard/bookings?created=${booking.id}`);
    } catch (error) {
      if (!isCurrentAuthSession(generation)) return;
      const returnedFieldErrors = {
        vehicle: getFieldError(error, 'vehicle') ?? '',
        pickup_date: getFieldError(error, 'pickup_date') ?? '',
        return_date: getFieldError(error, 'return_date') ?? '',
      };
      setFieldErrors(returnedFieldErrors);
      setSubmitError(Object.values(returnedFieldErrors).some(Boolean)
        ? 'Please correct the highlighted booking details.'
        : errorText(error, 'The booking request could not be submitted. Please check your details and try again.'));
    } finally {
      if (isCurrentAuthSession(generation)) setSubmitting(false);
    }
  }

  return <section className="customer-panel booking-page" aria-labelledby="booking-form-title">
    <Link className="back-link" to="/dashboard/vehicles">Back to available vehicles</Link>
    <p className="eyebrow">Booking request</p>
    <h2 id="booking-form-title">Choose your vehicle and dates</h2>
    <p className="booking-page__intro">Your request will be reviewed by the rental team. Dates and availability are confirmed by the booking system.</p>
    {loading && <p className="customer-state" role="status">Loading available vehicles and bookings...</p>}
    {loadError && <div className="customer-state customer-state--error" role="alert"><p>{loadError}</p><button className="text-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>}
    {!loading && !loadError && <form className="booking-form" onSubmit={(event) => void submit(event)} noValidate>
      <label htmlFor="booking-vehicle">Vehicle</label>
      <select id="booking-vehicle" required value={vehicleId} onChange={(event) => setVehicleId(event.target.value)} aria-describedby={fieldErrors.vehicle ? 'booking-vehicle-error' : undefined}>
        <option value="">Select an available vehicle</option>
        {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.make} {vehicle.model} ({vehicle.registration_number})</option>)}
      </select>
      {fieldErrors.vehicle && <p className="field-error" id="booking-vehicle-error">{fieldErrors.vehicle}</p>}
      {selectedVehicle && <div className="booking-selected-vehicle"><strong>{selectedVehicle.make} {selectedVehicle.model}</strong><span>{money(selectedVehicle.daily_rental_rate, selectedVehicle.currency)} per day · {selectedVehicle.seating_capacity} seats · {selectedVehicle.transmission.toLowerCase()}</span><Link to={`/dashboard/vehicles/${selectedVehicle.id}`}>View vehicle details</Link></div>}

      <div className="booking-form__dates">
        <div><label htmlFor="booking-pickup-date">Rental start date</label><input id="booking-pickup-date" type="date" required min={localToday()} value={pickupDate} onChange={(event) => setPickupDate(event.target.value)} aria-describedby={fieldErrors.pickup_date ? 'booking-pickup-error' : undefined} />{fieldErrors.pickup_date && <p className="field-error" id="booking-pickup-error">{fieldErrors.pickup_date}</p>}</div>
        <div><label htmlFor="booking-return-date">Rental end date</label><input id="booking-return-date" type="date" required min={pickupDate || localToday()} value={returnDate} onChange={(event) => setReturnDate(event.target.value)} aria-describedby={fieldErrors.return_date ? 'booking-return-error' : undefined} />{fieldErrors.return_date && <p className="field-error" id="booking-return-error">{fieldErrors.return_date}</p>}</div>
      </div>
      <p className="booking-form__pricing">The backend does not provide a booking quote. Final rental charges are calculated from the actual rental period and any recorded charges.</p>
      {submitError && <p className="form-error" role="alert">{submitError}</p>}
      <div className="booking-form__actions"><button className="button" disabled={submitting || bookings === null || vehicles.length === 0} type="submit">{submitting ? 'Submitting request...' : 'Submit booking request'}</button><Link className="button button--secondary" to="/dashboard/bookings">Cancel</Link></div>
    </form>}
  </section>;
}

export function CustomerBookingDetailsPage() {
  const { bookingId = '' } = useParams();
  const id = Number(bookingId);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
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
    getCustomerBooking(id).then((result) => {
      if (active && isCurrentAuthSession(generation)) setBooking(result);
    }).catch((requestError: unknown) => {
      if (active && isCurrentAuthSession(generation)) setError(errorText(requestError, 'Unable to load this booking.'));
    }).finally(() => {
      if (active && isCurrentAuthSession(generation)) setLoading(false);
    });
    return () => { active = false; };
  }, [id, attempt]);

  async function cancelBooking() {
    if (!booking || booking.status !== 'PENDING' || cancelling) return;
    setCancelling(true);
    setMessage(null);
    setError(null);
    const generation = getSessionGeneration();
    try {
      const cancelled = await cancelCustomerBooking(booking.id);
      if (!isCurrentAuthSession(generation)) return;
      setBooking(cancelled);
      setMessage('Your booking request has been cancelled.');
    } catch (requestError) {
      if (isCurrentAuthSession(generation)) setError(errorText(requestError, 'Unable to cancel this booking.'));
    } finally {
      if (isCurrentAuthSession(generation)) setCancelling(false);
    }
  }

  return <section className="customer-panel booking-page" aria-labelledby="booking-detail-title">
    <Link className="back-link" to="/dashboard/bookings">Back to my bookings</Link>
    {loading && <p className="customer-state" role="status">Loading booking details...</p>}
    {error && <div className="customer-state customer-state--error" role="alert"><p>{error}</p><button className="text-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>}
    {message && <p className="form-success" role="status">{message}</p>}
    {booking && !loading && <>
      <p className="eyebrow">Booking details</p>
      <h2 id="booking-detail-title">{booking.vehicle_make} {booking.vehicle_model}</h2>
      <p className="booking-reference">Reference: {booking.booking_reference}</p>
      <span className={statusClass(booking.status)}>{statusText(booking.status)}</span>
      <button className="text-button booking-status-refresh" type="button" onClick={() => setAttempt((value) => value + 1)}>Refresh booking status</button>
      <dl className="vehicle-detail-grid booking-detail-grid">
        <div><dt>Rental start</dt><dd>{dateLabel(booking.pickup_date)}</dd></div>
        <div><dt>Rental end</dt><dd>{dateLabel(booking.return_date)}</dd></div>
        <div><dt>Registration</dt><dd>{booking.vehicle_registration_number}</dd></div>
        <div><dt>Request submitted</dt><dd>{dateLabel(booking.created_at)}</dd></div>
        {booking.pickup_location && <div><dt>Pickup location</dt><dd>{booking.pickup_location}</dd></div>}
        {booking.return_location && <div><dt>Return location</dt><dd>{booking.return_location}</dd></div>}
        {booking.customer_notes && <div className="booking-detail-grid__wide"><dt>Your notes</dt><dd>{booking.customer_notes}</dd></div>}
        {booking.review_notes && <div className="booking-detail-grid__wide"><dt>Staff update</dt><dd>{booking.review_notes}</dd></div>}
      </dl>
      {booking.status === 'PENDING' && <button className="button button--danger" disabled={cancelling} onClick={() => void cancelBooking()} type="button">{cancelling ? 'Cancelling...' : 'Cancel booking request'}</button>}
      <p className="booking-page__pricing-note">An estimated booking amount is not included in the booking API response.</p>
    </>}
  </section>;
}
