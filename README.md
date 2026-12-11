# Apartment Rental Market Explorer

A local rental search demo for a database course. Search fictional New York
City listings by city, borough, neighborhood, ZIP code, exact bedroom count,
minimum bathrooms, monthly rent range, and amenities. Searches match all
selected filters. Sort results by rent or listing date, or describe what you want in the AI search box.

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
computer, the dropdown search runs offline. Python includes SQLite and the web server
dependencies. The app builds its database in memory from the two SQL scripts
each time it starts.

## Enable AI search

AI search needs internet access and an OpenAI API key with API billing set up.
[Manage OpenAI API keys](https://platform.openai.com/api-keys).
Set the key in the terminal where you will launch the server. If the server
is already running, stop it with Ctrl+C before restarting it.

PowerShell on Windows:

```powershell
$key = Read-Host 'OpenAI API key' -AsSecureString
$env:OPENAI_API_KEY = [System.Net.NetworkCredential]::new('', $key).Password
py app.py
```

Bash or Zsh on macOS/Linux:

```sh
printf 'OpenAI API key: '
IFS= read -r -s OPENAI_API_KEY
printf '\n'
export OPENAI_API_KEY
python3 app.py
```

The server keeps the key in its environment. Use your own key on the demo
device and keep it out of Git. The default model is `gpt-4o-mini`. To use a
different model that supports [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs),
set `OPENAI_MODEL` before starting the server.

Try **?Find available apartments in Manhattan with at least 2 bedrooms.?**
The browser sends the prompt to the Python server. The server sends the prompt
and the available filter choices to the model, which returns structured
criteria such as `borough = Manhattan` and `beds = 2+`. The app validates those
criteria and uses the same parameterized SQLite search as the dropdown form.
The results appear as listing cards, and the dropdowns show which criteria were
used. Use the dropdowns to refine that search or submit a new prompt.

The search supports combinations of the filters on the page. Requests for
market statistics, alternative locations joined with ?or,? or features outside
the available filters can get a prompt to rephrase.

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
