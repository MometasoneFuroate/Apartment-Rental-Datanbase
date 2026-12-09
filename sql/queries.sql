-- 1. Available rentals in Astoria ZIP 11106.
SELECT p.street_address, a.unit_number, a.bedrooms, l.monthly_rent
FROM listings l JOIN apartments a ON a.id = l.apartment_id
JOIN properties p ON p.id = a.property_id
WHERE l.status = 'available' AND p.zip_code = '11106'
ORDER BY l.monthly_rent, l.id;

-- 2. Exact bedroom count combined with city and maximum rent.
SELECT n.borough, n.name AS neighborhood, p.street_address, a.unit_number, l.monthly_rent
FROM listings l JOIN apartments a ON a.id = l.apartment_id
JOIN properties p ON p.id = a.property_id
JOIN neighborhoods n ON n.id = p.neighborhood_id
WHERE l.status = 'available' AND n.city = 'New York'
  AND a.bedrooms = 3 AND l.monthly_rent <= 3500
ORDER BY l.monthly_rent, l.id;

-- 3. Find units that have both selected amenities.
SELECT a.id, p.street_address, a.unit_number, l.monthly_rent
FROM listings l JOIN apartments a ON a.id = l.apartment_id
JOIN properties p ON p.id = a.property_id
JOIN apartment_amenities aa ON aa.apartment_id = a.id
JOIN amenities m ON m.id = aa.amenity_id
WHERE l.status = 'available' AND m.name IN ('Pet friendly', 'In-unit laundry')
GROUP BY a.id, p.street_address, a.unit_number, l.monthly_rent
HAVING COUNT(DISTINCT m.id) = 2
ORDER BY l.monthly_rent, a.id;

-- 4. Available inventory and average asking rent by borough.
SELECT n.borough, COUNT(*) AS available_count, ROUND(AVG(l.monthly_rent), 2) AS average_asking_rent
FROM listings l JOIN apartments a ON a.id = l.apartment_id
JOIN properties p ON p.id = a.property_id
JOIN neighborhoods n ON n.id = p.neighborhood_id
WHERE l.status = 'available'
GROUP BY n.borough ORDER BY n.borough;

-- 5. Signed rents compared with the asking prices of the corresponding listings.
SELECT n.name AS neighborhood, COUNT(*) AS leases,
       ROUND(AVG(l.monthly_rent - t.agreed_monthly_rent), 2) AS average_discount
FROM rental_transactions t JOIN listings l ON l.id = t.listing_id
JOIN apartments a ON a.id = l.apartment_id
JOIN properties p ON p.id = a.property_id
JOIN neighborhoods n ON n.id = p.neighborhood_id
GROUP BY n.id, n.name ORDER BY average_discount DESC, n.name;

-- 6. Integrity check. Expect zero rows.
PRAGMA foreign_key_check;
