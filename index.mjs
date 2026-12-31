import express from 'express';
import app from './server/index.mjs';

// Importing Express here lets Vercel identify this as the Express entrypoint.
// The actual middleware and routes remain in server/index.mjs.
void express;
export default app;
