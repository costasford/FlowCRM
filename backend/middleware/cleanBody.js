'use strict';

/**
 * Web forms send an untouched optional field as an empty string. Left alone,
 * '' fails checks like "is a date" or "is a UUID" and, if it got past them,
 * would be stored as an empty value where the database expects none. Turning
 * blanks into null lets every optional field be skipped cleanly. Spaces in a
 * password are characters like any other, so only an empty one counts as blank.
 */
const blanksToNull = (req, res, next) => {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    for (const [key, value] of Object.entries(req.body)) {
      if (typeof value === 'string' && (/password/i.test(key) ? value : value.trim()) === '') {
        req.body[key] = null;
      }
    }
  }
  next();
};

/**
 * Copy only the named fields from a request body. Routes pass the result to
 * the database instead of the whole body, so a request cannot set columns the
 * route never meant to expose (id, timestamps, ownership).
 */
const pick = (body, fields) =>
  Object.fromEntries(fields.filter((field) => body[field] !== undefined).map((field) => [field, body[field]]));

/**
 * Like pick, but a blank value for one of the `required` fields is left out
 * instead of being passed on as null. Those columns cannot be empty: on create
 * the database default applies, and on update the stored value is kept.
 */
const pickKeeping = (body, fields, required) => {
  const data = pick(body, fields);
  for (const field of required) {
    if (data[field] === null) delete data[field];
  }
  return data;
};

module.exports = { blanksToNull, pick, pickKeeping };
