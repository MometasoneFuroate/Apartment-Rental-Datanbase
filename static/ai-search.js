const modelName = "Xenova/all-MiniLM-L6-v2";
const library = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";
const amenityPhrases = {
  "Pet friendly": ["pet friendly", "allows pets", "allows dogs", "cats welcome", "bring my dog"],
  "In-unit laundry": ["in unit laundry", "washer and dryer", "private washing machine"],
  Elevator: ["elevator", "lift in the building"],
  Dishwasher: ["dishwasher", "machine for washing dishes"],
  "Outdoor space": ["outdoor space", "balcony", "patio", "terrace", "private garden"],
  Parking: ["parking", "garage", "place to park my car"]
};
const rentalExamples = ["find available apartments for rent", "show me rental listings", "I need a place to rent"];
const words = {one: 1, two: 2, three: 3, four: 4, five: 5};
let modelPromise;
let examplesPromise;

function loadModel() {
  modelPromise ??= import(library).then(({env, pipeline}) => {
    env.allowLocalModels = false;
    env.backends.onnx.wasm.numThreads = 1;
    return pipeline("feature-extraction", modelName, {device: "wasm", dtype: "q8"});
  }).catch(error => {
    modelPromise = undefined;
    throw error;
  });
  return modelPromise;
}

async function embed(model, sentences) {
  const tensor = await model(sentences, {pooling: "mean", normalize: true});
  return tensor.tolist();
}

function dot(left, right) {
  return left.reduce((score, value, index) => score + value * right[index], 0);
}

function normalized(text) {
  return text.toLowerCase().replace(/[-\u2013\u2014]/g, " ").replace(/\s+/g, " ").trim();
}

function contains(text, phrase) {
  return (" " + text.replace(/[^a-z0-9 ]/g, " ") + " ").includes(" " + phrase + " ");
}

async function semanticFilters(prompt, fragments, catalog) {
  const phrases = catalog.amenities.flatMap(({id, name}) =>
    (amenityPhrases[name] ?? [normalized(name)]).map(text => ({id, text})));
  try {
    const model = await loadModel();
    examplesPromise ??= embed(model, [...rentalExamples, ...phrases.map(item => item.text)])
      .catch(error => { examplesPromise = undefined; throw error; });
    const examples = await examplesPromise;
    const [intent, ...details] = await embed(model, [prompt, ...fragments]);
    const amenityIds = new Set();
    for (const [index, fragment] of fragments.entries()) {
      const ranked = phrases.map((item, offset) => ({
        id: item.id, score: contains(fragment, item.text) ? 1 :
          dot(details[index], examples[rentalExamples.length + offset])
      })).sort((left, right) => right.score - left.score);
      const best = ranked[0];
      const next = ranked.find(item => item.id !== best?.id);
      if (best?.score >= 0.71 && best.score - (next?.score ?? 0) >= 0.08) amenityIds.add(best.id);
    }
    return {amenityIds: [...amenityIds], rentalIntent: examples.slice(0, rentalExamples.length)
      .some(example => dot(intent, example) >= 0.55)};
  } catch (error) {
    throw new Error("The AI model could not load. Check your internet connection and retry, or use the dropdown filters.", {cause: error});
  }
}

function matchLocation(prompt, locations, field) {
  const matches = [...new Set(locations.map(row => row[field]))]
    .filter(value => contains(prompt, normalized(value)));
  if (matches.length > 1) throw new Error("Choose one borough or neighborhood per search.");
  return matches[0];
}

