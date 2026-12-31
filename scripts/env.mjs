/**
 * The kit's settings.
 *
 * The kit was called `ai-boilerplate-kit` and its settings were called
 * `BOILERPLATE_*`. It is called Luros now, and its settings are
 * `LUROS_*`.
 *
 * **The old names still work.** A setting that stops working is a
 * setting somebody's shell profile still has, and the kit would go quiet
 * on them without saying why. The new name wins when both are set.
 */
export function setting(name, env = process.env) {
  const now = env[`LUROS_${name}`];
  if (now !== undefined && now !== '') return now;
  return env[`BOILERPLATE_${name}`];
}

/**
 * Whether a setting is on.
 *
 * A setting that is set to the empty string is not on, which is what
 * `BOILERPLATE_NO_VERSION_CHECK=''` has always meant.
 */
export function settingOn(name, env = process.env) {
  const value = setting(name, env);
  return value !== undefined && value !== '';
}
