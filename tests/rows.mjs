// Test rows: a BEAST row (BEAST spec 4.7) over a flat map. A field is its name; a nested field
// is its path and name joined by "/", e.g. "genetics/size/value".

export function row(values) {
    return {
        get: field => values[field],
        getAt: (pathParts, field) => values[[...pathParts, field].join('/')],
    };
}

// The four genes as row values.
export function genesOf(size, longevity, fertility, immunity) {
    return {
        'genetics/size/value': size,
        'genetics/longevity/value': longevity,
        'genetics/fertility/value': fertility,
        'genetics/immunity/value': immunity,
    };
}
