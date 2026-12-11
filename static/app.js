const form = document.querySelector("#filters");
const city = document.querySelector("#city");
const borough = document.querySelector("#borough");
const neighborhood = document.querySelector("#neighborhood");
const sort = document.querySelector("#sort");
const count = document.querySelector("#count");
const cards = document.querySelector("#cards");
const aiForm = document.querySelector("#ai-form");
const aiButton = aiForm.querySelector("button");
const aiStatus = document.querySelector("#ai-status");
const template = document.querySelector("#card");
const money = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0
});
let locations = [];
let applied = new URLSearchParams();
let searchVersion = 0;
let aiEnabled = false;

function clearAiStatus() {
  if (aiEnabled) aiStatus.textContent = "";
}

async function getJson(url) {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function options(select, values, label) {
  const previous = select.value;
  select.replaceChildren(new Option(label, ""), ...values.map(value => new Option(value)));
  if (values.includes(previous)) select.value = previous;
}

function unique(values) {
  return [...new Set(values)].sort();
}

function updateLocations() {
  const cityLocations = locations.filter(row => !city.value || row.city === city.value);
  options(borough, unique(cityLocations.map(row => row.borough)), "Any borough");
  const boroughLocations = cityLocations.filter(row => !borough.value || row.borough === borough.value);
  options(neighborhood, unique(boroughLocations.map(row => row.name)), "Any neighborhood");
}

function showMessage(message) {
  const text = document.createElement("p");
  text.className = "empty";
  text.textContent = message;
  cards.replaceChildren(text);
}

function renderListing(listing) {
  const card = template.content.cloneNode(true);
  const rent = card.querySelector(".rent");
  const unit = document.createElement("small");
  unit.textContent = " / month";
  rent.append(money.format(listing.monthly_rent), unit);
  card.querySelector(".area").textContent = listing.neighborhood;
  card.querySelector(".building").textContent = listing.building_type;
  card.querySelector(".address").textContent = listing.street_address + " #" + listing.unit_number;
  card.querySelector(".location").textContent = listing.borough + ", " + listing.city + " " + listing.zip_code;
  const beds = listing.bedrooms === 0 ? "Studio" : listing.bedrooms + " bd";
  card.querySelector(".specs").textContent =
    [beds, listing.bathrooms + " ba", listing.square_feet.toLocaleString("en-US") + " sq ft"].join(" \u00b7 ");
  const tags = card.querySelector(".tags");
  for (const amenity of listing.amenities) {
    const tag = document.createElement("li");
    tag.textContent = amenity;
    tags.append(tag);
  }
  if (!listing.amenities.length) tags.remove();
  return card;
}

function showListings(listings) {
  count.textContent = listings.length + (listings.length === 1 ? " apartment" : " apartments");
  if (listings.length) cards.replaceChildren(...listings.map(renderListing));
  else showMessage("No apartments match these filters. Try changing the location, rent, or amenities.");
}

async function search() {
  const version = ++searchVersion;
  const params = new URLSearchParams(applied);
  params.set("sort", sort.value);
  count.textContent = "Loading listings...";
  cards.replaceChildren();

  try {
    const listings = await getJson("/api/listings?" + params);
    if (version !== searchVersion) return;
    showListings(listings);
  } catch (error) {
    if (version !== searchVersion) return;
    count.textContent = "Could not load listings";
    showMessage(error.message);
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const [min, max] = [form.elements.min_rent, form.elements.max_rent];
  if (min.value && max.value && Number(min.value) > Number(max.value)) {
    max.setCustomValidity("Maximum rent must be at least the minimum rent.");
    max.reportValidity();
    return;
  }
  clearAiStatus();
  applied = new URLSearchParams(new FormData(form));
  search();
});
for (const name of ["min_rent", "max_rent"]) {
  form.elements[name].addEventListener("input", () => form.elements.max_rent.setCustomValidity(""));
}
form.addEventListener("reset", () => {
  clearAiStatus();
  setTimeout(() => {
    form.elements.max_rent.setCustomValidity("");
    updateLocations();
    applied = new URLSearchParams();
    sort.value = "rent-asc";
    search();
  });
});
city.addEventListener("change", updateLocations);
borough.addEventListener("change", updateLocations);
sort.addEventListener("change", search);

getJson("/api/filters").then(data => {
  locations = data.neighborhoods;
  options(city, unique(locations.map(row => row.city)), "Any city");
  updateLocations();
  aiEnabled = data.ai_enabled;
  aiButton.disabled = !aiEnabled;
  if (!data.ai_enabled) {
    aiStatus.textContent = "Set up an OpenAI API key to use AI search. You can still search with the filters below.";
  }
  const amenities = document.querySelector("#amenities");
  for (const amenity of data.amenities) {
    const label = document.createElement("label");
    label.className = "check";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "amenity";
    input.value = amenity.id;
    label.append(input, amenity.name);
    amenities.append(label);
  }
}).catch(() => {
  aiStatus.textContent = "Could not load search options. Refresh the page to retry.";
});
search();

function applyAiFilters(filters) {
  city.value = filters.city ?? "";
  updateLocations();
  borough.value = filters.borough ?? "";
  updateLocations();
  neighborhood.value = filters.neighborhood ?? "";
  for (const field of ["zip", "beds", "baths", "min_rent", "max_rent"]) {
    form.elements[field].value = filters[field] ?? "";
  }
  form.elements.max_rent.setCustomValidity("");
  for (const checkbox of form.querySelectorAll("[name=amenity]")) {
    checkbox.checked = (filters.amenity ?? []).includes(Number(checkbox.value));
  }
  sort.value = filters.sort ?? "rent-asc";
  applied = new URLSearchParams(new FormData(form));
}

aiForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (aiButton.disabled) return;
  const prompt = aiForm.elements.prompt.value.trim();
  if (!prompt) {
    aiStatus.textContent = "Describe the apartment you want to find.";
    return;
  }
  const version = searchVersion;
  aiButton.disabled = true;
  aiStatus.textContent = "Interpreting your search...";
  try {
    const response = await fetch("/api/ai-search", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({prompt})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "AI search could not finish.");
    if (version !== searchVersion) return;
    ++searchVersion;
    applyAiFilters(data.filters);
    showListings(data.listings);
    aiStatus.textContent = "Search complete. The filters below show how your request was interpreted.";
  } catch (error) {
    if (version === searchVersion) aiStatus.textContent = error.message;
  } finally {
    if (aiStatus.textContent === "Interpreting your search...") aiStatus.textContent = "";
    aiButton.disabled = false;
  }
});
