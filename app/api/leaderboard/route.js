import { getLeaderboard } from '../../../server/accounts';
import { withDatabase } from '../helpers';

export const dynamic = 'force-dynamic';

// Request to get the highest 1000 scores in descending order
export const GET = withDatabase(async () => Response.json({ users: await getLeaderboard() }));
