import { arr, bool, contribute, defineFacet, described, int, obj, opt, str } from "@earendil-works/pi-roam/v1";
import { chord, defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { MultiPassService, PickResult, StatusResult } from "./contract.ts";
import { multiPassPlugin } from "./plugin.ts";

const statusTool = () =>
	defineTool({
		name: "hjanuschka__multi_pass__status",
		description:
			"List multi-pass subscriptions, rotation pools, fallback chains, presets, and OAuth token health (shared with ~/.pi/agent/multi-pass.json).",
		parameters: obj({}),
		structuredOutputSchema: StatusResult,
		replay: "safe",
		execute: async (_args, _api, context) =>
			answered(await chord(async (ctx) => (await ctx.get(MultiPassService, {})).status({}, ctx), context)),
	});

const pickTool = () =>
	defineTool({
		name: "hjanuschka__multi_pass__pick",
		description: "Pick the next eligible subscription/provider from a multi-pass rotation pool or named preset, respecting cooldowns.",
		parameters: obj({
			pool: opt(described(str(), "Pool name to rotate.")),
			preset: opt(described(str(), "Preset name to resolve.")),
			exclude: opt(described(arr(str()), "Provider ids to skip.")),
		}),
		structuredOutputSchema: PickResult,
		execute: async (args, _api, context) =>
			answered(await chord(async (ctx) => (await ctx.get(MultiPassService, {})).pick(args, ctx), context)),
	});

const cooldownTool = () =>
	defineTool({
		name: "hjanuschka__multi_pass__cooldown",
		description: "Put a rate-limited subscription provider on cooldown so subsequent pool/preset picks rotate past it.",
		parameters: obj({
			provider: described(str(), "Provider id (e.g. anthropic, openai-codex-3)."),
			seconds: opt(described(int(), "Cooldown duration in seconds (default 300).")),
		}),
		structuredOutputSchema: obj({ ok: bool(), until: int() }),
		execute: async (args, _api, context) =>
			answered(await chord(async (ctx) => (await ctx.get(MultiPassService, {})).cooldown(args, ctx), context)),
	});

export default defineFacet((host) => {
	contribute(host, multiPassPlugin.id("tools"), (part) => {
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: multiPassPlugin.id("tools"),
				tools: [statusTool(), pickTool(), cooldownTool()],
			}),
		]);
	});
});
