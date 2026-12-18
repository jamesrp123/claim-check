const api = globalThis.browser ?? globalThis.chrome;

export async function listCases() {
  const { cases = {} } = await api.storage.local.get('cases');
  return Object.values(cases).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function getCase(id) {
  const { cases = {} } = await api.storage.local.get('cases');
  return cases[id] || null;
}
export async function saveCase(c) {
  const { cases = {} } = await api.storage.local.get('cases');
  c.updatedAt = new Date().toISOString();
  cases[c.id] = c;
  await api.storage.local.set({ cases });
  return c;
}
export async function deleteCase(id) {
  const { cases = {} } = await api.storage.local.get('cases');
  delete cases[id];
  await api.storage.local.set({ cases });
}
export async function getSettings() {
  const { settings = {} } = await api.storage.local.get('settings');
  return settings;
}
export async function saveSettings(s) {
  await api.storage.local.set({ settings: s });
}
