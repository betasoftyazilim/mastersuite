'use strict';

/**
 * Minimal, dependency-free validator for the small subset of JSON Schema this plugin
 * actually uses: type (incl. integer), required, properties, additionalProperties (false or a schema),
 * items, enum, const, minimum/maximum, minItems, minLength, pattern, uniqueItems.
 * Not a general AJV replacement — just enough to prove this plugin's own schema/*.json files
 * conform to their schemas without adding an npm dependency to a "fast, offline" tool suite.
 *
 */

const fs = require('fs');

function typeOf(value) {
  if (Array.isArray(value)) return 'array';
  if (value === null) return 'null';
  return typeof value;
}

function typeMatches(schemaType, data) {
  if (schemaType === 'integer') return typeof data === 'number' && Number.isInteger(data);
  return typeOf(data) === schemaType;
}

function check(schema, data, pathLabel, errors) {
  if (schema.type && !typeMatches(schema.type, data)) {
    errors.push(`${pathLabel}: expected type "${schema.type}", got "${typeOf(data)}"`);
    return;
  }

  if (schema.enum && !schema.enum.includes(data)) {
    errors.push(`${pathLabel}: value ${JSON.stringify(data)} is not one of the allowed enum values [${schema.enum.map((v) => JSON.stringify(v)).join(', ')}]`);
  }
  if ('const' in schema && data !== schema.const) {
    errors.push(`${pathLabel}: value ${JSON.stringify(data)} must equal ${JSON.stringify(schema.const)}`);
  }
  if (typeof data === 'number') {
    if (schema.minimum !== undefined && data < schema.minimum) errors.push(`${pathLabel}: ${data} is below minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && data > schema.maximum) errors.push(`${pathLabel}: ${data} is above maximum ${schema.maximum}`);
  }
  if (typeof data === 'string') {
    if (schema.minLength !== undefined && data.length < schema.minLength) errors.push(`${pathLabel}: string is shorter than minLength ${schema.minLength}`);
    if (schema.pattern && !new RegExp(schema.pattern).test(data)) errors.push(`${pathLabel}: ${JSON.stringify(data)} does not match pattern ${schema.pattern}`);
  }

  if (schema.type === 'object') {
    for (const key of schema.required || []) {
      if (!(key in data)) errors.push(`${pathLabel}: missing required property "${key}"`);
    }
    const props = schema.properties || {};
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(data)) {
        if (!(key in props)) errors.push(`${pathLabel}: unexpected property "${key}" (additionalProperties: false)`);
      }
    } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
      for (const key of Object.keys(data)) {
        if (!(key in props)) check(schema.additionalProperties, data[key], `${pathLabel}.${key}`, errors);
      }
    }
    for (const [key, subSchema] of Object.entries(props)) {
      if (key in data) check(subSchema, data[key], `${pathLabel}.${key}`, errors);
    }
  }

  if (schema.type === 'array') {
    if (schema.minItems !== undefined && data.length < schema.minItems) errors.push(`${pathLabel}: array has ${data.length} items, minItems is ${schema.minItems}`);
    if (schema.uniqueItems && new Set(data.map((x) => JSON.stringify(x))).size !== data.length) errors.push(`${pathLabel}: array items must be unique`);
    if (schema.items) data.forEach((item, i) => check(schema.items, item, `${pathLabel}[${i}]`, errors));
  }
}

/** Returns an array of error strings; empty array means the data conforms. */
function validate(schema, data) {
  const errors = [];
  check(schema, data, '$', errors);
  return errors;
}

module.exports = { validate };
