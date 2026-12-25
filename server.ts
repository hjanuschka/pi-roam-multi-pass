import {
	allow,
	constant,
	defineFacet,
	deny,
	type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import { MultiPassService } from "./contract.ts";
import {
	deleteChain,
	deletePool,
	deletePreset,
	exportAccountShare,
	getStatus,
	importAccountShare,
	pickTarget,
	saveChain,
	savePool,
	savePreset,
	setAccountLabel,
	setCooldown,
} from "./store.ts";

function personOrWorker(_params: object, principal: PiRoamPrincipal) {
	return constant(
		principal.kind === "person"
			? allow({ caller: `person:${String(principal.person)}` })
			: principal.kind === "worker"
				? allow({ caller: `roam:${String(principal.session)}` })
				: deny("hjanuschka.multi-pass: signed-in people and session agents only"),
	);
}

export default defineFacet((host) => {
	host.serve(
		MultiPassService,
		(_params, principal) => ({
			status: async () => getStatus(),
			setLabel: async (args) => setAccountLabel(args.accountId, args.label),
			poolSave: async (args) =>
				savePool({
					name: args.name,
					baseProvider: args.baseProvider,
					members: [...args.members],
					enabled: args.enabled,
					strategy: args.strategy ?? "round-robin",
				}),
			poolDelete: async (args) => deletePool(args.name),
			chainSave: async (args) => saveChain({ name: args.name, entries: [...args.entries], enabled: args.enabled }),
			chainDelete: async (args) => deleteChain(args.name),
			presetSave: async (args) => savePreset({ name: args.name, entries: [...args.entries], enabled: args.enabled }),
			presetDelete: async (args) => deletePreset(args.name),
			pick: async (args) => pickTarget(args),
			cooldown: async (args) => setCooldown(args.provider, args.seconds ?? 300),
			shareExport: async (args) => {
				if (principal.kind !== "person") {
					return { ok: false, error: "only signed-in people may export OAuth share bundles" };
				}
				return exportAccountShare(args.accountId);
			},
			shareImport: async (args) => {
				if (principal.kind !== "person") {
					return { ok: false, error: "only signed-in people may import OAuth share bundles" };
				}
				return importAccountShare(args.shareText, args.targetProvider);
			},
		}),
		{ admit: personOrWorker },
	);
});
