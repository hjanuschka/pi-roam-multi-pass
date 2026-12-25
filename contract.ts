import {
	arr,
	bool,
	int,
	method,
	obj,
	opt,
	Server,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { multiPassPlugin } from "./plugin.ts";

export { messages } from "./messages.ts";

export const MultiPassApp = multiPassPlugin.app("app");

export const AccountRow = obj({
	id: str(),
	baseProvider: str(),
	index: int(),
	label: opt(str()),
	authType: str(),
	authenticated: bool(),
	expiresAt: opt(int()),
	expired: bool(),
	cooldownUntil: opt(int()),
});
export type AccountRow = Static<typeof AccountRow>;

export const PoolRow = obj({
	name: str(),
	baseProvider: str(),
	members: arr(str()),
	enabled: bool(),
	strategy: str(),
});
export type PoolRow = Static<typeof PoolRow>;

export const ChainEntryRow = obj({
	pool: str(),
	model: str(),
	enabled: bool(),
});

export const ChainRow = obj({
	name: str(),
	entries: arr(ChainEntryRow),
	enabled: bool(),
});
export type ChainRow = Static<typeof ChainRow>;

export const PresetEntryRow = obj({
	provider: str(),
	model: str(),
	enabled: bool(),
});

export const PresetRow = obj({
	name: str(),
	entries: arr(PresetEntryRow),
	enabled: bool(),
});
export type PresetRow = Static<typeof PresetRow>;

export const StatusResult = obj({
	accounts: arr(AccountRow),
	pools: arr(PoolRow),
	chains: arr(ChainRow),
	presets: arr(PresetRow),
	configPath: str(),
});
export type StatusResult = Static<typeof StatusResult>;

export const PickResult = obj({
	ok: bool(),
	provider: opt(str()),
	model: opt(str()),
	reason: opt(str()),
	error: opt(str()),
});
export type PickResult = Static<typeof PickResult>;

export const MultiPassService = multiPassPlugin.remote("service", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ caller: str() }),
	state: {},
	methods: {
		status: method(obj({}), StatusResult),
		setLabel: method(
			obj({ accountId: str(), label: str() }),
			obj({ ok: bool(), error: opt(str()) }),
		),
		poolSave: method(
			obj({
				name: str(),
				baseProvider: str(),
				members: arr(str()),
				enabled: bool(),
				strategy: opt(str()),
			}),
			obj({ ok: bool(), error: opt(str()) }),
		),
		poolDelete: method(obj({ name: str() }), obj({ ok: bool(), error: opt(str()) })),
		chainSave: method(
			obj({ name: str(), entries: arr(ChainEntryRow), enabled: bool() }),
			obj({ ok: bool(), error: opt(str()) }),
		),
		chainDelete: method(obj({ name: str() }), obj({ ok: bool(), error: opt(str()) })),
		presetSave: method(
			obj({ name: str(), entries: arr(PresetEntryRow), enabled: bool() }),
			obj({ ok: bool(), error: opt(str()) }),
		),
		presetDelete: method(obj({ name: str() }), obj({ ok: bool(), error: opt(str()) })),
		pick: method(
			obj({
				pool: opt(str()),
				preset: opt(str()),
				exclude: opt(arr(str())),
			}),
			PickResult,
		),
		cooldown: method(
			obj({ provider: str(), seconds: opt(int()) }),
			obj({ ok: bool(), until: int() }),
		),
		shareExport: method(
			obj({ accountId: str() }),
			obj({ ok: bool(), shareText: opt(str()), error: opt(str()) }),
		),
		shareImport: method(
			obj({ shareText: str(), targetProvider: opt(str()) }),
			obj({ ok: bool(), imported: arr(str()), error: opt(str()) }),
		),
	},
});
