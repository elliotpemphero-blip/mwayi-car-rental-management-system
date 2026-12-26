import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { getSessionGeneration, isCurrentAuthSession } from '../features/auth/session';
import {
  cancelRental,
  collectRental,
  createRentalCharge,
  createStaffRental,
  getRentalCharges,
  getRentalFinancialSummary,
  getStaffBookings,
  getStaffRental,
  getStaffRentals,
  returnRental,
} from '../features/customerDashboard/service';
import type { Booking, FinancialSummary, Rental, RentalCharge } from '../features/customerDashboard/types';
import { ApiRequestError } from '../types/api';

type StatusFilter = 'ALL' | Rental['status'];

function dateLabel(value: string | null) {
  if (!value) return 'Not set';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat('en-MW', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date);
}

function statusText(status: string) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function statusClass(status: string) {
  return `status-pill status-pill--${status.toLowerCase()}`;
}

function money(value: string | null) {
  return value === null ? 'Not available' : new Intl.NumberFormat('en-MW', { style: 'currency', currency: 'MWK' }).format(Number(value));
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

export function EmployeeRentalListPage() {
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const generation = getSessionGeneration();
    setLoading(true);
    setError(null);
    getStaffRentals(filter === 'ALL' ? undefined : filter).then((result) => {
      if (active && isCurrentAuthSession(generation)) setRentals(result);
    }).catch((requestError: unknown) => {
      if (active && isCurrentAuthSession(generation)) setError(errorText(requestError, 'Unable to load rentals.'));
    }).finally(() => {
      if (active && isCurrentAuthSession(generation)) setLoading(false);
    });
    return () => { active = false; };
  }, [filter, attempt]);

  const query = search.trim().toLowerCase();
  const visible = rentals.filter((rental) => !query || [
    rental.rental_reference, rental.booking_reference, rental.customer_username,
    rental.vehicle_registration_number, rental.vehicle_make, rental.vehicle_model,
  ].some((value) => value.toLowerCase().includes(query)));

  return <section className="employee-rentals">
    <div className="employee-rentals__heading">
      <div><p className="eyebrow">Rental operations</p><h2>Rental management</h2><p>Manage collections, returns, cancellations and rental charges.</p></div>
      <Link className="button" to="/dashboard/rentals/new">Create rental</Link>
    </div>
    <div className="employee-rental-tools">
      <label><span className="sr-only">Search rentals</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer, vehicle or reference" /></label>
      <label><span>Status</span><select value={filter} onChange={(event) => setFilter(event.target.value as StatusFilter)}>
        {(['ALL', 'SCHEDULED', 'ACTIVE', 'COMPLETED', 'CANCELLED'] as StatusFilter[]).map((status) =>
          <option key={status} value={status}>{status === 'ALL' ? 'All statuses' : statusText(status)}</option>,
        )}
      </select></label>
    </div>
    {loading && <p className="customer-state" role="status">Loading rentals...</p>}
    {error && <div className="customer-state customer-state--error" role="alert"><p>{error}</p><button className="text-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>}
    {!loading && !error && visible.length === 0 && <div className="customer-panel employee-empty"><p>{query ? 'No rentals match your search.' : 'No rentals match this status.'}</p></div>}
    {!loading && !error && visible.length > 0 && <div className="employee-rental-list">
      {visible.map((rental) => <article className="employee-rental-row" key={rental.id}>
        <div><span className="booking-reference">{rental.rental_reference}</span><strong>{rental.vehicle_make} {rental.vehicle_model}</strong><p>{rental.customer_username} · {rental.vehicle_registration_number}</p></div>
        <div><span>Booking</span><strong>{rental.booking_reference}</strong></div>
        <div><span>Collection</span><strong>{dateLabel(rental.actual_collection_at ?? rental.expected_collection_at)}</strong></div>
        <span className={statusClass(rental.status)}>{statusText(rental.status)}</span>
        <Link className="booking-row__link" to={`/dashboard/rentals/manage/${rental.id}`}>View & manage</Link>
      </article>)}
    </div>}
  </section>;
}

