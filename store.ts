import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
	decodeShareText,
	encodeShareText,
	type ShareBundle,
	type SharedAccount,
	validateBundle,
} from "pi-multi-pass/lib/share.ts";
import type {
	AccountRow,
	ChainRow,
	PickResult,
	PoolRow,
	PresetRow,
	StatusResult,
} from "./contract.ts";

const AGENT_DIR = path.join(os.homedir(), ".pi", "agent");
const CONFIG_PATH = path.join(AGENT_DIR, "multi-pass.json");
const AUTH_PATH = path.join(AGENT_DIR, "auth.json");

type SubEntry = { provider: string; index: number; label?: string };
type StoredConfig = {
	subscriptions: SubEntry[];
	pools: PoolRow[];
	chains: ChainRow[];
	presets: PresetRow[];
	statusBar?: boolean;
	interceptModel?: boolean;
	tokenKeeper?: boolean;
};

const cooldowns = new Map<string, number>();
const rrCursors = new Map<string, number>();

function accountIdOf(sub: SubEntry): string {
	return sub.index <= 1 ? sub.provider : `${sub.provider}-${sub.index}`;
}

function parseAccountId(id: string): { baseProvider: string; index: number } {
	const m = /^(.*)-(\d+)$/.exec(id);
	if (m && Number(m[2]) >= 2) {
		return { baseProvider: m[1]!, index: Number(m[2]) };
	}
	return { baseProvider: id, index: 1 };
}

async function readConfig(): Promise<StoredConfig> {
	try {
		const raw = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8")) as Partial<StoredConfig>;
		return {
			subscriptions: Array.isArray(raw.subscriptions) ? raw.subscriptions : [],
			pools: Array.isArray(raw.pools)
				? raw.pools.map((p) => ({
						name: String(p.name),
						baseProvider: String(p.baseProvider),
						members: Array.isArray(p.members) ? p.members.map(String) : [],
						enabled: p.enabled !== false,
						strategy: String(p.strategy || "round-robin"),
					}))
				: [],
			chains: Array.isArray(raw.chains) ? raw.chains : [],
			presets: Array.isArray(raw.presets) ? raw.presets : [],
			...(raw.statusBar !== undefined ? { statusBar: raw.statusBar } : {}),
			...(raw.interceptModel !== undefined ? { interceptModel: raw.interceptModel } : {}),
			...(raw.tokenKeeper !== undefined ? { tokenKeeper: raw.tokenKeeper } : {}),
		};
	} catch {
		return { subscriptions: [], pools: [], chains: [], presets: [] };
	}
}

