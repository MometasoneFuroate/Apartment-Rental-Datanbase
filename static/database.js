const sqliteAssets = "https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/";
const sorts = {
  "rent-asc": "l.monthly_rent ASC, l.id",
  "rent-desc": "l.monthly_rent DESC, l.id",
  newest: "l.listed_on DESC, l.id DESC"
};

async function readSql(name) {
  const response = await fetch(new URL("../sql/" + name, import.meta.url));
  if (!response.ok) throw new Error("Could not load the rental database.");
  return response.text();
}

export async function openDatabase() {
  const [SQL, schema, seed] = await Promise.all([
    globalThis.initSqlJs({locateFile: file => sqliteAssets + file}),
    readSql("schema.sql"),
    readSql("seed.sql")
  ]);
  const db = new SQL.Database();
  db.run(schema);
  db.run(seed);
  db.run("PRAGMA query_only = ON");
  return db;
}

function rows(db, sql, values = []) {
  const query = db.prepare(sql);
  try {
    query.bind(values);
    const result = [];
    while (query.step()) result.push(query.getAsObject());
    return result;
  } finally {
    query.free();
  }
}

export function filterCatalog(db) {
  return {
    neighborhoods: rows(db, "SELECT name, borough, city FROM neighborhoods ORDER BY name"),
    amenities: rows(db, "SELECT id, name FROM amenities ORDER BY name")
  };
}

export function findListings(db, params) {
  const conditions = ["l.status = 'available'"];
  const values = [];
  const filters = {
    city: "n.city = ? COLLATE NOCASE", borough: "n.borough = ?",
    neighborhood: "n.name = ?", zip: "p.zip_code = ?", baths: "a.bathrooms >= ?",
    min_rent: "l.monthly_rent >= ?", max_rent: "l.monthly_rent <= ?"
  };
  for (const [field, condition] of Object.entries(filters)) {
    const value = params.get(field);
    if (value) {
      conditions.push(condition);
      values.push(value);
    }
  }

  const bedrooms = params.get("beds");
  if (bedrooms) {
    conditions.push(bedrooms.endsWith("+") ? "a.bedrooms >= ?" : "a.bedrooms = ?");
    values.push(Number.parseInt(bedrooms, 10));
  }

  for (const id of new Set(params.getAll("amenity"))) {
    conditions.push("EXISTS (SELECT 1 FROM apartment_amenities aa WHERE aa.apartment_id = a.id AND aa.amenity_id = ?)");
    values.push(id);
  }

  const key = params.get("sort");
  const order = Object.hasOwn(sorts, key) ? sorts[key] : sorts["rent-asc"];
  return rows(db, `
    SELECT l.id, l.monthly_rent, a.unit_number, a.bedrooms, a.bathrooms, a.square_feet,
           n.name AS neighborhood, n.borough, n.city, p.street_address, p.zip_code, p.building_type,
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
    WHERE ${conditions.join(" AND ")}
    ORDER BY ${order}
  `, values).map(row => ({...row, amenities: row.amenities ? row.amenities.split("|") : []}));
}