export function EmployeeRentalCreatePage() {
  const navigate = useNavigate();
  const [rentals, setRentals] = useState<Rental[] | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const generation = getSessionGeneration();
    Promise.all([getStaffBookings('APPROVED'), getStaffRentals()])
      .then(([approved, existing]) => {
        if (!active || !isCurrentAuthSession(generation)) return;
        setBookings(approved);
        setRentals(existing);
      })
      .catch((requestError: unknown) => {
        if (active && isCurrentAuthSession(generation)) setError(errorText(requestError, 'Unable to load approved bookings.'));
      })
      .finally(() => {
        if (active && isCurrentAuthSession(generation)) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const existingBookingIds = new Set((rentals ?? []).map((rental) => rental.booking));
  const eligible = bookings.filter((booking) => !existingBookingIds.has(booking.id));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    if (!selected) {
      setSubmitError('Select an approved booking.');
      return;
    }
    setSubmitting(true);
    const generation = getSessionGeneration();
    try {
      const rental = await createStaffRental(Number(selected));
      if (!isCurrentAuthSession(generation)) return;
      navigate(`/dashboard/rentals/manage/${rental.id}?created=1`);
    } catch (requestError) {
      if (isCurrentAuthSession(generation)) setSubmitError(errorText(requestError, 'The rental could not be created.'));
    } finally {
      if (isCurrentAuthSession(generation)) setSubmitting(false);
    }
  }

  return <section className="customer-panel booking-page">
    <Link className="back-link" to="/dashboard/rentals">Back to rentals</Link>
    <p className="eyebrow">Rental operations</p>
    <h2>Create rental</h2>
    <p className="booking-page__intro">Create a rental only for an approved booking. The backend sets the rental dates and daily-rate snapshot.</p>
    {loading && <p className="customer-state" role="status">Loading approved bookings...</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!loading && !error && eligible.length === 0 && <p className="customer-empty">No eligible approved bookings are available.</p>}
    {!loading && !error && eligible.length > 0 && <form className="booking-form" onSubmit={submit}>
      <label htmlFor="approved-booking">Approved booking</label>
      <select id="approved-booking" value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">Select an approved booking</option>
        {eligible.map((booking) => <option key={booking.id} value={booking.id}>{booking.booking_reference} · {booking.vehicle_make} {booking.vehicle_model} · {booking.customer_username}</option>)}
      </select>
      {submitError && <p className="form-error" role="alert">{submitError}</p>}
      <div className="booking-form__actions"><button className="button" type="submit" disabled={submitting}>{submitting ? 'Creating...' : 'Create rental'}</button><Link className="button button--secondary" to="/dashboard/rentals">Cancel</Link></div>
    </form>}
  </section>;
}

export function EmployeeRentalDetailsPage() {
  const { rentalId = '' } = useParams();
  const id = Number(rentalId);
  const [rental, setRental] = useState<Rental | null>(null);
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [charges, setCharges] = useState<RentalCharge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [collectionMileage, setCollectionMileage] = useState('');
  const [collectionFuel, setCollectionFuel] = useState('100');
  const [collectionCondition, setCollectionCondition] = useState('');
  const [collectionNotes, setCollectionNotes] = useState('');
  const [returnMileage, setReturnMileage] = useState('');
  const [returnFuel, setReturnFuel] = useState('100');
  const [returnCondition, setReturnCondition] = useState('');
  const [damageReported, setDamageReported] = useState(false);
  const [damageDescription, setDamageDescription] = useState('');
  const [returnNotes, setReturnNotes] = useState('');
  const [chargeDescription, setChargeDescription] = useState('');
  const [chargeCategory, setChargeCategory] = useState<RentalCharge['category']>('OTHER');
  const [chargeAmount, setChargeAmount] = useState('');

  const load = useCallback(async () => {
    const generation = getSessionGeneration();
    setLoading(true);
    setError(null);
    try {
      const [loaded, pricing, rentalCharges] = await Promise.all([
        getStaffRental(id),
        getRentalFinancialSummary(id),
        getRentalCharges(id),
      ]);
      if (!isCurrentAuthSession(generation)) return;
      setRental(loaded);
      setSummary(pricing);
      setCharges(rentalCharges);
      if (loaded.collection_mileage !== null) setCollectionMileage(String(loaded.collection_mileage));
      if (loaded.return_mileage !== null) setReturnMileage(String(loaded.return_mileage));
    } catch (requestError) {
      if (isCurrentAuthSession(generation)) setError(errorText(requestError, 'Unable to load rental details.'));
    } finally {
      if (isCurrentAuthSession(generation)) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (Number.isInteger(id) && id > 0) void load();
    else { setError('This rental could not be found.'); setLoading(false); }
  }, [id, attempt, load]);

  async function action(kind: 'collect' | 'return' | 'cancel') {
    if (!rental || acting) return;
    setActing(true);
    setActionError(null);
    setMessage(null);
    const generation = getSessionGeneration();
    try {
      let updated: Rental;
      if (kind === 'collect') {
        const mileage = Number(collectionMileage);
        if (!Number.isInteger(mileage) || mileage < 0) throw new ApiRequestError('Collection mileage must be zero or greater.', { kind: 'http', status: 400, details: null, fieldErrors: { collection_mileage: ['Collection mileage must be zero or greater.'] } });
        if (!collectionCondition.trim()) throw new ApiRequestError('Describe the collection condition.', { kind: 'http', status: 400, details: null, fieldErrors: { collection_condition: ['Describe the collection condition.'] } });
        updated = await collectRental(rental.id, { collection_mileage: mileage, collection_fuel_level: collectionFuel, collection_condition: collectionCondition, collection_notes: collectionNotes });
      } else if (kind === 'return') {
        const mileage = Number(returnMileage);
        if (!Number.isInteger(mileage) || mileage < 0) throw new ApiRequestError('Return mileage must be zero or greater.', { kind: 'http', status: 400, details: null, fieldErrors: { return_mileage: ['Return mileage must be zero or greater.'] } });
        if (!returnCondition.trim()) throw new ApiRequestError('Describe the return condition.', { kind: 'http', status: 400, details: null, fieldErrors: { return_condition: ['Describe the return condition.'] } });
        if (damageReported && !damageDescription.trim()) throw new ApiRequestError('Describe the reported damage.', { kind: 'http', status: 400, details: null, fieldErrors: { damage_description: ['Describe the reported damage.'] } });
        updated = await returnRental(rental.id, { return_mileage: mileage, return_fuel_level: returnFuel, return_condition: returnCondition, damage_reported: damageReported, damage_description: damageDescription, return_notes: returnNotes });
      } else {
        updated = await cancelRental(rental.id);
      }
      if (!isCurrentAuthSession(generation)) return;
      setRental(updated);
      setMessage(kind === 'collect' ? 'Rental collection recorded.' : kind === 'return' ? 'Vehicle return completed.' : 'Scheduled rental cancelled.');
      await load();
    } catch (requestError) {
      if (isCurrentAuthSession(generation)) setActionError(errorText(requestError, 'The rental could not be updated.'));
    } finally {
      if (isCurrentAuthSession(generation)) setActing(false);
    }
  }

  async function addCharge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rental) return;
    setActionError(null);
    setMessage(null);
    const amount = Number(chargeAmount);
    if (!chargeDescription.trim()) {
      setActionError('Enter a charge description.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setActionError('Enter a charge amount greater than zero.');
      return;
    }
    setActing(true);
    const generation = getSessionGeneration();
    try {
      await createRentalCharge(rental.id, {
        description: chargeDescription.trim(),
        category: chargeCategory,
        amount: chargeAmount.trim(),
      });
      if (!isCurrentAuthSession(generation)) return;
      setChargeDescription('');
      setChargeAmount('');
      setMessage('Additional charge recorded.');
      await load();
    } catch (requestError) {
      if (isCurrentAuthSession(generation)) setActionError(errorText(requestError, 'The additional charge could not be recorded.'));
    } finally {
      if (isCurrentAuthSession(generation)) setActing(false);
    }
  }

  return <section className="customer-panel booking-page employee-rental-detail">
    <Link className="back-link" to="/dashboard/rentals">Back to rentals</Link>
    {loading && <p className="customer-state" role="status">Loading rental details...</p>}
    {error && <div className="customer-state customer-state--error" role="alert"><p>{error}</p><button className="text-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>}
    {message && <p className="form-success" role="status">{message}</p>}
    {rental && !loading && <>
      <p className="eyebrow">Rental details</p>
      <h2>{rental.vehicle_make} {rental.vehicle_model}</h2>
      <p className="booking-reference">Reference: {rental.rental_reference}</p>
      <span className={statusClass(rental.status)}>{statusText(rental.status)}</span>
      <dl className="vehicle-detail-grid">
        <div><dt>Customer</dt><dd>{rental.customer_username}</dd></div>
        <div><dt>Vehicle registration</dt><dd>{rental.vehicle_registration_number}</dd></div>
        <div><dt>Booking reference</dt><dd>{rental.booking_reference}</dd></div>
        <div><dt>Daily rate snapshot</dt><dd>{money(rental.daily_rate_snapshot)}</dd></div>
        <div><dt>Expected collection</dt><dd>{dateLabel(rental.expected_collection_at)}</dd></div>
        <div><dt>Expected return</dt><dd>{dateLabel(rental.expected_return_at)}</dd></div>
        <div><dt>Actual collection</dt><dd>{dateLabel(rental.actual_collection_at)}</dd></div>
        <div><dt>Actual return</dt><dd>{dateLabel(rental.actual_return_at)}</dd></div>
      </dl>
      {summary && <div className="employee-pricing">
        <div><span>Base rental charge</span><strong>{money(summary.base_rental_charge)}</strong></div>
        <div><span>Additional charges</span><strong>{money(summary.total_additional_charges)}</strong></div>
        <div><span>Total rental amount</span><strong>{money(summary.total_rental_amount)}</strong></div>
        <div><span>Outstanding balance</span><strong>{money(summary.outstanding_balance)}</strong></div>
        <div><span>Payment status</span><strong>{statusText(summary.payment_completion_status)}</strong></div>
      </div>}

      {rental.status === 'SCHEDULED' && <section className="employee-rental-action">
        <h3>Record vehicle collection</h3>
        <form className="booking-form" onSubmit={(event) => { event.preventDefault(); void action('collect'); }}>
          <div className="booking-form__dates">
            <div><label htmlFor="collection-mileage">Collection mileage</label><input id="collection-mileage" type="number" min="0" value={collectionMileage} onChange={(event) => setCollectionMileage(event.target.value)} /></div>
            <div><label htmlFor="collection-fuel">Fuel level (%)</label><input id="collection-fuel" type="number" min="0" max="100" step="0.01" value={collectionFuel} onChange={(event) => setCollectionFuel(event.target.value)} /></div>
          </div>
          <label htmlFor="collection-condition">Collection condition</label>
          <textarea id="collection-condition" rows={3} value={collectionCondition} onChange={(event) => setCollectionCondition(event.target.value)} />
          <label htmlFor="collection-notes">Collection notes</label>
          <textarea id="collection-notes" rows={3} value={collectionNotes} onChange={(event) => setCollectionNotes(event.target.value)} />
          {actionError && <p className="form-error" role="alert">{actionError}</p>}
          <div className="booking-form__actions"><button className="button" type="submit" disabled={acting}>Collect vehicle</button><button className="button button--danger" type="button" disabled={acting} onClick={() => void action('cancel')}>Cancel rental</button></div>
        </form>
      </section>}

      {rental.status === 'ACTIVE' && <section className="employee-rental-action">
        <h3>Record vehicle return</h3>
        <form className="booking-form" onSubmit={(event) => { event.preventDefault(); void action('return'); }}>
          <div className="booking-form__dates">
            <div><label htmlFor="return-mileage">Return mileage</label><input id="return-mileage" type="number" min="0" value={returnMileage} onChange={(event) => setReturnMileage(event.target.value)} /></div>
            <div><label htmlFor="return-fuel">Fuel level (%)</label><input id="return-fuel" type="number" min="0" max="100" step="0.01" value={returnFuel} onChange={(event) => setReturnFuel(event.target.value)} /></div>
          </div>
          <label htmlFor="return-condition">Return condition</label>
          <textarea id="return-condition" rows={3} value={returnCondition} onChange={(event) => setReturnCondition(event.target.value)} />
          <label className="employee-checkbox"><input type="checkbox" checked={damageReported} onChange={(event) => setDamageReported(event.target.checked)} /> Damage reported</label>
          {damageReported && <><label htmlFor="damage-description">Damage description</label><textarea id="damage-description" rows={3} value={damageDescription} onChange={(event) => setDamageDescription(event.target.value)} /></>}
          <label htmlFor="return-notes">Return notes</label>
          <textarea id="return-notes" rows={3} value={returnNotes} onChange={(event) => setReturnNotes(event.target.value)} />
          {actionError && <p className="form-error" role="alert">{actionError}</p>}
          <div className="booking-form__actions"><button className="button" type="submit" disabled={acting}>Complete return</button></div>
        </form>
      </section>}

      {rental.status !== 'CANCELLED' && <section className="employee-rental-action">
        <h3>Additional charges</h3>
        {charges.length === 0 && <p className="customer-empty">No additional charges recorded.</p>}
        {charges.length > 0 && <div className="employee-charge-list">{charges.map((charge) => <article key={charge.id}><div><strong>{charge.description}</strong><span>{statusText(charge.category)}</span></div><strong>{money(charge.amount)}</strong><span className={statusClass(charge.status)}>{statusText(charge.status)}</span></article>)}</div>}
        <form className="booking-form" onSubmit={addCharge}>
          <div className="booking-form__dates">
            <div><label htmlFor="charge-description">Charge description</label><input id="charge-description" value={chargeDescription} onChange={(event) => setChargeDescription(event.target.value)} /></div>
            <div><label htmlFor="charge-category">Category</label><select id="charge-category" value={chargeCategory} onChange={(event) => setChargeCategory(event.target.value as RentalCharge['category'])}><option value="FUEL">Fuel</option><option value="CLEANING">Cleaning</option><option value="DAMAGE">Damage</option><option value="OTHER">Other</option></select></div>
          </div>
          <label htmlFor="charge-amount">Amount (MWK)</label>
          <input id="charge-amount" type="number" min="0.01" step="0.01" value={chargeAmount} onChange={(event) => setChargeAmount(event.target.value)} />
          {actionError && <p className="form-error" role="alert">{actionError}</p>}
          <div className="booking-form__actions"><button className="button" type="submit" disabled={acting}>Add charge</button></div>
        </form>
      </section>}
    </>}
  </section>;
}
