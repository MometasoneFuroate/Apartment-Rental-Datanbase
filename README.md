# Apartment Rental Market Explorer

A local rental search demo for a database course. Search fictional New York
City listings by city, borough, neighborhood, ZIP code, exact bedroom count,
minimum bathrooms, monthly rent range, and amenities. Searches match all
selected filters. Sort results by rent or listing date.

## Run the demo in class

1. Clone this repository or download and extract its ZIP.
2. Open a terminal in the folder containing `app.py`.
3. Run one of these commands with Python 3.9 or newer.

   - Windows with the Python launcher — `py app.py`
   - macOS or Linux — `python3 app.py`
   - If your installation provides the `python` command — `python app.py`

4. Open [localhost:8000](http://localhost:8000) in a browser. Leave the terminal
   running during the demo. Press Ctrl+C in the terminal to stop it.

If port 8000 is busy, add `--port 8080` and open
[localhost:8080](http://localhost:8080). Once the files and Python are on the
computer, the demo runs offline. Python includes SQLite and the web server
dependencies. The app builds its database in memory from the two SQL scripts
each time it starts.

## Classroom walkthrough

| Search | Expected result |
| --- | ---: |
| Open the page with no filters | 63 available listings |
| ZIP code `11106` | 6 listings in Astoria |
| City New York, exactly 3 bedrooms, max rent 3500 | 7 listings |
| Pet friendly and In-unit laundry | 19 listings with both amenities |
| ZIP code `00000` | 0 listings and an empty-state message |

Click **Search rentals** to apply filters and **Clear all** to reset.

## Database and standalone SQL

- [schema.sql](sql/schema.sql) defines seven tables, their foreign keys,
  constraints, and indexes.
- [seed.sql](sql/seed.sql) creates reproducible fictional records for 10
  properties, 80 apartments, 100 listings, and 30 signed leases. Listings
  include historical, withdrawn, and available records.
- [queries.sql](sql/queries.sql) includes example searches, a borough summary,
  a comparison of asking rent with signed rent, and a foreign-key check.

Properties represent buildings. Apartments represent individual units. Listings
store asking prices and availability history. Rental transactions record signed
lease terms. Neighborhoods hold geographic labels, and apartment amenities
link apartments to reusable amenity records.

To run the scripts interactively, install the standalone SQLite CLI and start
it from the project folder with a fresh file named `rental_demo.sqlite3`.

```text
sqlite3 rental_demo.sqlite3
.read sql/schema.sql
.read sql/seed.sql
.read sql/queries.sql
.quit
```

The scripts use SQLite syntax. The last query returns zero rows when the
foreign keys pass. The browser demo already uses Python's built-in SQLite.
