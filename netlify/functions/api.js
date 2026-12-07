/**
 * netlify/functions/api.js — Netlify Functions entry point.
 *
 * Wraps the Express app (server.js) with serverless-http so the same
 * /api/* routes run as a Netlify Function. The Express app is exported
 * without starting a listener or serving static files when required
 * (see server.js: require.main === module guards).
 *
 * No secrets here: CMC_API_KEY is only read from the Function's
 * environment (set via Netlify UI/CLI, never in this repo).
 */
const serverless = require('serverless-http');
const app = require('../../server');

module.exports.handler = serverless(app);
