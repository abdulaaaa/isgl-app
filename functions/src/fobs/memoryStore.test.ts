import { memoryFobStore } from './memoryStore.testutil';

describe('memoryFobStore behaves like Firestore', () => {
  it('refuses a read after a write', async () => {
    const m = memoryFobStore();
    await expect(
      m.store.run(async (tx) => {
        tx.putState('a', { n: 1 });
        await tx.state('a');
      }),
    ).rejects.toThrow('read after write');
    expect(m.get('fobState/a')).toBeNull();
  });

  it('retries when a document it read has changed, so no update is lost', async () => {
    const m = memoryFobStore();
    m.seed('fobState/n', { n: 0 });
    const add = () =>
      m.store.run(async (tx) => {
        const s = await tx.state<{ n: number }>('n');
        tx.putState('n', { n: s!.n + 1 });
      });
    await Promise.all([add(), add(), add()]);
    expect(m.get('fobState/n')).toEqual({ n: 3 });
    expect(m.writes()).toBe(3);
  });

  it('writes nothing when the change fails', async () => {
    const m = memoryFobStore();
    await expect(
      m.store.run(async (tx) => {
        tx.putState('a', { n: 1 });
        throw new Error('no');
      }),
    ).rejects.toThrow('no');
    expect(m.writes()).toBe(0);
  });
});
