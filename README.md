# Apartment Rental Market Explorer

A local rental search demo for a database course. Search fictional New York
City listings by city, borough, neighborhood, ZIP code, exact bedroom count,
minimum bathrooms, monthly rent range, and amenities. Searches match all
selected filters. Sort results by rent or listing date, or describe what you want in the AI search box.

## Open the demo

Open the published GitHub Pages link or double-click the standalone demo HTML
if it was supplied with the project. Use an up-to-date Chrome, Edge, or Firefox
browser and an internet connection. Visitors can search immediately without an
account, API key, billing, terminal, or Python installation.

1. Type **Available apartments in Manhattan with at least 2 bedrooms**.
2. Select **Search with AI**. The first AI search downloads the model, so
   it can take longer than later searches. You can use the dropdowns while it loads.
3. Review the matches and the dropdowns populated from your request.

The site runs the Apache-licensed
[MiniLM model](https://huggingface.co/Xenova/all-MiniLM-L6-v2) in your browser.
It compares the meaning of phrases in a request with the supported rental
features. Code extracts exact details such as ZIP codes, bedroom counts, and
budget amounts. The model files come from Hugging Face and the browser keeps
the prompt local. Both search methods query the same in-memory SQLite database
using [sql.js](https://sql.js.org/).

Other examples include **3 bedrooms in New York for at most $3,500** and
**Find apartments in Astoria with a place to park my car**. Keep each search to
a single location and check the populated filters before relying on the results.
The prompt supports listing searches within the available filters.

## Hosting the site

The repository is ready for GitHub Pages. In the repository settings under
**Pages**, choose **Deploy from a branch**, **main**, and **/(root)**. This is
a one-time step for the repository owner. After publication, share the [demo URL](https://mometasonefuroate.github.io/Apartment-Rental-Datanbase/).
The site also works on any static host that serves the repository files.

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
foreign keys pass. The browser demo uses the same schema and seed scripts.
