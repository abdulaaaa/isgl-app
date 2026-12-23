// In-memory MMKV for Jest. The real package loads Nitro (ESM-only native glue),
// which Jest can't run. Root-level __mocks__ for node_modules apply automatically.
const stores = new Map<string, Map<string, string>>();

export function createMMKV({ id }: { id: string }) {
  const data = stores.get(id) ?? new Map<string, string>();
  stores.set(id, data);
  return {
    getString: (k: string) => data.get(k),
    set: (k: string, v: string) => void data.set(k, v),
    remove: (k: string) => data.delete(k),
    clearAll: () => data.clear(),
  };
}
