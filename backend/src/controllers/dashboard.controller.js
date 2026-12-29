import { summary } from '../services/dashboard.service.js';
import { ok } from '../utils/http.js';

export const getSummary = async (req, res) => ok(res, await summary(req.user));
