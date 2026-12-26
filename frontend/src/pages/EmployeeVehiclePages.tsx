import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { getSessionGeneration, isCurrentAuthSession } from '../features/auth/session';
import {
  createVehicle,
  getStaffVehicle,
  getStaffVehicles,
  updateVehicle,
  type VehicleInput,
} from '../features/customerDashboard/service';
import type { Vehicle } from '../features/customerDashboard/types';
import { ApiRequestError } from '../types/api';

type StatusFilter = 'ALL' | Vehicle['status'];

function statusText(status: string) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function statusClass(status: string) {
  return `status-pill status-pill--${status.toLowerCase()}`;
}

function money(value: string) {
  return new Intl.NumberFormat('en-MW', { style: 'currency', currency: 'MWK' }).format(Number(value));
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

export function EmployeeVehicleListPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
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
    getStaffVehicles(filter === 'ALL' ? undefined : filter).then((result) => {
      if (active && isCurrentAuthSession(generation)) setVehicles(result);
    }).catch((requestError: unknown) => {
      if (active && isCurrentAuthSession(generation)) {
        setError(errorText(requestError, 'Unable to load vehicles.'));
      }
    }).finally(() => {
      if (active && isCurrentAuthSession(generation)) setLoading(false);
    });
    return () => { active = false; };
  }, [filter, attempt]);

  const query = search.trim().toLowerCase();
  const visibleVehicles = vehicles.filter((vehicle) =>
    !query || [
      vehicle.registration_number,
      vehicle.make,
      vehicle.model,
      vehicle.description,
    ].some((value) => value.toLowerCase().includes(query)),
  );

  return <section className="employee-vehicles">
    <div className="employee-vehicles__heading">
      <div><p className="eyebrow">Fleet operations</p><h2>Vehicle management</h2><p>Manage the registered fleet and keep vehicle status accurate.</p></div>
      <Link className="button" to="/dashboard/vehicles/new">Add vehicle</Link>
    </div>
    <div className="employee-vehicle-tools">
      <label className="employee-search">
        <span className="sr-only">Search vehicles</span>
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search registration, make or model" />
      </label>
      <label className="employee-status-filter">
        <span>Status</span>
        <select value={filter} onChange={(event) => setFilter(event.target.value as StatusFilter)}>
          {(['ALL', 'AVAILABLE', 'RENTED', 'MAINTENANCE', 'INACTIVE'] as StatusFilter[]).map((status) =>
            <option key={status} value={status}>{status === 'ALL' ? 'All statuses' : statusText(status)}</option>,
          )}
        </select>
      </label>
    </div>
    {loading && <p className="customer-state" role="status">Loading vehicles...</p>}
    {error && <div className="customer-state customer-state--error" role="alert"><p>{error}</p><button className="text-button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>}
    {!loading && !error && visibleVehicles.length === 0 && <div className="customer-panel employee-empty"><p>{query ? 'No vehicles match your search.' : 'No vehicles match this status.'}</p></div>}
    {!loading && !error && visibleVehicles.length > 0 && <div className="employee-vehicle-grid">
      {visibleVehicles.map((vehicle) => <article className="employee-vehicle-card" key={vehicle.id}>
        <div className="employee-vehicle-card__top">
          <span className="employee-vehicle-card__mark" aria-hidden="true">{vehicle.make.slice(0, 1)}{vehicle.model.slice(0, 1)}</span>
          <span className={statusClass(vehicle.status)}>{statusText(vehicle.status)}</span>
        </div>
        <p className="booking-reference">{vehicle.registration_number}</p>
        <h3>{vehicle.make} {vehicle.model}</h3>
        <dl>
          <div><dt>Year</dt><dd>{vehicle.year_of_manufacture}</dd></div>
          <div><dt>Seats</dt><dd>{vehicle.seating_capacity}</dd></div>
          <div><dt>Transmission</dt><dd>{statusText(vehicle.transmission)}</dd></div>
          <div><dt>Fuel</dt><dd>{statusText(vehicle.fuel_type)}</dd></div>
        </dl>
        <div className="employee-vehicle-card__bottom">
          <strong>{money(vehicle.daily_rental_rate)}<small> / day</small></strong>
          <Link to={`/dashboard/vehicles/manage/${vehicle.id}`}>View & edit</Link>
        </div>
      </article>)}
    </div>}
  </section>;
}

