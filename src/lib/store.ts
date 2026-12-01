import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { DEMO_ACCOUNTS, DEMO_PASSWORD, GEOFENCES } from "@/lib/constants";
import type { AppStore, AuditEvent, StoredUser } from "@/lib/types";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");

const globalForStore = globalThis as unknown as {
  __tourmateStoreCache?: AppStore;
  __tourmateStoreQueue?: Promise<void>;
};

function nowIso(): string {
  return new Date().toISOString();
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
}

export function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString("hex");
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function createSeedStore(): AppStore {
  const createdAt = nowIso();

  const users: StoredUser[] = DEMO_ACCOUNTS.map((account) => {
    const passwordSalt = randomBytes(16).toString("hex");
    return {
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role,
      passwordSalt,
      passwordHash: hashPassword(DEMO_PASSWORD, passwordSalt),
      createdAt,
    };
  });

  return {
    users,
    geofences: structuredClone(GEOFENCES),
    locations: [],
    incidents: [],
    events: [],
  };
}

async function persist(store: AppStore): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

async function readStoreInternal(): Promise<AppStore> {
  if (globalForStore.__tourmateStoreCache) {
    return globalForStore.__tourmateStoreCache;
  }

  try {
    const raw = await readFile(STORE_PATH, "utf8");
    globalForStore.__tourmateStoreCache = JSON.parse(raw) as AppStore;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") throw error;

    const seeded = createSeedStore();
    await persist(seeded);
    globalForStore.__tourmateStoreCache = seeded;
  }

  return globalForStore.__tourmateStoreCache;
}

export async function readStoreSnapshot(): Promise<AppStore> {
  const store = await readStoreInternal();
  return structuredClone(store);
}

export function makeEvent(
  type: AuditEvent["type"],
  message: string,
  details: Partial<AuditEvent> = {},
): AuditEvent {
  return {
    id: createId("evt"),
    type,
    message,
    createdAt: nowIso(),
    ...details,
  };
}

/**
 * Serializes read-modify-write operations so concurrent API requests cannot
 * overwrite each other. This is deliberately simple: for production, replace
 * this file store with a transactional database.
 */
export function mutateStore<T>(mutator: (store: AppStore) => T | Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const store = await readStoreInternal();
    const result = await mutator(store);

    store.locations = store.locations.slice(-2_000);
    store.events = store.events.slice(-500);
    await persist(store);

    return structuredClone(result);
  };

  const pending = (globalForStore.__tourmateStoreQueue ?? Promise.resolve()).then(run, run);
  globalForStore.__tourmateStoreQueue = pending.then(
    () => undefined,
    () => undefined,
  );

  return pending;
}