async function writeConfig(cfg: StoredConfig): Promise<void> {
	await fs.mkdir(AGENT_DIR, { recursive: true });
	const tmp = `${CONFIG_PATH}.tmp.${process.pid}.${Date.now()}`;
	await fs.writeFile(tmp, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
	await fs.rename(tmp, CONFIG_PATH);
}

async function readAuth(): Promise<Record<string, Record<string, unknown>>> {
	try {
		return JSON.parse(await fs.readFile(AUTH_PATH, "utf8")) as Record<string, Record<string, unknown>>;
	} catch {
		return {};
	}
}

async function writeAuth(auth: Record<string, Record<string, unknown>>): Promise<void> {
	await fs.mkdir(AGENT_DIR, { recursive: true });
	const tmp = `${AUTH_PATH}.tmp.${process.pid}.${Date.now()}`;
	await fs.writeFile(tmp, JSON.stringify(auth, null, 2) + "\n", { mode: 0o600 });
	await fs.chmod(tmp, 0o600);
	await fs.rename(tmp, AUTH_PATH);
}

export async function getStatus(): Promise<StatusResult> {
	const [cfg, auth] = await Promise.all([readConfig(), readAuth()]);
	const now = Date.now();
	const subById = new Map<string, SubEntry>();
	for (const s of cfg.subscriptions) subById.set(accountIdOf(s), s);

	const allIds = new Set<string>([...Object.keys(auth), ...subById.keys()]);
	const accounts: AccountRow[] = [];

	for (const id of [...allIds].sort()) {
		const cred = auth[id];
		const sub = subById.get(id);
		const parsed = sub ? { baseProvider: sub.provider, index: sub.index } : parseAccountId(id);
		const authType = typeof cred?.type === "string" ? cred.type : "none";
		const expiresAt = typeof cred?.expires === "number" ? Math.round(cred.expires) : undefined;
		const cd = cooldowns.get(id);
		const activeCd = cd && cd > now ? cd : undefined;

		accounts.push({
			id,
			baseProvider: parsed.baseProvider,
			index: parsed.index,
			...(sub?.label ? { label: sub.label } : {}),
			authType,
			authenticated: Boolean(cred && (cred.access || cred.key || cred.refresh)),
			...(expiresAt !== undefined ? { expiresAt } : {}),
			expired: Boolean(expiresAt !== undefined && expiresAt < now),
			...(activeCd !== undefined ? { cooldownUntil: activeCd } : {}),
		});
	}

	return {
		accounts,
		pools: cfg.pools,
		chains: cfg.chains,
		presets: cfg.presets,
		configPath: CONFIG_PATH,
	};
}

export async function setAccountLabel(accountId: string, label: string): Promise<{ ok: boolean; error?: string }> {
	const cfg = await readConfig();
	const parsed = parseAccountId(accountId);
	const existing = cfg.subscriptions.find((s) => accountIdOf(s) === accountId);
	const clean = label.trim();
	if (existing) {
		if (clean) existing.label = clean;
		else delete existing.label;
	} else {
		cfg.subscriptions.push({
			provider: parsed.baseProvider,
			index: parsed.index,
			...(clean ? { label: clean } : {}),
		});
	}
	await writeConfig(cfg);
	return { ok: true };
}

export async function savePool(pool: PoolRow): Promise<{ ok: boolean; error?: string }> {
	const name = pool.name.trim();
	if (!name) return { ok: false, error: "pool name required" };
	const cfg = await readConfig();
	const idx = cfg.pools.findIndex((p) => p.name === name);
	const entry: PoolRow = {
		name,
		baseProvider: pool.baseProvider.trim(),
		members: [...pool.members],
		enabled: pool.enabled,
		strategy: pool.strategy || "round-robin",
	};
	if (idx >= 0) cfg.pools[idx] = entry;
	else cfg.pools.push(entry);
	await writeConfig(cfg);
	return { ok: true };
}

export async function deletePool(name: string): Promise<{ ok: boolean; error?: string }> {
	const cfg = await readConfig();
	cfg.pools = cfg.pools.filter((p) => p.name !== name);
	await writeConfig(cfg);
	return { ok: true };
}

export async function saveChain(chain: ChainRow): Promise<{ ok: boolean; error?: string }> {
	const name = chain.name.trim();
	if (!name) return { ok: false, error: "chain name required" };
	const cfg = await readConfig();
	const idx = cfg.chains.findIndex((c) => c.name === name);
	const entry: ChainRow = { name, entries: [...chain.entries], enabled: chain.enabled };
	if (idx >= 0) cfg.chains[idx] = entry;
	else cfg.chains.push(entry);
	await writeConfig(cfg);
	return { ok: true };
}

export async function deleteChain(name: string): Promise<{ ok: boolean; error?: string }> {
	const cfg = await readConfig();
	cfg.chains = cfg.chains.filter((c) => c.name !== name);
	await writeConfig(cfg);
	return { ok: true };
}

export async function savePreset(preset: PresetRow): Promise<{ ok: boolean; error?: string }> {
	const name = preset.name.trim();
	if (!name) return { ok: false, error: "preset name required" };
	const cfg = await readConfig();
	const idx = cfg.presets.findIndex((p) => p.name === name);
	const entry: PresetRow = { name, entries: [...preset.entries], enabled: preset.enabled };
	if (idx >= 0) cfg.presets[idx] = entry;
	else cfg.presets.push(entry);
	await writeConfig(cfg);
	return { ok: true };
}

export async function deletePreset(name: string): Promise<{ ok: boolean; error?: string }> {
	const cfg = await readConfig();
	cfg.presets = cfg.presets.filter((p) => p.name !== name);
	await writeConfig(cfg);
	return { ok: true };
}

export function setCooldown(provider: string, seconds = 300): { ok: boolean; until: number } {
	const until = Date.now() + Math.max(10, seconds) * 1000;
	cooldowns.set(provider, until);
	return { ok: true, until };
}

export async function pickTarget(args: {
	pool?: string;
	preset?: string;
	exclude?: readonly string[];
}): Promise<PickResult> {
	const status = await getStatus();
	const now = Date.now();
	const excluded = new Set(args.exclude ?? []);
	const accById = new Map(status.accounts.map((a) => [a.id, a]));
	const isEligible = (id: string) => {
		if (excluded.has(id)) return false;
		const acc = accById.get(id);
		if (!acc || !acc.authenticated) return false;
		if (acc.cooldownUntil && acc.cooldownUntil > now) return false;
		return true;
	};

	if (args.preset) {
		const preset = status.presets.find((p) => p.name === args.preset && p.enabled);
		if (!preset) return { ok: false, error: `no enabled preset "${args.preset}"` };
		for (const entry of preset.entries) {
			if (!entry.enabled) continue;
			if (isEligible(entry.provider)) {
				return { ok: true, provider: entry.provider, model: entry.model, reason: `preset:${preset.name}` };
			}
		}
		return { ok: false, error: `no eligible account in preset "${preset.name}"` };
	}

	if (args.pool) {
		const pool = status.pools.find((p) => p.name === args.pool && p.enabled);
		if (!pool) return { ok: false, error: `no enabled pool "${args.pool}"` };
		const eligible = pool.members.filter(isEligible);
		if (!eligible.length) return { ok: false, error: `all members of pool "${pool.name}" are excluded or cooling down` };
		const cursor = rrCursors.get(pool.name) ?? 0;
		const chosen = eligible[cursor % eligible.length]!;
		rrCursors.set(pool.name, cursor + 1);
		return { ok: true, provider: chosen, reason: `pool:${pool.name} (${pool.strategy})` };
	}

	return { ok: false, error: "pass pool or preset name" };
}

export async function exportAccountShare(accountId: string): Promise<{
	ok: boolean;
	shareText?: string;
	error?: string;
}> {
	const [cfg, auth] = await Promise.all([readConfig(), readAuth()]);
	const cred = auth[accountId];
	if (!cred || cred.type !== "oauth") {
		return { ok: false, error: `account "${accountId}" has no OAuth credentials in auth.json` };
	}
	const sub = cfg.subscriptions.find((s) => accountIdOf(s) === accountId);
	const parsed = sub ? { baseProvider: sub.provider, index: sub.index } : parseAccountId(accountId);
	const account: SharedAccount = {
		provider: parsed.baseProvider,
		...(sub?.label ? { label: sub.label } : {}),
		credentials: cred as SharedAccount["credentials"],
	};
	const bundle: ShareBundle = { schemaVersion: 2, accounts: [account] };
	validateBundle(bundle);
	return { ok: true, shareText: encodeShareText(bundle) };
}

export async function importAccountShare(
	shareText: string,
	targetProvider?: string,
): Promise<{ ok: boolean; imported: string[]; error?: string }> {
	try {
		const bundle = decodeShareText(shareText.trim());
		validateBundle(bundle);
		const [cfg, auth] = await Promise.all([readConfig(), readAuth()]);
		const imported: string[] = [];

		for (const acc of bundle.accounts) {
			const base = (targetProvider || acc.provider).trim();
			// Pick the next free index for this base provider.
			let id = base;
			let index = 1;
			if (auth[base]) {
				index = 2;
				while (auth[`${base}-${index}`]) index++;
				id = `${base}-${index}`;
			}
			auth[id] = { type: "oauth", ...acc.credentials };
			if (!cfg.subscriptions.some((s) => accountIdOf(s) === id)) {
				cfg.subscriptions.push({
					provider: base,
					index,
					...(acc.label ? { label: acc.label } : {}),
				});
			}
			imported.push(id);
		}

		await Promise.all([writeAuth(auth), writeConfig(cfg)]);
		return { ok: true, imported };
	} catch (err) {
		return { ok: false, imported: [], error: String((err as Error)?.message ?? err) };
	}
}