function getBudget(prompt, filters) {
  const range = prompt.match(/\b(?:between|from)\s+\$?([\d,.]+k?)\s+(?:and|to)\s+\$?([\d,.]+k?)(?=\s|$)/);
  const upper = prompt.match(/\b(less than|below|under|up to|at most|no more than|maximum(?: rent)?(?: of)?|budget(?: of)?)\s+\$?([\d,.]+k?)(?=\s|$)/);
  const lower = prompt.match(/\b(more than|over|above|at least|minimum(?: rent)?(?: of)?)\s+\$?([\d,.]+k?)(?=\s|$)/);
  const amount = raw => {
    const token = raw.replace(/,$/, "").replace(/\.$/, "").replaceAll(",", "");
    return Number.parseFloat(token) * (token.endsWith("k") ? 1000 : 1);
  };
  if (range && /\$|\b(?:rent|budget|per month|monthly)\b|\d{3}|\dk\b/.test(range[0] + " " + prompt)) {
    filters.min_rent = Math.ceil(amount(range[1]));
    filters.max_rent = Math.floor(amount(range[2]));
  } else {
    if (upper && amount(upper[2]) >= 100) {
      const exclusive = /^(less than|below|under)$/.test(upper[1]);
      filters.max_rent = exclusive ? Math.ceil(amount(upper[2])) - 1 : Math.floor(amount(upper[2]));
    }
    if (lower && amount(lower[2]) >= 100) {
      const exclusive = /^(more than|over|above)$/.test(lower[1]);
      filters.min_rent = exclusive ? Math.floor(amount(lower[2])) + 1 : Math.ceil(amount(lower[2]));
    }
  }
  if ((filters.min_rent ?? 0) > (filters.max_rent ?? 1_000_000) ||
      (filters.max_rent ?? 0) > 1_000_000) {
    throw new Error("Enter a valid monthly rent range.");
  }
}

export async function interpret(prompt, catalog) {
  const text = normalized(prompt).replace(/\b(?:manhatten|manhatan)\b/g, "manhattan");
  if (/\b(?:or|average|median|statistics|how many|cheapest \d|top \d|without|exclude|no pets)\b/.test(text)) {
    throw new Error("Try one rental search with a single location and the features you want.");
  }
  const filters = {amenity: []};
  filters.city = /\bnyc\b|\bnew york\b/.test(text) ? "New York" : undefined;
  filters.borough = matchLocation(text, catalog.neighborhoods, "borough");
  filters.neighborhood = matchLocation(text, catalog.neighborhoods, "name");
  filters.zip = text.match(/\bzip(?: code)?\s*:?\s*(\d{5})\b/)?.[1] ??
    ((!text.includes("$") && text.match(/\b(?:in|near)\s+(\d{5})\b/)?.[1]) || undefined);
  if (!catalog.neighborhoods.some(row =>
    (!filters.borough || row.borough === filters.borough) &&
    (!filters.neighborhood || row.name === filters.neighborhood))) {
    throw new Error("That neighborhood and borough do not match. Which should I use?");
  }

  const beds = text.match(/\b(at least |minimum(?: of)? |exactly )?([0-9]+|one|two|three|four|five)(\+)?\s*(?:bedrooms?|beds?|br)\b/);
  const baths = text.match(/\b(at least |minimum(?: of)? )?([0-9]+|one|two|three|four|five)(\+)?\s*(?:bathrooms?|baths?|ba)\b/);
  const bedCount = beds ? (words[beds[2]] ?? Number(beds[2])) : undefined;
  const bathCount = baths ? (words[baths[2]] ?? Number(baths[2])) : undefined;
  if (bedCount > 4 || bathCount > 2 || bathCount === 0 ||
      (baths && /\bexactly\b/.test(text))) {
    throw new Error("Choose studio through four bedrooms and a minimum of one or two bathrooms.");
  }
  if (beds) filters.beds = String(bedCount) + ((beds[3] || (beds[1] && beds[1] !== "exactly ")) && bedCount > 0 ? "+" : "");
  else if (/\bstudio\b/.test(text)) filters.beds = "0";
  if (baths) filters.baths = String(bathCount);

  getBudget(text, filters);
  if (/\b(?:newest|most recent|recently listed)\b/.test(text)) filters.sort = "newest";
  else if (/\b(?:highest rent|most expensive)\b/.test(text)) filters.sort = "rent-desc";

  const fragments = text.split(/\b(?:with|and|plus|must have|that has)\b|[,;](?!\d)/)
    .map(fragment => fragment.trim()).filter(Boolean);
  const {amenityIds, rentalIntent} = await semanticFilters(text, fragments, catalog);
  filters.amenity = amenityIds;
  if (!Object.entries(filters).some(([field, value]) => field === "amenity" ? value.length : value !== undefined) && !rentalIntent) {
    throw new Error("Try a rental request with a borough, ZIP code, bedroom count, or budget.");
  }
  return filters;
}
