"""Serve the rental explorer using only the Python standard library."""

import argparse
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sqlite3
from urllib.parse import parse_qs, urlsplit

import ai_search

ROOT = Path(__file__).resolve().parent
SORTS = {
    "rent-asc": "l.monthly_rent ASC, l.id",
    "rent-desc": "l.monthly_rent DESC, l.id",
    "newest": "l.listed_on DESC, l.id DESC",
}
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/style.css": ("style.css", "text/css; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
}


def make_database():
    # Each request gets a read connection to this seeded snapshot.
    database = "file:rental_explorer?mode=memory&cache=shared"
    keeper = sqlite3.connect(database, uri=True)
    for script in ("schema.sql", "seed.sql"):
        keeper.executescript((ROOT / "sql" / script).read_text(encoding="utf-8"))
    return database, keeper


def search(connection, params):
    conditions = ["l.status = 'available'"]
    values = []
    filters = {
        "city": ("n.city = ? COLLATE NOCASE", str),
        "borough": ("n.borough = ?", str),
        "neighborhood": ("n.name = ?", str),
        "zip": ("p.zip_code = ?", str),
        "beds": ("a.bedrooms = ?", int),
        "baths": ("a.bathrooms >= ?", float),
        "min_rent": ("l.monthly_rent >= ?", int),
        "max_rent": ("l.monthly_rent <= ?", int),
    }
    for key, (condition, convert) in filters.items():
        raw = params.get(key, [""])[0].strip()
        if raw:
            if key == "beds" and raw.endswith("+"):
                raw = raw[:-1]
                condition = "a.bedrooms >= ?"
            try:
                value = convert(raw)
            except ValueError:
                raise ValueError(f"Invalid value for {key}.") from None
            if convert in (int, float) and not 0 <= value <= 1_000_000:
                raise ValueError(f"Invalid value for {key}.")
            conditions.append(condition)
            values.append(value)

    amenity_ids = set(params.get("amenity", []))
    for amenity_id in sorted(amenity_ids):
        conditions.append(
            "EXISTS (SELECT 1 FROM apartment_amenities aa "
            "WHERE aa.apartment_id = a.id AND aa.amenity_id = ?)"
        )
        values.append(amenity_id)

    order = SORTS.get(params.get("sort", ["rent-asc"])[0], SORTS["rent-asc"])
    # Conditions and sort expressions come from fixed server-side strings.
    sql = f"""
        SELECT l.id, l.monthly_rent, l.listed_on, a.unit_number, a.bedrooms,
               a.bathrooms, a.square_feet, n.name AS neighborhood, n.borough,
               n.city, p.street_address, p.zip_code, p.building_type,
               COALESCE((
                   SELECT group_concat(name, '|') FROM (
                       SELECT m.name FROM apartment_amenities aa
                       JOIN amenities m ON m.id = aa.amenity_id
                       WHERE aa.apartment_id = a.id ORDER BY m.name
                   )
               ), '') AS amenities
        FROM listings l JOIN apartments a ON a.id = l.apartment_id
        JOIN properties p ON p.id = a.property_id
        JOIN neighborhoods n ON n.id = p.neighborhood_id
        WHERE {' AND '.join(conditions)}
        ORDER BY {order}
    """
    return [
        {**dict(row), "amenities": row["amenities"].split("|") if row["amenities"] else []}
        for row in connection.execute(sql, values)
    ]


def filter_catalog(connection):
    return {
        "neighborhoods": [dict(row) for row in connection.execute(
            "SELECT name, borough, city FROM neighborhoods ORDER BY name"
        )],
        "amenities": [dict(row) for row in connection.execute(
            "SELECT id, name FROM amenities ORDER BY name"
        )],
    }


class ExplorerHandler(BaseHTTPRequestHandler):
    def send_content(self, status, content_type, body):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, data, status=200):
        self.send_content(status, "application/json", json.dumps(data).encode("utf-8"))

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path in STATIC:
            filename, content_type = STATIC[url.path]
            self.send_content(200, content_type, (ROOT / "static" / filename).read_bytes())
            return
        if url.path not in ("/api/listings", "/api/filters"):
            self.send_error(404)
            return

        with closing(sqlite3.connect(self.server.database, uri=True)) as connection:
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA query_only = ON")
            if url.path == "/api/listings":
                try:
                    self.send_json(search(connection, parse_qs(url.query)))
                except ValueError as error:
                    self.send_json({"error": str(error)}, 400)
            else:
                self.send_json({**filter_catalog(connection), "ai_enabled": ai_search.configured()})

    def do_POST(self):
        if self.path != "/api/ai-search":
            self.send_error(404)
            return
        if self.headers.get_content_type() != "application/json":
            self.send_json({"error": "Send a JSON search request."}, 415)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 8192:
                raise ValueError
            payload = json.loads(self.rfile.read(size))
            prompt = payload.get("prompt") if isinstance(payload, dict) else None
            if not isinstance(prompt, str) or not 0 < len(prompt.strip()) <= ai_search.MAX_PROMPT_LENGTH:
                raise ValueError
        except ValueError:
            self.send_json({"error": "Enter a rental search of 1 to 500 characters."}, 400)
            return
        if not ai_search.configured():
            self.send_json({"error": "AI search needs an OpenAI API key. See the README."}, 503)
            return

        with closing(sqlite3.connect(self.server.database, uri=True)) as connection:
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA query_only = ON")
            try:
                filters = ai_search.interpret(prompt.strip(), filter_catalog(connection), SORTS)
                params = {key: [str(value)] for key, value in filters.items() if key != "amenity"}
                params["amenity"] = [str(value) for value in filters.get("amenity", [])]
                self.send_json({"filters": filters, "listings": search(connection, params)})
            except ai_search.SearchModelError as error:
                self.send_json({"error": str(error)}, 422)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    database, keeper = make_database()
    with closing(keeper), ThreadingHTTPServer(("127.0.0.1", args.port), ExplorerHandler) as server:
        server.database = database
        print(f"Rental explorer running at http://localhost:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
