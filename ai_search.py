"""Translate a rental search into the filters supported by the explorer."""

import json
import os
import re
from urllib.error import URLError
from urllib.request import Request, urlopen

MAX_PROMPT_LENGTH = 500
DEFAULT_MODEL = "gpt-4o-mini"
INSTRUCTIONS = """
Translate the user's request into filters for a fictional NYC apartment search.
All results are available rentals, and all filters are combined with AND.
Use null for filters the user did not request, and [] for no amenities.
Use city New York for NYC. Use a borough for Manhattan, Brooklyn, Queens,
Bronx (or the Bronx), and Staten Island. Use catalog names as provided.
For bedrooms, use "0" for studio, "2" for exactly two and "2+" for at least
two. Bathrooms are minimums of 1 or 2. Rent is monthly in whole US dollars.
Rent bounds are inclusive, so "under 3000" means max_rent 2999.
Use rent-asc by default. Use rent-desc for highest rent or newest for newest.
If the request isn't a rental search, is ambiguous, or requires unsupported
criteria (including OR, market statistics, specific limits or exact bathroom
counts), set clarification to a short message helping the user rephrase.
Do not silently drop criteria. Set clarification to null for a valid search.
"""


class SearchModelError(Exception):
    """The model could not interpret the search."""


def configured():
    return bool(os.getenv("OPENAI_API_KEY", "").strip())


def choices(values):
    return {"type": ["string", "null"], "enum": [None, *values]}


def filter_schema(catalog, sorts):
    locations = catalog["neighborhoods"]
    properties = {
        field: choices(sorted({row[column] for row in locations}))
        for field, column in (("city", "city"), ("borough", "borough"), ("neighborhood", "name"))
    }
    properties.update({
        "zip": {"type": ["string", "null"]},
        "beds": choices([str(n) for n in range(5)] + [f"{n}+" for n in range(1, 5)]),
        "baths": choices(["1", "2"]),
        "min_rent": {"type": ["integer", "null"]},
        "max_rent": {"type": ["integer", "null"]},
        "amenity": {"type": "array", "items": {
            "type": "integer", "enum": [row["id"] for row in catalog["amenities"]]
        }},
        "sort": choices(list(sorts)),
        "clarification": {"type": ["string", "null"]},
    })
    return {"type": "object", "properties": properties,
            "required": list(properties), "additionalProperties": False}


def interpret(prompt, catalog, sorts):
    schema = filter_schema(catalog, sorts)
    payload = {
        "model": os.getenv("OPENAI_MODEL") or DEFAULT_MODEL,
        "messages": [
            {"role": "system", "content": INSTRUCTIONS + "\nSearch catalog:\n"
             + json.dumps(catalog)},
            {"role": "user", "content": prompt},
        ],
        "response_format": {"type": "json_schema", "json_schema": {
            "name": "rental_search", "strict": True, "schema": schema
        }},
    }
    request = Request(
        "https://api.openai.com/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Authorization": "Bearer " + os.environ["OPENAI_API_KEY"].strip(),
                 "Content-Type": "application/json"},
    )
    try:
        with urlopen(request, timeout=20) as response:
            choice = json.load(response)["choices"][0]
        if choice["finish_reason"] != "stop" or choice["message"].get("refusal"):
            raise SearchModelError("Try describing the location, budget, or apartment features.")
        return validate(json.loads(choice["message"]["content"]), schema, catalog)
    except (URLError, TimeoutError) as error:
        raise SearchModelError(
            "Could not reach the search model. Check the API setup or use the filters."
        ) from error
    except (KeyError, IndexError, TypeError, ValueError) as error:
        raise SearchModelError("Could not interpret that search. Try rephrasing it.") from error


def validate(result, schema, catalog):
    if not isinstance(result, dict) or result.keys() != schema["properties"].keys():
        raise ValueError("Unexpected output fields")
    clarification = result["clarification"]
    if isinstance(clarification, str) and clarification.strip():
        raise SearchModelError(clarification.strip()[:300])
    if clarification is not None:
        raise ValueError("Invalid clarification")

    for field, spec in schema["properties"].items():
        if "enum" in spec and result[field] not in spec["enum"]:
            raise ValueError("Invalid filter choice")
    zip_code = result["zip"]
    if zip_code is not None and (not isinstance(zip_code, str) or not re.fullmatch(r"[0-9]{5}", zip_code)):
        raise ValueError("Invalid ZIP")
    amenities = result["amenity"]
    allowed = schema["properties"]["amenity"]["items"]["enum"]
    if not isinstance(amenities, list) or any(type(item) is not int or item not in allowed for item in amenities):
        raise ValueError("Invalid amenities")
    low, high = result["min_rent"], result["max_rent"]
    if any(value is not None and (type(value) is not int or not 0 <= value <= 1_000_000)
           for value in (low, high)):
        raise ValueError("Invalid rent")
    if low is not None and high is not None and low > high:
        raise SearchModelError("The minimum rent is above the maximum. What budget should I use?")

    location = {"city": result["city"], "borough": result["borough"],
                "name": result["neighborhood"]}
    if not any(all(value is None or row[key] == value for key, value in location.items())
               for row in catalog["neighborhoods"]):
        raise SearchModelError("Those locations do not match. Which area should I search?")

    return {key: value for key, value in result.items()
            if key != "clarification" and value is not None}
