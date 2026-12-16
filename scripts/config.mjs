import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

/**
 * Read a JSON config file and return the parsed object.
 * Throws ConfigError if the file is unreadable or is not valid JSON.
 */
export function readConfigFile(configPath) {
  let raw;
  try {
    raw = readFileSync(configPath, 'utf8');
  } catch (err) {
    throw new ConfigError(`Cannot read config file: ${configPath} (${err.code || err.message})`);
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new ConfigError(`Config file is not valid JSON: ${configPath} (${err.message})`);
  }
}

/**
 * Load the defaults object for a brand profile.
 * Returns {} when profileName is null or "none"; throws ConfigError
 * naming the profile when its .defaults.json file is missing.
 * A parse error in a present file is reported as-is, not masked as "missing".
 */
export function loadProfileDefaults(kitRoot, profileName) {
  if (profileName === null || profileName === 'none') return {};
  const defaultsPath = join(kitRoot, 'brand', 'profiles', `${profileName}.defaults.json`);
  if (!existsSync(defaultsPath)) {
    throw new ConfigError(`Brand profile "${profileName}" has no defaults file: ${defaultsPath}`);
  }
  return readConfigFile(defaultsPath);
}

/**
 * Merge config layers, lowest to highest precedence (later layers win).
 * The "design" key is merged one level deep; every other key is replaced wholesale.
 * Values are copied, so the merge never aliases a layer's objects or arrays.
 */
export function mergeConfigLayers(layers) {
  const merged = {};
  for (const layer of layers) {
    for (const [key, value] of Object.entries(layer)) {
      if (key === 'design' && typeof merged.design === 'object' && merged.design !== null
          && typeof value === 'object' && value !== null) {
        merged.design = { ...merged.design, ...structuredClone(value) };
      } else {
        merged[key] = structuredClone(value);
      }
    }
  }
  return merged;
}

/**
 * Extract the schema's default values as a fresh object — the schema is the
 * lowest-precedence config layer. Nested object properties contribute their
 * defaults too, as an object, only when some nested default exists.
 */
function schemaDefaults(schema) {
  const defaults = {};
  for (const [key, spec] of Object.entries(schema.properties || {})) {
    if (spec.default !== undefined) {
      defaults[key] = structuredClone(spec.default);
    } else if (spec.type === 'object' && spec.properties) {
      const nested = schemaDefaults(spec);
      if (Object.keys(nested).length > 0) defaults[key] = nested;
    }
  }
  return defaults;
}

function checkType(value, type) {
  switch (type) {
    case 'string': return typeof value === 'string';
    case 'object': return typeof value === 'object' && value !== null && !Array.isArray(value);
    case 'array': return Array.isArray(value);
    default: return false;
  }
}

/**
 * The required/default interaction, shared by every level of the schema:
 * a present key is value-checked; an absent key falls back to its default
 * (which must still match the declared type), and only fails as "missing"
 * when no default can supply it.
 */
function checkAbsentKey(spec, keyPath, errors) {
  if (spec.default !== undefined) {
    if (!checkType(spec.default, spec.type)) {
      errors.push(`${keyPath}: schema default does not match type "${spec.type}"`);
    }
  } else if (spec.required === true) {
    errors.push(`${keyPath}: missing required key`);
  }
}