const emptyForm = {
  registration_number: '',
  make: '',
  model: '',
  year_of_manufacture: String(new Date().getFullYear()),
  colour: '',
  transmission: 'AUTOMATIC' as Vehicle['transmission'],
  fuel_type: 'PETROL' as Vehicle['fuel_type'],
  seating_capacity: '5',
  daily_rental_rate: '',
  status: 'AVAILABLE' as Vehicle['status'],
  description: '',
};

export function EmployeeVehicleFormPage() {
  const navigate = useNavigate();
  const { vehicleId } = useParams();
  const editing = Boolean(vehicleId);
  const id = Number(vehicleId);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) return;
    let active = true;
    const generation = getSessionGeneration();
    setLoading(true);
    setLoadError(null);
    getStaffVehicle(id).then((vehicle) => {
      if (!active || !isCurrentAuthSession(generation)) return;
      setForm({
        registration_number: vehicle.registration_number,
        make: vehicle.make,
        model: vehicle.model,
        year_of_manufacture: String(vehicle.year_of_manufacture),
        colour: vehicle.colour,
        transmission: vehicle.transmission,
        fuel_type: vehicle.fuel_type,
        seating_capacity: String(vehicle.seating_capacity),
        daily_rental_rate: vehicle.daily_rental_rate,
        status: vehicle.status,
        description: vehicle.description,
      });
    }).catch((error: unknown) => {
      if (active && isCurrentAuthSession(generation)) {
        setLoadError(errorText(error, 'Unable to load vehicle details.'));
      }
    }).finally(() => {
      if (active && isCurrentAuthSession(generation)) setLoading(false);
    });
    return () => { active = false; };
  }, [editing, id]);

  function setValue<K extends keyof typeof emptyForm>(key: K, value: (typeof emptyForm)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);
    setSuccess(null);

    const year = Number(form.year_of_manufacture);
    const seats = Number(form.seating_capacity);
    const rate = Number(form.daily_rental_rate);
    const errors: Record<string, string> = {};
    if (!form.registration_number.trim()) errors.registration_number = 'Enter a registration number.';
    if (!form.make.trim()) errors.make = 'Enter the vehicle make.';
    if (!form.model.trim()) errors.model = 'Enter the vehicle model.';
    if (!Number.isInteger(year) || year < 1886 || year > new Date().getFullYear()) errors.year_of_manufacture = 'Enter a valid manufacture year.';
    if (!Number.isInteger(seats) || seats < 1) errors.seating_capacity = 'Enter at least one seat.';
    if (!Number.isFinite(rate) || rate < 0) errors.daily_rental_rate = 'Enter a valid daily rental rate.';
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    const input: VehicleInput = {
      registration_number: form.registration_number.trim(),
      make: form.make.trim(),
      model: form.model.trim(),
      year_of_manufacture: year,
      colour: form.colour.trim(),
      transmission: form.transmission,
      fuel_type: form.fuel_type,
      seating_capacity: seats,
      daily_rental_rate: form.daily_rental_rate.trim(),
      status: form.status,
      description: form.description.trim(),
    };

    setSaving(true);
    const generation = getSessionGeneration();
    try {
      const vehicle = editing ? await updateVehicle(id, input) : await createVehicle(input);
      if (!isCurrentAuthSession(generation)) return;
      setSuccess(editing ? 'Vehicle updated successfully.' : 'Vehicle added successfully.');
      if (!editing) {
        navigate(`/dashboard/vehicles/manage/${vehicle.id}?saved=1`);
      }
    } catch (error) {
      if (!isCurrentAuthSession(generation)) return;
      if (error instanceof ApiRequestError && error.fieldErrors) {
        const returned: Record<string, string> = {};
        Object.entries(error.fieldErrors).forEach(([key, value]) => {
          returned[key] = Array.isArray(value)
            ? value.filter((item): item is string => typeof item === 'string').join(' ')
            : typeof value === 'string' ? value : '';
        });
        setFieldErrors(returned);
      }
      setSubmitError(errorText(error, 'The vehicle could not be saved.'));
    } finally {
      if (isCurrentAuthSession(generation)) setSaving(false);
    }
  }

  return <section className="customer-panel booking-page">
    <Link className="back-link" to="/dashboard/vehicles">Back to vehicle management</Link>
    <p className="eyebrow">Fleet operations</p>
    <h2>{editing ? 'Vehicle details & status' : 'Register a vehicle'}</h2>
    {loading && <p className="customer-state" role="status">Loading vehicle details...</p>}
    {loadError && <p className="form-error" role="alert">{loadError}</p>}
    {!loading && !loadError && <form className="booking-form vehicle-form" onSubmit={submit} noValidate>
      <div className="booking-form__dates">
        <div><label htmlFor="registration-number">Registration number</label><input id="registration-number" value={form.registration_number} onChange={(event) => setValue('registration_number', event.target.value)} />{fieldErrors.registration_number && <p className="field-error">{fieldErrors.registration_number}</p>}</div>
        <div><label htmlFor="vehicle-status">Status</label><select id="vehicle-status" value={form.status} onChange={(event) => setValue('status', event.target.value as Vehicle['status'])}><option value="AVAILABLE">Available</option><option value="RENTED">Rented</option><option value="MAINTENANCE">Maintenance</option><option value="INACTIVE">Inactive</option></select></div>
      </div>
      <div className="booking-form__dates">
        <div><label htmlFor="vehicle-make">Make</label><input id="vehicle-make" value={form.make} onChange={(event) => setValue('make', event.target.value)} />{fieldErrors.make && <p className="field-error">{fieldErrors.make}</p>}</div>
        <div><label htmlFor="vehicle-model">Model</label><input id="vehicle-model" value={form.model} onChange={(event) => setValue('model', event.target.value)} />{fieldErrors.model && <p className="field-error">{fieldErrors.model}</p>}</div>
      </div>
      <div className="booking-form__dates">
        <div><label htmlFor="vehicle-year">Manufacture year</label><input id="vehicle-year" type="number" min="1886" max={new Date().getFullYear()} value={form.year_of_manufacture} onChange={(event) => setValue('year_of_manufacture', event.target.value)} />{fieldErrors.year_of_manufacture && <p className="field-error">{fieldErrors.year_of_manufacture}</p>}</div>
        <div><label htmlFor="vehicle-colour">Colour</label><input id="vehicle-colour" value={form.colour} onChange={(event) => setValue('colour', event.target.value)} /></div>
      </div>
      <div className="booking-form__dates">
        <div><label htmlFor="vehicle-transmission">Transmission</label><select id="vehicle-transmission" value={form.transmission} onChange={(event) => setValue('transmission', event.target.value as Vehicle['transmission'])}><option value="AUTOMATIC">Automatic</option><option value="MANUAL">Manual</option></select></div>
        <div><label htmlFor="vehicle-fuel">Fuel type</label><select id="vehicle-fuel" value={form.fuel_type} onChange={(event) => setValue('fuel_type', event.target.value as Vehicle['fuel_type'])}><option value="PETROL">Petrol</option><option value="DIESEL">Diesel</option><option value="HYBRID">Hybrid</option><option value="ELECTRIC">Electric</option></select></div>
      </div>
      <div className="booking-form__dates">
        <div><label htmlFor="vehicle-seats">Seating capacity</label><input id="vehicle-seats" type="number" min="1" value={form.seating_capacity} onChange={(event) => setValue('seating_capacity', event.target.value)} />{fieldErrors.seating_capacity && <p className="field-error">{fieldErrors.seating_capacity}</p>}</div>
        <div><label htmlFor="vehicle-rate">Daily rental rate (MWK)</label><input id="vehicle-rate" type="number" min="0" step="0.01" value={form.daily_rental_rate} onChange={(event) => setValue('daily_rental_rate', event.target.value)} />{fieldErrors.daily_rental_rate && <p className="field-error">{fieldErrors.daily_rental_rate}</p>}</div>
      </div>
      <label htmlFor="vehicle-description">Description</label>
      <textarea id="vehicle-description" rows={4} value={form.description} onChange={(event) => setValue('description', event.target.value)} />
      {submitError && <p className="form-error" role="alert">{submitError}</p>}
      {success && <p className="form-success" role="status">{success}</p>}
      <div className="booking-form__actions"><button className="button" disabled={saving} type="submit">{saving ? 'Saving...' : editing ? 'Save changes' : 'Add vehicle'}</button><Link className="button button--secondary" to="/dashboard/vehicles">Cancel</Link></div>
    </form>}
  </section>;
}
