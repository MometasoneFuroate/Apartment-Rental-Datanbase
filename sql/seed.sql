PRAGMA foreign_keys = ON;
BEGIN;

INSERT INTO neighborhoods VALUES
(1, 'Harlem', 'Manhattan', 'New York'),
(2, 'Upper East Side', 'Manhattan', 'New York'),
(3, 'Astoria', 'Queens', 'New York'),
(4, 'Long Island City', 'Queens', 'New York'),
(5, 'Park Slope', 'Brooklyn', 'New York'),
(6, 'Bushwick', 'Brooklyn', 'New York'),
(7, 'Riverdale', 'Bronx', 'New York'),
(8, 'Pelham Bay', 'Bronx', 'New York'),
(9, 'St. George', 'Staten Island', 'New York'),
(10, 'Stapleton', 'Staten Island', 'New York');

INSERT INTO properties VALUES
(1, 1, '112 Juniper Row', '10027', 'Brownstone'),
(2, 2, '24 Larkspur Place', '10028', 'Mid-rise'),
(3, 3, '31-16 Lantern Lane', '11106', 'Walk-up'),
(4, 4, '45-22 Foundry Walk', '11101', 'High-rise'),
(5, 5, '85 Linden Court', '11215', 'Brownstone'),
(6, 6, '302 Brickyard Street', '11237', 'Loft'),
(7, 7, '407 Cedar Terrace', '10471', 'Mid-rise'),
(8, 8, '216 Harbor Avenue', '10461', 'Walk-up'),
(9, 9, '19 Beacon Court', '10301', 'Mid-rise'),
(10, 10, '76 Bayberry Avenue', '10304', 'Low-rise');

INSERT INTO amenities VALUES
(1, 'Pet friendly'), (2, 'In-unit laundry'), (3, 'Elevator'),
(4, 'Dishwasher'), (5, 'Outdoor space'), (6, 'Parking');

-- Fixed arithmetic gives varied, reproducible fictional data.
WITH RECURSIVE units(n) AS (
    SELECT 1 UNION ALL SELECT n + 1 FROM units WHERE n < 8
)
INSERT INTO apartments
SELECT (p.id - 1) * 8 + n, p.id,
       printf('%d%s', 1 + (n - 1) / 2, CASE WHEN n % 2 = 1 THEN 'A' ELSE 'B' END),
       (p.id + n - 2) % 5,
       CASE WHEN (p.id + n - 2) % 5 >= 3 THEN 2 ELSE 1 END,
       420 + ((p.id + n - 2) % 5) * 205 + (p.id * 19 + n * 23) % 170
FROM properties p CROSS JOIN units;

INSERT INTO apartment_amenities
SELECT a.id, m.id FROM apartments a CROSS JOIN amenities m
WHERE CASE m.id
    WHEN 3 THEN a.property_id IN (2, 4, 7, 9)
    WHEN 6 THEN a.property_id >= 7 AND a.id % 2 = 0
    ELSE (a.id * m.id + a.property_id) % 7 < 4
END;

INSERT INTO listings
SELECT a.id, a.id,
       1450 + a.bedrooms * 510 + (a.id * 43 % 310) +
       CASE p.neighborhood_id WHEN 2 THEN 1150 WHEN 4 THEN 720 WHEN 5 THEN 540
            WHEN 1 THEN 390 WHEN 3 THEN 310 WHEN 6 THEN 250 ELSE 0 END,
       date('2026-11-01', printf('+%d days', a.id % 29)),
       CASE WHEN a.id % 8 = 0 THEN 'leased'
            WHEN a.id % 11 = 0 THEN 'withdrawn' ELSE 'available' END
FROM apartments a JOIN properties p ON p.id = a.property_id;

INSERT INTO listings
SELECT id + 100, apartment_id, monthly_rent - 100, date(listed_on, '-14 months'), 'leased'
FROM listings WHERE id % 4 = 1;

INSERT INTO rental_transactions
SELECT id, id, date(listed_on, '+14 days'), date(listed_on, '+14 days', '+1 year'),
       monthly_rent - 25 * (id % 7)
FROM listings WHERE status = 'leased';

COMMIT;