function validateNode(value, spec, keyPath, errors) {
  if (spec.type && !checkType(value, spec.type)) {
    errors.push(`${keyPath}: expected type "${spec.type}", got ${Array.isArray(value) ? 'array' : typeof value}`);
    return;
  }
  if (spec.enum && !spec.enum.includes(value)) {
    errors.push(`${keyPath}: must be one of ${spec.enum.map(v => JSON.stringify(v)).join(', ')} (got ${JSON.stringify(value)})`);
  }
  if (Array.isArray(value) && spec.items === 'string') {
    value.forEach((item, i) => {
      if (typeof item !== 'string') errors.push(`${keyPath}[${i}]: expected type "string", got ${typeof item}`);
    });
  }
  if (typeof value === 'object' && value !== null
      && (spec.properties !== undefined || spec.additionalProperties !== undefined)) {
    // Declared sub-keys first.
    for (const [subKey, subSpec] of Object.entries(spec.properties ?? {})) {
      if (Object.hasOwn(value, subKey)) {
        validateNode(value[subKey], subSpec, `${keyPath}.${subKey}`, errors);
      } else {
        checkAbsentKey(subSpec, `${keyPath}.${subKey}`, errors);
      }
    }
    if (spec.additionalProperties === false) {
      for (const subKey of Object.keys(value)) {
        if (!Object.hasOwn(spec.properties ?? {}, subKey) && !subKey.startsWith('//')) {
          errors.push(`${keyPath}.${subKey}: unknown key`);
        }
      }
    } else if (typeof spec.additionalProperties === 'object') {
      // additionalProperties may be a schema: each dynamic value is validated against it.
      const declared = spec.properties ?? {};
      for (const [subKey, subValue] of Object.entries(value)) {
        if (Object.hasOwn(declared, subKey) || subKey.startsWith('//')) continue;
        validateNode(subValue, spec.additionalProperties, `${keyPath}.${subKey}`, errors);
      }
    }
  }
}

/**
 * Render tokens are the renderer's business (§8.2 rule 3): a config value
 * containing "{{" or "}}" is rejected wherever it sits — strings, array
 * items, nested objects.
 */
function scanForbiddenTokens(value, keyPath, errors) {
  if (typeof value === 'string') {
    if (value.includes('{{') || value.includes('}}')) {
      errors.push(`${keyPath}: value contains "{{" or "}}"`);
    }
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => scanForbiddenTokens(item, `${keyPath}[${i}]`, errors));
  } else if (typeof value === 'object' && value !== null) {
    for (const [subKey, subValue] of Object.entries(value)) {
      if (subKey.startsWith('//')) continue;
      scanForbiddenTokens(subValue, `${keyPath}.${subKey}`, errors);
    }
  }
}

/**
 * Validate a config object against the schema. Pure: it never mutates the
 * config. Schema defaults are applied by `schemaDefaults` at merge time in
 * resolveConfig, so precedence lives in exactly one place.
 * Returns { ok, errors } with human-readable errors naming the offending key.
 */
export function validateConfig(config, schema) {
  if (typeof config !== 'object' || config === null || Array.isArray(config)) {
    return { ok: false, errors: ['config: expected an object'] };
  }
  const errors = [];
  const properties = schema.properties || {};
  for (const [key, spec] of Object.entries(properties)) {
    if (Object.hasOwn(config, key)) {
      validateNode(config[key], spec, key, errors);
    } else {
      checkAbsentKey(spec, key, errors);
    }
  }
  if (schema.additionalProperties === false) {
    for (const key of Object.keys(config)) {
      if (!Object.hasOwn(properties, key) && !key.startsWith('//')) {
        errors.push(`${key}: unknown key`);
      }
    }
  }
  for (const [key, value] of Object.entries(config)) {
    if (key.startsWith('//')) continue;
    scanForbiddenTokens(value, key, errors);
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Resolve the config layers and validate the result.
 * Precedence (lowest to highest):
 *   schema defaults < active profile's <name>.defaults.json < project config
 * If profileOverride is given it selects the defaults layer and the returned
 * config's brand_profile is set to it, so the config never names a profile
 * whose defaults were not loaded.
 * Throws ConfigError with the joined errors if validation fails.
 */
export function resolveConfig({ kitRoot, configPath, profileOverride }) {
  const schema = readConfigFile(join(kitRoot, 'config', 'project.schema.json'));
  const projectConfig = readConfigFile(configPath);

  const profile = profileOverride ?? projectConfig.brand_profile ?? 'none';
  const profileDefaults = loadProfileDefaults(kitRoot, profile);

  const config = mergeConfigLayers([schemaDefaults(schema), profileDefaults, projectConfig]);
  if (profileOverride !== undefined && profileOverride !== projectConfig.brand_profile) {
    config.brand_profile = profileOverride;
  }
  const { ok, errors } = validateConfig(config, schema);
  if (!ok) {
    throw new ConfigError(`Invalid project config (from ${configPath})\n${errors.join('\n')}`);
  }
  return { config, profile };
}
