export type Booking = {
  id: number;
  booking_reference: string;
  customer: number;
  customer_username: string;
  vehicle: number;
  vehicle_registration_number: string;
  vehicle_make: string;
  vehicle_model: string;
  pickup_date: string;
  return_date: string;
  pickup_location: string;
  return_location: string;
  customer_notes: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewer: number | null;
  reviewer_username: string | null;
  reviewed_at: string | null;
  review_notes: string;
  created_at: string;
  updated_at: string;
};

export type Rental = {
  id: number;
  rental_reference: string;
  booking: number;
  booking_reference: string;
  customer_username: string;
  vehicle_registration_number: string;
  vehicle_make: string;
  vehicle_model: string;
  status: 'SCHEDULED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  daily_rate_snapshot: string | null;
  expected_collection_at: string;
  actual_collection_at: string | null;
  expected_return_at: string;
  actual_return_at: string | null;
  collection_mileage: number | null;
  collection_fuel_level: string | null;
  collection_condition: string;
  collection_notes: string;
  collected_by: number | null;
  collected_by_username: string | null;
  return_mileage: number | null;
  return_fuel_level: string | null;
  return_condition: string;
  damage_reported: boolean;
  damage_description: string;
  return_notes: string;
  returned_by: number | null;
  returned_by_username: string | null;
  is_overdue: boolean;
  created_at: string;
  updated_at: string;
};

export type RentalCharge = {
  id: number;
  rental: number;
  rental_reference: string;
  description: string;
  category: 'FUEL' | 'CLEANING' | 'DAMAGE' | 'OTHER';
  amount: string;
  currency: 'MWK';
  status: 'ACTIVE' | 'VOIDED';
  recorded_by: number;
  recorded_by_username: string;
  recorded_at: string;
  voided_by: number | null;
  voided_by_username: string | null;
  voided_at: string | null;
  void_reason: string;
  created_at: string;
  updated_at: string;
};

export type Vehicle = {
  id: number;
  registration_number: string;
  make: string;
  model: string;
  year_of_manufacture: number;
  colour: string;
  transmission: 'MANUAL' | 'AUTOMATIC';
  fuel_type: 'PETROL' | 'DIESEL' | 'HYBRID' | 'ELECTRIC';
  seating_capacity: number;
  daily_rental_rate: string;
  currency: 'MWK';
  status: 'AVAILABLE' | 'RENTED' | 'MAINTENANCE' | 'INACTIVE';
  description: string;
  created_at: string;
  updated_at: string;
};

export type Payment = {
  id: number;
  payment_reference: string;
  rental: number;
  rental_reference: string;
  customer_username: string;
  vehicle_registration_number: string;
  amount: string;
  currency: 'MWK';
  method: 'CASH' | 'BANK_TRANSFER' | 'MOBILE_MONEY';
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  external_transaction_reference: string | null;
  payment_date: string;
  recorded_by: number;
  recorded_by_username: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type FinancialSummary = {
  rental: number;
  rental_reference: string;
  currency: 'MWK';
  daily_rate_snapshot: string | null;
  actual_collection_at: string | null;
  actual_return_at: string | null;
  elapsed_seconds: number | null;
  chargeable_days: number | null;
  base_rental_charge: string | null;
  total_additional_charges: string;
  total_rental_amount: string | null;
  total_completed_payments: string;
  outstanding_balance: string | null;
  payment_completion_status: string;
  pricing_available: boolean;
};

export type DashboardSection<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
};

export type DashboardData = {
  bookings: DashboardSection<Booking[]>;
  rentals: DashboardSection<Rental[]>;
  vehicles: DashboardSection<Vehicle[]>;
  payments: DashboardSection<{ payments: Payment[]; summaries: FinancialSummary[] }>;
};
