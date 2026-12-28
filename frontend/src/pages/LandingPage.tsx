import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { getPublicAvailableVehicles } from '../features/customerDashboard/service';
import type { Vehicle } from '../features/customerDashboard/types';
import './LandingPage.css';

const heroPhoto = 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1800&q=85';

function money(value: string) {
  return new Intl.NumberFormat('en-MW', {
    style: 'currency',
    currency: 'MWK',
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function vehicleName(vehicle: Vehicle) {
  return `${vehicle.make} ${vehicle.model}`;
}

export function LandingPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getPublicAvailableVehicles()
      .then((availableVehicles) => {
        if (active) setVehicles(availableVehicles.filter((vehicle) => vehicle.status === 'AVAILABLE').slice(0, 3));
      })
      .catch(() => {
        if (active) setError('Available vehicles could not be loaded. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [reload]);

  return (
    <main className="landing">
      <header className="landing-header">
        <div className="landing-header__inner">
          <Link className="landing-brand" to="/" aria-label="Mwayi Car Rental home">
            <span className="landing-brand__mark" aria-hidden="true">M</span>
            <span><strong>Mwayi</strong><small>CAR RENTAL</small></span>
          </Link>
          <nav className="landing-nav" aria-label="Main navigation">
            <a href="#home" aria-current="page">Home</a>
            <a href="#vehicles">Browse vehicles</a>
            <a href="#about">About us</a>
            <a href="#contact">Contact</a>
          </nav>
          <div className="landing-header__actions">
            <Link className="landing-login" to="/login">Login</Link>
            <Link className="landing-register" to="/register">Register</Link>
          </div>
        </div>
      </header>

      <section className="landing-hero" id="home" aria-labelledby="landing-title">
        <div className="landing-hero__copy">
          <p className="landing-kicker">Mwayi Car Rental · Malawi</p>
          <h1 id="landing-title">Find a car for your plans in Malawi.</h1>
          <p>Browse vehicles currently available for hire, compare daily rates and send a booking request online.</p>
          <div className="landing-hero__actions">
            <a className="landing-button landing-button--light" href="#vehicles">Browse available vehicles</a>
            <Link className="landing-hero__login" to="/login">Already have an account? Login</Link>
          </div>
        </div>
        <div className="landing-hero__photo">
          <img
            src={heroPhoto}
            alt="Car on the road"
            fetchPriority="high"
            onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
          />
        </div>
      </section>

      <section className="landing-vehicles" id="vehicles" aria-labelledby="vehicles-title">
        <div className="landing-section-heading">
          <div>
            <p className="landing-kicker">The current fleet</p>
            <h2 id="vehicles-title">Available vehicles</h2>
          </div>
          <p>Availability and rates are shown from the latest vehicle listings.</p>
        </div>
        {loading && <p className="landing-state" role="status">Loading available vehicles…</p>}
        {error && <div className="landing-state landing-state--error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setReload((count) => count + 1)}>Try again</button>
        </div>}
        {!loading && !error && vehicles.length === 0 && <p className="landing-state">There are no vehicles available at the moment. Please check back soon.</p>}
        {!loading && !error && vehicles.length > 0 && <div className="landing-fleet">
          {vehicles.map((vehicle) => {
            const firstImage = vehicle.images?.[0];
            const name = vehicleName(vehicle);
            return <article className="landing-vehicle" key={vehicle.id}>
              <div className="landing-vehicle__photo">
                <span aria-hidden="true">{vehicle.make.slice(0, 1)}{vehicle.model.slice(0, 1)}</span>
                {firstImage && <img
                  src={firstImage.image_url}
                  alt={name}
                  loading="lazy"
                  onError={(event) => { event.currentTarget.style.display = 'none'; }}
                />}
              </div>
              <div className="landing-vehicle__details">
                <div className="landing-vehicle__heading">
                  <h3>{name}</h3>
                  <span><i aria-hidden="true" />Available</span>
                </div>
                <p>{vehicle.year_of_manufacture} · {vehicle.transmission.toLowerCase()} · {vehicle.seating_capacity} seats</p>
                <div className="landing-vehicle__bottom">
                  <strong>{money(vehicle.daily_rental_rate)} <small>/ day</small></strong>
                  <Link to={`/dashboard/vehicles/${vehicle.id}`}>View details <span aria-hidden="true">→</span></Link>
                </div>
              </div>
            </article>;
          })}
        </div>}
        <div className="landing-vehicles__account">
          <p>Ready to make a booking request?</p>
          <Link to="/register">Create a customer account</Link>
          <span>or</span>
          <Link to="/login">sign in</Link>
        </div>
      </section>

      <section className="landing-about" id="about" aria-labelledby="about-title">
        <div>
          <p className="landing-kicker">About Mwayi</p>
          <h2 id="about-title">Straightforward car hire, managed online.</h2>
        </div>
        <p>Mwayi Car Rental helps customers find available vehicles, see the listed daily rate and submit a booking request. Customers can sign in to follow their booking, while the team manages vehicle availability and requests through the same service.</p>
      </section>

      <section className="landing-benefits" aria-labelledby="benefits-title">
        <p className="landing-kicker">A clearer way to arrange a rental</p>
        <h2 id="benefits-title">What you can do here</h2>
        <div className="landing-benefits__list">
          <article><span>01</span><h3>Check availability</h3><p>Browse the vehicles currently listed as available.</p></article>
          <article><span>02</span><h3>See the daily rate</h3><p>Compare the listed price before you send a request.</p></article>
          <article><span>03</span><h3>Follow your request</h3><p>Sign in to review booking updates in your customer account.</p></article>
        </div>
      </section>

      <section className="landing-contact" id="contact" aria-labelledby="contact-title">
        <div>
          <p className="landing-kicker">Contact</p>
          <h2 id="contact-title">Looking to arrange a rental?</h2>
          <p>Contact details are not currently listed online. You can browse available vehicles and submit a booking request through a customer account.</p>
        </div>
        <div className="landing-contact__actions">
          <Link className="landing-button" to="/register">Create an account</Link>
          <Link to="/login">Login to your account</Link>
        </div>
      </section>

      <footer className="landing-footer">
        <Link className="landing-brand landing-brand--footer" to="/" aria-label="Mwayi Car Rental home">
          <span className="landing-brand__mark" aria-hidden="true">M</span>
          <span><strong>Mwayi</strong><small>CAR RENTAL</small></span>
        </Link>
        <nav aria-label="Footer navigation">
          <a href="#home">Home</a>
          <a href="#vehicles">Browse vehicles</a>
          <a href="#about">About us</a>
          <a href="#contact">Contact</a>
          <Link to="/login">Login</Link>
          <Link to="/register">Register</Link>
        </nav>
        <p>© {new Date().getFullYear()} Mwayi Car Rental</p>
      </footer>
    </main>
  );
}
