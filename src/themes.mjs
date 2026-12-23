/** Themes a child can have. `neutral` is for the public page and the parent view. */
export const THEMES = { hoops: 'Hoops', lightning: 'Lightning' };

export async function loadTheme(env, id) {
  const path = `/themes/${id}`;
  const words = await env.ASSETS.fetch(`https://assets${path}/words.json`);
  return { id, path, words: await words.json() };
}
