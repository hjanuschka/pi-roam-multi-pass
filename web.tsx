import { Button, Stack, Strong, Text } from "@earendil-works/elanor-react";
import { defineFacet, Translations, withAbortSignal } from "@earendil-works/pi-roam/v1";
import {
	AppsIcon,
	appView,
	homePath,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type HomeTileProps, homePart, type PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import {
	type AccountRow,
	type ChainRow,
	MultiPassApp,
	MultiPassService,
	type PoolRow,
	type PresetRow,
} from "./contract.ts";
import { messages } from "./messages.ts";
import { multiPassPlugin } from "./plugin.ts";

const PARAMS = {};
const NO_READ = [] as const;

const MULTIPASS_GLYPH: PixelGlyph = {
	columns: 5,
	cells: [
		[0, 0, "coral"],
		[0, 1, "coral"],
		[0, 2, "yellow"],
		[0, 3, "blue"],
		[0, 4, "cyan"],
		[1, 0, "coral"],
		[1, 4, "cyan"],
		[2, 0, "yellow"],
		[2, 2, "blue"],
		[2, 4, "cyan"],
		[3, 0, "yellow"],
		[3, 4, "blue"],
		[4, 0, "yellow"],
		[4, 1, "blue"],
		[4, 2, "blue"],
		[4, 3, "cyan"],
		[4, 4, "cyan"],
	],
};

function MultiPassTile({ onTile }: HomeTileProps) {
	const { t } = useMessages(messages);
	const title = t("title");
	useLayoutEffect(() => {
		onTile({ title, glyph: MULTIPASS_GLYPH, path: homePath([], MultiPassApp) });
	}, [onTile, title]);
	return null;
}

const cardStyle = {
	padding: "10px 12px",
	borderRadius: 8,
	border: "1px solid color-mix(in srgb, currentColor 14%, transparent)",
	background: "color-mix(in srgb, currentColor 4%, transparent)",
};

const inputStyle = {
	padding: "7px 10px",
	borderRadius: 6,
	border: "1px solid color-mix(in srgb, currentColor 20%, transparent)",
	background: "color-mix(in srgb, currentColor 4%, transparent)",
	color: "inherit",
	fontSize: 13,
};

function MultiPassScreen() {
	const { t } = useMessages(messages);
	const hold = useHeld(MultiPassService, PARAMS, NO_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { run } = useAction(held);

	const [tab, setTab] = useState<"accounts" | "pools" | "routing" | "share">("accounts");
	const [accounts, setAccounts] = useState<readonly AccountRow[]>([]);
	const [pools, setPools] = useState<readonly PoolRow[]>([]);
	const [chains, setChains] = useState<readonly ChainRow[]>([]);
	const [presets, setPresets] = useState<readonly PresetRow[]>([]);
	const [notice, setNotice] = useState<string | null>(null);

	// New pool form
	const [poolName, setPoolName] = useState("");
	const [poolBase, setPoolBase] = useState("anthropic");
	const [poolMembers, setPoolMembers] = useState("");
	const [poolStrategy, setPoolStrategy] = useState("round-robin");

	// Share / Import
	const [exportId, setExportId] = useState("");
	const [exportedText, setExportedText] = useState("");
	const [importText, setImportText] = useState("");
	const [copied, setCopied] = useState(false);

	const load = useCallback(() => {
		if (!held) return;
		run(async (signal) => {
			const res = await held.plain.status({}, withAbortSignal(signal));
			setAccounts(res.accounts);
			setPools(res.pools);
			setChains(res.chains);
			setPresets(res.presets);
			if (!exportId && res.accounts.length) {
				const oauth = res.accounts.find((a) => a.authType === "oauth");
				if (oauth) setExportId(oauth.id);
			}
		});
	}, [held, run, exportId]);

	useEffect(() => {
		if (held) load();
	}, [held, load]);

	const createPool = useCallback(() => {
		if (!held || !poolName.trim()) return;
		const members = poolMembers
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean);
		run(async (signal) => {
			const res = await held.plain.poolSave(
				{ name: poolName.trim(), baseProvider: poolBase, members, enabled: true, strategy: poolStrategy },
				withAbortSignal(signal),
			);
			setNotice(res.ok ? `Saved pool "${poolName.trim()}"` : `Error: ${res.error}`);
			setPoolName("");
			setPoolMembers("");
			load();
		});
	}, [held, poolName, poolBase, poolMembers, poolStrategy, run, load]);

	const removePool = useCallback(
		(name: string) => {
			if (!held) return;
			run(async (signal) => {
				await held.plain.poolDelete({ name }, withAbortSignal(signal));
				load();
			});
		},
		[held, run, load],
	);

	const doExport = useCallback(() => {
		if (!held || !exportId) return;
		run(async (signal) => {
			const res = await held.plain.shareExport({ accountId: exportId }, withAbortSignal(signal));
			if (res.ok && res.shareText) {
				setExportedText(res.shareText);
				setNotice(`Exported offline share bundle for ${exportId}`);
			} else {
				setNotice(`Export failed: ${res.error ?? "unknown"}`);
			}
		});
	}, [held, exportId, run]);

	const doImport = useCallback(() => {
		if (!held || !importText.trim()) return;
		run(async (signal) => {
			const res = await held.plain.shareImport({ shareText: importText.trim() }, withAbortSignal(signal));
			if (res.ok) {
				setImportText("");
				setNotice(`Imported account(s): ${res.imported.join(", ")}`);
				load();
			} else {
				setNotice(`Import failed: ${res.error ?? "unknown"}`);
			}
		});
	}, [held, importText, run, load]);

	return (
		<div style={{ padding: "20px 24px", maxWidth: 1020, margin: "0 auto", height: "100%", overflow: "auto" }}>
			<Stack gap="medium">
				<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
					<div>
						<Strong>{t("title")}</Strong>
						<div style={{ opacity: 0.7, fontSize: 13 }}>{t("subtitle")}</div>
					</div>
					<Button density="compact" hierarchy="primary" onClick={load}>
						{t("refresh")}
					</Button>
				</div>

				<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
					<Button density="compact" hierarchy={tab === "accounts" ? "primary" : "secondary"} onClick={() => setTab("accounts")}>
						{t("tabAccounts")} ({accounts.length})
					</Button>
					<Button density="compact" hierarchy={tab === "pools" ? "primary" : "secondary"} onClick={() => setTab("pools")}>
						{t("tabPools")} ({pools.length})
					</Button>
					<Button density="compact" hierarchy={tab === "routing" ? "primary" : "secondary"} onClick={() => setTab("routing")}>
						{t("tabRouting")} ({chains.length + presets.length})
					</Button>
					<Button density="compact" hierarchy={tab === "share" ? "primary" : "secondary"} onClick={() => setTab("share")}>
						{t("tabShare")}
					</Button>
				</div>

				{notice && <Text>{notice}</Text>}

				{tab === "accounts" && (
					<div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
						{accounts.map((a) => (
							<div key={a.id} style={{ ...cardStyle, display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
								<span
									style={{
										width: 8,
										height: 8,
										borderRadius: "50%",
										background: !a.authenticated ? "#8b949e" : a.expired ? "#d29922" : "#3fb950",
									}}
								/>
								<strong style={{ fontFamily: "var(--font-mono, monospace)", minWidth: 160 }}>{a.id}</strong>
								<span style={{ opacity: 0.75, fontSize: 12 }}>{a.authType}</span>
								{a.label && (
									<span style={{ fontSize: 11.5, padding: "1px 6px", borderRadius: 4, border: "1px solid color-mix(in srgb, currentColor 20%, transparent)" }}>
										{a.label}
									</span>
								)}
								<div style={{ flex: 1 }} />
								<span style={{ fontSize: 11.5, opacity: 0.7, fontFamily: "var(--font-mono, monospace)" }}>
									{a.cooldownUntil
										? `cooldown until ${new Date(a.cooldownUntil).toLocaleTimeString()}`
										: a.expiresAt
											? `${a.expired ? "expired" : "exp"} ${new Date(a.expiresAt).toLocaleString()}`
											: a.authenticated
												? "active"
												: "not signed in"}
								</span>
							</div>
						))}
					</div>
				)}

				{tab === "pools" && (
					<Stack gap="small">
						<div style={{ ...cardStyle, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
							<input style={inputStyle} placeholder="Pool name (e.g. claude-main)" value={poolName} onChange={(e) => setPoolName(e.target.value)} />
							<input style={inputStyle} placeholder="Base provider" value={poolBase} onChange={(e) => setPoolBase(e.target.value)} />
							<input style={{ ...inputStyle, flex: 1, minWidth: 200 }} placeholder="Members comma-separated (e.g. anthropic, anthropic-2)" value={poolMembers} onChange={(e) => setPoolMembers(e.target.value)} />
							<select style={inputStyle} value={poolStrategy} onChange={(e) => setPoolStrategy(e.target.value)}>
								<option value="round-robin">round-robin</option>
								<option value="quota-first">quota-first</option>
								<option value="scheduled">scheduled</option>
								<option value="custom">custom</option>
							</select>
							<Button density="compact" hierarchy="primary" onClick={createPool}>
								{t("save")}
							</Button>
						</div>

						{pools.length === 0 ? (
							<Text>{t("empty")}</Text>
						) : (
							pools.map((p) => (
								<div key={p.name} style={{ ...cardStyle, display: "flex", alignItems: "center", gap: 10 }}>
									<strong>{p.name}</strong>
									<span style={{ opacity: 0.7, fontSize: 12 }}>{p.baseProvider} · {p.strategy}</span>
									<span style={{ flex: 1, fontFamily: "var(--font-mono, monospace)", fontSize: 12 }}>
										{p.members.join(" -> ")}
									</span>
									<Button density="compact" hierarchy="secondary" onClick={() => removePool(p.name)}>
										{t("delete")}
									</Button>
								</div>
							))
						)}
					</Stack>
				)}

				{tab === "routing" && (
					<Stack gap="small">
						<Strong>Fallback Chains ({chains.length})</Strong>
						{chains.length === 0 ? (
							<Text>{t("empty")}</Text>
						) : (
							chains.map((c) => (
								<div key={c.name} style={cardStyle}>
									<strong>{c.name}</strong>: {c.entries.map((e) => `${e.pool}/${e.model}`).join(" -> ")}
								</div>
							))
						)}
						<Strong>Presets ({presets.length})</Strong>
						{presets.length === 0 ? (
							<Text>{t("empty")}</Text>
						) : (
							presets.map((p) => (
								<div key={p.name} style={cardStyle}>
									<strong>{p.name}</strong>: {p.entries.map((e) => `${e.provider}/${e.model}`).join(" -> ")}
								</div>
							))
						)}
					</Stack>
				)}

				{tab === "share" && (
					<Stack gap="medium">
						<div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 8 }}>
							<Strong>Export offline OAuth share bundle (via pi-multi-pass/lib/share.ts)</Strong>
							<div style={{ display: "flex", gap: 8, alignItems: "center" }}>
								<select style={inputStyle} value={exportId} onChange={(e) => setExportId(e.target.value)}>
									{accounts
										.filter((a) => a.authType === "oauth")
										.map((a) => (
											<option key={a.id} value={a.id}>
												{a.id} {a.label ? `(${a.label})` : ""}
											</option>
										))}
								</select>
								<Button density="compact" hierarchy="primary" onClick={doExport}>
									{t("exportShare")}
								</Button>
								{exportedText && (
									<Button
										density="compact"
										hierarchy="secondary"
										onClick={() => {
											void navigator.clipboard.writeText(exportedText).then(() => {
												setCopied(true);
												setTimeout(() => setCopied(false), 1600);
											});
										}}
									>
										{copied ? t("copied") : "Copy"}
									</Button>
								)}
							</div>
							{exportedText && (
								<textarea readOnly value={exportedText} rows={3} style={{ ...inputStyle, width: "100%", fontFamily: "var(--font-mono, monospace)", fontSize: 11.5 }} />
							)}
						</div>

						<div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 8 }}>
							<Strong>Import offline OAuth share bundle</Strong>
							<textarea
								value={importText}
								onChange={(e) => setImportText(e.target.value)}
								rows={3}
								placeholder="Paste pi-mp:... share string here"
								style={{ ...inputStyle, width: "100%", fontFamily: "var(--font-mono, monospace)", fontSize: 11.5 }}
							/>
							<div>
								<Button density="compact" hierarchy="primary" onClick={doImport}>
									{t("importShare")}
								</Button>
							</div>
						</div>
					</Stack>
				)}
			</Stack>
		</div>
	);
}

export default defineFacet((_host, self) => {
	appView(self, {
		id: MultiPassApp,
		title: messages.message("title"),
		icon: AppsIcon,
		component: MultiPassScreen,
	});
	homePart(self, { slot: "tile", part: multiPassPlugin.id("tile"), component: MultiPassTile });
	self.contribute(Translations, messages.translations);
});
