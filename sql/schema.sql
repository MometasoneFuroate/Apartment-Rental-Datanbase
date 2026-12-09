PRAGMA foreign_keys = ON;

CREATE TABLE neighborhoods (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    borough TEXT NOT NULL,
    city TEXT NOT NULL,
    UNIQUE (city, borough, name)
);

CREATE TABLE properties (
    id INTEGER PRIMARY KEY,
    neighborhood_id INTEGER NOT NULL REFERENCES neighborhoods(id),
    street_address TEXT NOT NULL,
    zip_code TEXT NOT NULL CHECK (zip_code GLOB '[0-9][0-9][0-9][0-9][0-9]'),
    building_type TEXT NOT NULL
);

CREATE TABLE apartments (
    id INTEGER PRIMARY KEY,
    property_id INTEGER NOT NULL REFERENCES properties(id),
    unit_number TEXT NOT NULL,
    bedrooms INTEGER NOT NULL CHECK (bedrooms >= 0),
    bathrooms REAL NOT NULL CHECK (bathrooms > 0),
    square_feet INTEGER NOT NULL CHECK (square_feet > 0),
    UNIQUE (property_id, unit_number)
);

CREATE TABLE listings (
    id INTEGER PRIMARY KEY,
    apartment_id INTEGER NOT NULL REFERENCES apartments(id),
    monthly_rent INTEGER NOT NULL CHECK (monthly_rent > 0),
    listed_on TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('available', 'leased', 'withdrawn'))
);

CREATE TABLE amenities (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE apartment_amenities (
    apartment_id INTEGER NOT NULL REFERENCES apartments(id),
    amenity_id INTEGER NOT NULL REFERENCES amenities(id),
    PRIMARY KEY (apartment_id, amenity_id)
);

CREATE TABLE rental_transactions (
    id INTEGER PRIMARY KEY,
    listing_id INTEGER NOT NULL UNIQUE REFERENCES listings(id),
    lease_start_date TEXT NOT NULL,
    lease_end_date TEXT NOT NULL CHECK (lease_end_date > lease_start_date),
    agreed_monthly_rent INTEGER NOT NULL CHECK (agreed_monthly_rent > 0)
);

CREATE INDEX properties_zip ON properties(zip_code);
CREATE INDEX properties_neighborhood ON properties(neighborhood_id);
CREATE INDEX apartments_property ON apartments(property_id);
CREATE INDEX listings_status_rent ON listings(status, monthly_rent);
CREATE UNIQUE INDEX one_available_listing_per_apartment
    ON listings(apartment_id) WHERE status = 'available';
