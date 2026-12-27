// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
// A Vercel informa o domínio de produção no build; ele vira a base das URLs de compartilhamento.
const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export default defineConfig({
	site: domain ? `https://${domain}` : undefined,
});
