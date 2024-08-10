/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.toml`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const domains = [
			"https://release.3dviewer.xyz",
			"https://3dviewer.xyz"
		]
		// https://release.3dviewer.xyz/macos/v0.3.2/3D%20Model%20Viewer_0.3.2_universal.dmg
		console.log(`[${request.method}]: ${request.url}`);
		if(domains.find(domain => request.url.startsWith(domain))) {
			return fetch(request);
		}
		return new Response("Not Found", { status: 404 });
	},
} satisfies ExportedHandler<Env>;
